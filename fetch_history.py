import json
import subprocess
import time
from datetime import datetime, timezone, timedelta
import requests

VN_TZ = timezone(timedelta(hours=7))
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"


def curl_post_json(url, payload):
    cmd = [
        "curl", "-s", "-L", "-m", "25",
        "-X", "POST", url,
        "-H", f"User-Agent: {UA}",
        "-H", "Accept: application/json, text/plain, */*",
        "-H", "Content-Type: application/json",
        "-H", "Origin: https://fmarket.vn",
        "-H", "Referer: https://fmarket.vn/",
        "-d", json.dumps(payload),
    ]
    try:
        out = subprocess.check_output(cmd, stderr=subprocess.DEVNULL).decode("utf-8", errors="ignore")
        return json.loads(out) if out.strip().startswith("{") else {}
    except Exception:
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
    data_json = curl_post_json(url_list, payload_list)
    rows = data_json.get("data", {}).get("rows", [])
    print(f"Fmarket tìm thấy: {len(rows)} quỹ mở")

    url_hist = "https://api.fmarket.vn/res/product/get-nav-history"
    for row in rows:
        fund_id = row.get("id")
        code = (row.get("shortName") or "").strip()
        name = (row.get("name") or "").strip()
        asset_type = (row.get("dataFundAssetType") or {}).get("name") or "Quỹ mở"
        if not fund_id or not code:
            continue

        hist_json = curl_post_json(url_hist, {"isAllData": 1, "productId": fund_id, "fromDate": None, "toDate": None})
        items = hist_json.get("data", [])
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
        time.sleep(0.15)
    print(f"Đã nạp thành công {len(assets)} quỹ mở Fmarket")
    return assets


def fetch_yahoo_series(symbol, range_str="10y"):
    for host in ["query1.finance.yahoo.com", "query2.finance.yahoo.com"]:
        url = f"https://{host}/v8/finance/chart/{symbol}?range={range_str}&interval=1d"
        try:
            res = requests.get(url, headers={"User-Agent": UA}, timeout=20)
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
        js = res.json()
        ts_list = js.get("t", [])
        c_list = js.get("c", [])
        date_map = {}
        for ts, c in zip(ts_list, c_list):
            if c is not None and float(c) > 0:
                date_map[datetime.fromtimestamp(ts, tz=VN_TZ).strftime("%Y-%m-%d")] = round(float(c), 2)
        return [[d, date_map[d]] for d in sorted(date_map.keys())]
    except Exception:
        return []


def main():
    assets = fetch_fmarket_funds()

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

    output = {
        "updated_at": datetime.now(VN_TZ).strftime("%H:%M %d/%m/%Y"),
        "total_assets": len(assets),
        "assets": assets,
    }
    with open("history-data.js", "w", encoding="utf-8") as f:
        f.write("window.HISTORY_DATA = ")
        json.dump(output, f, ensure_ascii=False, separators=(",", ":"))
        f.write(";\n")
    print(f"Hoàn tất: {len(assets)} mã tài sản.")


if __name__ == "__main__":
    main()
