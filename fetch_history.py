import json
import os
import time
from datetime import datetime, timezone, timedelta
import requests

VN_TZ = timezone(timedelta(hours=7))
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"

FMARKET_HEADERS = {
    "User-Agent": UA,
    "Accept": "application/json, text/plain, */*",
    "Content-Type": "application/json",
    "Origin": "https://fmarket.vn",
    "Referer": "https://fmarket.vn/",
}


def load_existing_assets(filepath="history-data.js"):
    if not os.path.exists(filepath):
        return {}
    try:
        with open(filepath, "r", encoding="utf-8") as f:
            raw = f.read().strip()
        prefix = "window.HISTORY_DATA ="
        if raw.startswith(prefix):
            raw = raw[len(prefix):].strip()
        if raw.endswith(";"):
            raw = raw[:-1].strip()
        parsed = json.loads(raw)
        if isinstance(parsed, dict) and isinstance(parsed.get("assets"), dict):
            print(f"Đã nạp lại {len(parsed['assets'])} mã có sẵn từ history-data.js")
            return parsed["assets"]
    except Exception as e:
        print("Không đọc được dữ liệu cũ:", e)
    return {}


def normalize_date_str(raw_date):
    if isinstance(raw_date, (int, float)) and raw_date > 1e9:
        ts_sec = raw_date / 1000.0 if raw_date > 1e11 else raw_date
        return datetime.fromtimestamp(ts_sec, tz=VN_TZ).strftime("%Y-%m-%d")
    s = str(raw_date or "").strip()
    if s.isdigit() and len(s) >= 10:
        v = float(s)
        return datetime.fromtimestamp(v / 1000.0 if v > 1e11 else v, tz=VN_TZ).strftime("%Y-%m-%d")
    return s[:10]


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
        res = requests.post(url_list, json=payload_list, headers=FMARKET_HEADERS, timeout=20)
        if res.status_code != 200:
            print(f"Fmarket từ chối kết nối (HTTP {res.status_code}), giữ nguyên dữ liệu quỹ cũ.")
            return assets
        data_json = res.json()
        data_block = data_json.get("data") if isinstance(data_json, dict) else None
        rows = data_block.get("rows", []) if isinstance(data_block, dict) else []
        print(f"Fmarket trả về {len(rows)} quỹ mở")
    except Exception as e:
        print("Bỏ qua Fmarket trên server quốc tế:", e)
        return assets

    url_hist = "https://api.fmarket.vn/res/product/get-nav-history"
    for row in rows:
        if not isinstance(row, dict):
            continue
        fund_id = row.get("id")
        code = (row.get("shortName") or "").strip()
        name = (row.get("name") or "").strip()
        asset_type_obj = row.get("dataFundAssetType")
        asset_type = asset_type_obj.get("name") if isinstance(asset_type_obj, dict) else "Quỹ mở"
        if not fund_id or not code:
            continue

        try:
            r = requests.post(
                url_hist,
                json={"isAllData": 1, "productId": fund_id, "fromDate": None, "toDate": None},
                headers=FMARKET_HEADERS,
                timeout=20,
            )
            if r.status_code != 200:
                continue
            hist_json = r.json()
            items = hist_json.get("data") if isinstance(hist_json, dict) else []
            if not isinstance(items, list):
                continue

            date_map = {}
            for it in items:
                if not isinstance(it, dict):
                    continue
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
                    "subType": asset_type or "Quỹ mở",
                    "currency": "VND",
                    "series": series,
                }
            time.sleep(0.15)
        except Exception:
            continue

    print(f"Đã cập nhật mới {len(assets)} quỹ mở từ Fmarket")
    return assets


def fetch_yahoo_series(symbol, range_str="10y"):
    for host in ["query1.finance.yahoo.com", "query2.finance.yahoo.com"]:
        url = f"https://{host}/v8/finance/chart/{symbol}?range={range_str}&interval=1d"
        try:
            res = requests.get(url, headers={"User-Agent": UA}, timeout=20)
            if res.status_code != 200:
                continue
            js = res.json()
            res_list = (js.get("chart") or {}).get("result") or []
            if not res_list:
                continue
            result = res_list[0]
            timestamps = result.get("timestamp") or []
            indicators = result.get("indicators") or {}
            adj_list = indicators.get("adjclose") or []
            quote_list = indicators.get("quote") or []
            adj = adj_list[0].get("adjclose") if adj_list and isinstance(adj_list[0], dict) else None
            closes = adj if adj else (quote_list[0].get("close") if quote_list and isinstance(quote_list[0], dict) else [])

            date_map = {}
            for ts, val in zip(timestamps, closes or []):
                if val is not None and float(val) > 0:
                    date_map[datetime.fromtimestamp(ts, tz=VN_TZ).strftime("%Y-%m-%d")] = float(val)
            if date_map:
                return date_map
        except Exception:
            continue
    return {}


