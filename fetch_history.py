import json
import time
from datetime import datetime, timezone, timedelta
import requests

VN_TZ = timezone(timedelta(hours=7))

FMARKET_HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    "Accept": "application/json, text/plain, */*",
    "Accept-Language": "vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7",
    "Content-Type": "application/json",
    "Origin": "https://fmarket.vn",
    "Referer": "https://fmarket.vn/",
}

WEB_HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    "Accept": "*/*",
}


def normalize_date_str(raw_date):
    if isinstance(raw_date, (int, float)) and raw_date > 1e9:
        ts_sec = raw_date / 1000.0 if raw_date > 1e11 else raw_date
        return datetime.fromtimestamp(ts_sec, tz=VN_TZ).strftime("%Y-%m-%d")
    s_date = str(raw_date or "").strip()
    if s_date.isdigit() and len(s_date) >= 10:
        val_num = float(s_date)
        ts_sec = val_num / 1000.0 if val_num > 1e11 else val_num
        return datetime.fromtimestamp(ts_sec, tz=VN_TZ).strftime("%Y-%m-%d")
    return s_date[:10]


def fetch_fmarket_funds():
    assets = {}
    url_list = "https://api.fmarket.vn/res/products/filter"
    payload_list = {
        "types": ["NEW_FUND", "TRADING_FUND"],
        "issuerIds": [],
        "sortOrder": "DESC",
        "sortField": "navTo12Months",
        "page": 1,
        "pageSize": 100,
        "isIpo": False,
        "fundAssetTypes": [],
        "bondRemainPeriods": [],
        "searchField": "",
        "isBuyByReward": False,
        "thirdAppIds": [],
    }
    try:
        res = requests.post(url_list, json=payload_list, headers=FMARKET_HEADERS, timeout=25)
        data_json = res.json()
        rows = data_json.get("data", {}).get("rows", [])
        print(f"Fmarket status={res.status_code}, số quỹ tìm thấy={len(rows)}")
    except Exception as e:
        print("Lỗi lấy danh sách quỹ Fmarket:", e)
        return assets

    url_hist = "https://api.fmarket.vn/res/product/get-nav-history"
    for row in rows:
        fund_id = row.get("id")
        code = (row.get("shortName") or "").strip()
        name = (row.get("name") or "").strip()
        asset_type = (row.get("dataFundAssetType") or {}).get("name") or "Quỹ mở"
        if not fund_id or not code:
            continue

        try:
            r = requests.post(
                url_hist,
                json={"isAllData": 1, "productId": fund_id, "fromDate": None, "toDate": None},
                headers=FMARKET_HEADERS,
                timeout=25,
            )
            items = r.json().get("data", [])
            date_map = {}
            for it in items:
                d_raw = normalize_date_str(it.get("navDate"))
                nav = it.get("nav")
                if len(d_raw) == 10 and d_raw[4] == "-" and nav is not None and float(nav) > 0:
                    date_map[d_raw] = round(float(nav), 2)

            series = [[d, date_map[d]] for d in sorted(date_map.keys())]
            if len(series) >= 10:
                assets[code] = {
                    "code": code,
                    "name": name,
                    "group": "Quỹ mở",
                    "subType": asset_type,
                    "currency": "VND",
                    "series": series,
                }
                print(f"[OK] Quỹ {code}: {len(series)} phiên")
            time.sleep(0.2)
        except Exception as e:
            print(f"[Bỏ qua] Quỹ {code}: {e}")

    return assets


def fetch_yahoo_series(symbol, range_str="10y"):
    for host in ["query1.finance.yahoo.com", "query2.finance.yahoo.com"]:
        url = f"https://{host}/v8/finance/chart/{symbol}?range={range_str}&interval=1d"
        try:
            res = requests.get(url, headers=WEB_HEADERS, timeout=20)
            if res.status_code != 200:
                continue
            result = res.json()["chart"]["result"][0]
            timestamps = result.get("timestamp", [])
            indicators = result.get("indicators", {})
            adj = indicators.get("adjclose", [{}])[0].get("adjclose")
            closes = adj if adj else indicators.get("quote", [{}])[0].get("close", [])

            date_map = {}
            for ts, val in zip(timestamps, closes):
                if val is not None and float(val) > 0:
                    d_str = datetime.fromtimestamp(ts, tz=VN_TZ).strftime("%Y-%m-%d")
                    date_map[d_str] = float(val)
            if date_map:
                return date_map
        except Exception:
            continue
    print(f"[Bỏ qua] Yahoo {symbol}")
    return {}


