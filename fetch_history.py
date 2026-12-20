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


def parse_any_date(raw):
    if raw is None:
        return ""
    if isinstance(raw, (int, float)) and raw > 1e8:
        ts = raw / 1000.0 if raw > 1e11 else raw
        return datetime.fromtimestamp(ts, tz=VN_TZ).strftime("%Y-%m-%d")
    s = str(raw).strip()
    if not s:
        return ""
    if s.isdigit():
        if len(s) == 8:
            return f"{s[:4]}-{s[4:6]}-{s[6:8]}"
        if len(s) >= 9:
            v = float(s)
            ts = v / 1000.0 if v > 1e11 else v
            return datetime.fromtimestamp(ts, tz=VN_TZ).strftime("%Y-%m-%d")
    if len(s) >= 10 and s[4] == "-" and s[7] == "-":
        return s[:10]
    if len(s) >= 10 and s[2] == "/" and s[5] == "/":
        return f"{s[6:10]}-{s[3:5]}-{s[:2]}"
    return ""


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
            return parsed["assets"]
    except Exception:
        pass
    return {}


def fetch_fmarket_funds(existing_assets):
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
        data_json = res.json() if res.status_code == 200 else {}
        data_block = data_json.get("data") if isinstance(data_json, dict) else {}
        rows = data_block.get("rows", []) if isinstance(data_block, dict) else []
        print(f"Fmarket products/filter: HTTP {res.status_code}, tìm thấy {len(rows)} quỹ mở")
    except Exception as e:
        print("Lỗi kết nối danh sách Fmarket:", e)
        return assets

    url_hist = "https://api.fmarket.vn/res/product/get-nav-history"
    today_compact = datetime.now(VN_TZ).strftime("%Y%m%d")
    working_mode = None

    for idx, row in enumerate(rows):
        if not isinstance(row, dict):
            continue
        fund_id = row.get("id")
        code = (row.get("shortName") or "").strip()
        name = (row.get("name") or "").strip()
        atype_obj = row.get("dataFundAssetType")
        asset_type = atype_obj.get("name") if isinstance(atype_obj, dict) else "Quỹ mở"
        if not fund_id or not code:
            continue

        # Nạp sẵn dữ liệu cũ nếu có để luôn giữ lịch sử liên tục
        date_map = {}
        old_series = (existing_assets.get(code) or {}).get("series") or []
        for pt in old_series:
            if isinstance(pt, list) and len(pt) == 2:
                date_map[pt[0]] = pt[1]

        # 3 kiểu payload chuẩn của Fmarket get-nav-history
        payload_variants = [
            {"isAllData": 1, "productId": fund_id},
            {"isAllData": True, "productId": fund_id, "fromDate": "", "toDate": ""},
            {"isAllData": 0, "productId": fund_id, "fromDate": "20140101", "toDate": today_compact},
        ]
        modes_to_try = [working_mode] if working_mode is not None else [0, 1, 2]

        for m_idx in modes_to_try:
            try:
                r = requests.post(url_hist, json=payload_variants[m_idx], headers=FMARKET_HEADERS, timeout=20)
                if r.status_code != 200:
                    continue
                h_json = r.json()
                items = h_json.get("data") if isinstance(h_json, dict) else []
                if isinstance(items, list) and len(items) > 0:
                    for it in items:
                        if not isinstance(it, dict):
                            continue
                        d_str = parse_any_date(it.get("navDate") or it.get("date") or it.get("createdAt"))
                        nav_val = it.get("nav") if it.get("nav") is not None else it.get("value")
                        if d_str and nav_val is not None and float(nav_val) > 0:
                            date_map[d_str] = round(float(nav_val), 2)
                    working_mode = m_idx
                    break
                elif idx == 0:
                    print(f"[Debug mẫu quỹ {code} mode {m_idx}]: {str(h_json)[:200]}")
            except Exception:
                continue

        # Tự động cộng dồn điểm NAV mới nhất từ products/filter mỗi ngày
        latest_nav = row.get("nav")
        latest_date = parse_any_date(row.get("navDate") or row.get("lastNavDate") or row.get("updateAt"))
        if latest_date and latest_nav is not None and float(latest_nav) > 0:
            date_map[latest_date] = round(float(latest_nav), 2)

        series = [[d, date_map[d]] for d in sorted(date_map.keys())]
        if len(series) >= 5:
            assets[code] = {
                "code": code,
                "name": name,
                "group": "Quỹ mở",
                "subType": asset_type or "Quỹ mở",
                "currency": "VND",
                "series": series,
            }
        time.sleep(0.15)

    print(f"Đã xử lý xong {len(assets)} quỹ mở từ Fmarket (mode={working_mode})")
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
    except Exception:
        return []


def main():
    existing = load_existing_assets("history-data.js")
    assets = dict(existing)

    # 1. Cập nhật tự động 60+ Quỹ mở Fmarket
    fmarket_assets = fetch_fmarket_funds(existing)
    assets.update(fmarket_assets)

    # 2. Chỉ số VN-Index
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

    # 3. ETF & Cổ phiếu Bluechip Việt Nam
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

    # 4. Kênh Quốc tế quy đổi sang VNĐ theo tỷ giá USD/VND từng ngày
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
    print(f"Hoàn tất xuất file history-data.js với {len(assets)} mã tài sản.")


if __name__ == "__main__":
    main()