def fetch_vnindex_vndirect():
    now_ts = int(time.time())
    url = f"https://dchart-api.vndirect.com.vn/dchart/history?resolution=D&symbol=VNINDEX&from=1420070400&to={now_ts}"
    try:
        res = requests.get(url, headers={"User-Agent": UA, "Referer": "https://dchart.vndirect.com.vn/"}, timeout=20)
        if res.status_code != 200:
            return []
        js = res.json()
        ts_list = js.get("t") or []
        c_list = js.get("c") or []
        date_map = {}
        for ts, c in zip(ts_list, c_list):
            if c is not None and float(c) > 0:
                date_map[datetime.fromtimestamp(ts, tz=VN_TZ).strftime("%Y-%m-%d")] = round(float(c), 2)
        return [[d, date_map[d]] for d in sorted(date_map.keys())]
    except Exception as e:
        print("Bỏ qua VNINDEX VNDirect:", e)
        return []


def main():
    # Giữ lại toàn bộ dữ liệu cũ (đặc biệt là 60+ quỹ mở Fmarket)
    assets = load_existing_assets("history-data.js")

    # Cập nhật mới từ Fmarket nếu kết nối được
    fmarket_new = fetch_fmarket_funds()
    assets.update(fmarket_new)

    # 1. Chỉ số VN-Index
    vnindex_series = fetch_vnindex_vndirect()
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

    # 2. ETF & Cổ phiếu Bluechip Việt Nam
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
        if len(d_map) >= 10:
            assets[code] = {
                "code": code,
                "name": name,
                "group": group,
                "subType": group,
                "currency": "VND",
                "series": [[d, round(d_map[d], 2)] for d in sorted(d_map.keys())],
            }
            print(f"[OK] {code}: {len(d_map)} phiên")

    # 3. Kênh Quốc tế quy đổi sang VNĐ theo tỷ giá USD/VND từng ngày
    fx_map = fetch_yahoo_series("VND=X")
    last_fx = 25500.0
    sorted_fx_dates = sorted(fx_map.keys())
    fx_filled = {}
    for d in sorted_fx_dates:
        last_fx = fx_map[d]
        fx_filled[d] = last_fx

    def get_fx(target_d):
        if target_d in fx_filled:
            return fx_filled[target_d]
        prev = [d for d in sorted_fx_dates if d <= target_d]
        return fx_filled[prev[-1]] if prev else last_fx

    intl_tickers = [
        ("SP500", "^GSPC", "Chỉ số S&P 500 Mỹ (Quy đổi VNĐ)"),
        ("NASDAQ", "^IXIC", "Chỉ số Nasdaq 100 Mỹ (Quy đổi VNĐ)"),
        ("XAU_VND", "GC=F", "Vàng Quốc tế XAU/USD (Quy đổi VNĐ)"),
        ("BTC_VND", "BTC-USD", "Bitcoin BTC/USD (Quy đổi VNĐ)"),
    ]
    for code, y_sym, name in intl_tickers:
        d_map = fetch_yahoo_series(y_sym)
        if len(d_map) >= 10:
            assets[code] = {
                "code": code,
                "name": name,
                "group": "Quốc tế (VNĐ)",
                "subType": "Quốc tế",
                "currency": "VND",
                "series": [[d, round(d_map[d] * get_fx(d), 2)] for d in sorted(d_map.keys())],
            }
            print(f"[OK] {code}: {len(d_map)} phiên")

    output = {
        "updated_at": datetime.now(VN_TZ).strftime("%H:%M %d/%m/%Y"),
        "total_assets": len(assets),
        "assets": assets,
    }
    with open("history-data.js", "w", encoding="utf-8") as f:
        f.write("window.HISTORY_DATA = ")
        json.dump(output, f, ensure_ascii=False, separators=(",", ":"))
        f.write(";\n")
    print(f"Hoàn tất xuất file history-data.js với tổng cộng {len(assets)} mã.")


if __name__ == "__main__":
    main()