def fetch_tcbs_series(ticker, asset_type="stock"):
    now_ts = int(time.time())
    url = f"https://apipubaws.tcbs.com.vn/stock-insight/v1/stock/bars-long-term?ticker={ticker}&type={asset_type}&resolution=D&from=1420070400&to={now_ts}"
    try:
        res = requests.get(url, headers=WEB_HEADERS, timeout=20)
        bars = res.json().get("data", [])
        date_map = {}
        for b in bars:
            d_str = str(b.get("tradingDate") or "")[:10]
            close_val = b.get("close")
            if len(d_str) == 10 and close_val is not None and float(close_val) > 0:
                date_map[d_str] = round(float(close_val), 2)
        return [[d, date_map[d]] for d in sorted(date_map.keys())]
    except Exception as e:
        print(f"[Bỏ qua] TCBS {ticker}: {e}")
        return []


def main():
    assets = fetch_fmarket_funds()

    # 1. Chỉ số VN-Index (TCBS)
    vnindex_series = fetch_tcbs_series("VNINDEX", "index")
    if len(vnindex_series) >= 10:
        assets["VNINDEX"] = {
            "code": "VNINDEX",
            "name": "Chỉ số VN-Index (HOSE)",
            "group": "ETF & Chỉ số",
            "subType": "Chỉ số",
            "currency": "VND",
            "series": vnindex_series,
        }
        print(f"[OK] VNINDEX: {len(vnindex_series)} phiên")

    # 2. ETF & Cổ phiếu Bluechip Việt Nam (lấy qua Yahoo .VN hoặc TCBS)
    vn_tickers = [
        ("E1VFVN30", "E1VFVN30.VN", "Quỹ ETF DCVFMVN30", "ETF & Chỉ số"),
        ("FUEVFVND", "FUEVFVND.VN", "Quỹ ETF DCVFMVN DIAMOND", "ETF & Chỉ số"),
        ("FUESSVFL", "FUESSVFL.VN", "Quỹ ETF SSIAM VNFIN LEAD", "ETF & Chỉ số"),
        ("FPT", "FPT.VN", "Cổ phiếu CTCP FPT", "Bluechip VN"),
        ("VCB", "VCB.VN", "Cổ phiếu Ngân hàng Vietcombank", "Bluechip VN"),
        ("HPG", "HPG.VN", "Cổ phiếu Tập đoàn Hòa Phát", "Bluechip VN"),
        ("MWG", "MWG.VN", "Cổ phiếu Thế Giới Di Động", "Bluechip VN"),
    ]
    for code, y_sym, name, group in vn_tickers:
        d_map = fetch_yahoo_series(y_sym)
        series = [[d, round(d_map[d], 2)] for d in sorted(d_map.keys())] if d_map else fetch_tcbs_series(code, "stock")
        if len(series) >= 10:
            assets[code] = {
                "code": code,
                "name": name,
                "group": group,
                "subType": group,
                "currency": "VND",
                "series": series,
            }
            print(f"[OK] {code}: {len(series)} phiên")

    # 3. Kênh Quốc tế tự động quy đổi sang VNĐ theo tỷ giá USD/VND từng ngày
    fx_map = fetch_yahoo_series("VND=X")
    last_fx = 25500.0
    sorted_fx_dates = sorted(fx_map.keys())
    fx_filled = {}
    for d in sorted_fx_dates:
        last_fx = fx_map[d]
        fx_filled[d] = last_fx

    def get_fx_for_date(target_d):
        if target_d in fx_filled:
            return fx_filled[target_d]
        prev_dates = [d for d in sorted_fx_dates if d <= target_d]
        return fx_filled[prev_dates[-1]] if prev_dates else last_fx

    intl_tickers = [
        ("SP500", "^GSPC", "Chỉ số S&P 500 Mỹ (Quy đổi VNĐ)"),
        ("NASDAQ", "^IXIC", "Chỉ số Nasdaq 100 Mỹ (Quy đổi VNĐ)"),
        ("XAU_VND", "GC=F", "Vàng Quốc tế XAU/USD (Quy đổi VNĐ)"),
        ("BTC_VND", "BTC-USD", "Bitcoin BTC/USD (Quy đổi VNĐ)"),
    ]
    for code, y_sym, name in intl_tickers:
        d_map = fetch_yahoo_series(y_sym)
        if len(d_map) >= 10:
            series_vnd = [[d, round(d_map[d] * get_fx_for_date(d), 2)] for d in sorted(d_map.keys())]
            assets[code] = {
                "code": code,
                "name": name,
                "group": "Quốc tế (VNĐ)",
                "subType": "Quốc tế",
                "currency": "VND",
                "series": series_vnd,
            }
            print(f"[OK] {code}: {len(series_vnd)} phiên")

    now_vn = datetime.now(VN_TZ)
    output = {
        "updated_at": now_vn.strftime("%H:%M %d/%m/%Y"),
        "total_assets": len(assets),
        "assets": assets,
    }

    with open("history-data.js", "w", encoding="utf-8") as f:
        f.write("window.HISTORY_DATA = ")
        json.dump(output, f, ensure_ascii=False, separators=(",", ":"))
        f.write(";\n")
    print(f"Hoàn tất xuất file history-data.js với {len(assets)} mã tài sản.")


if __name__ == "__main__":
    main()
