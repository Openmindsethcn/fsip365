import json
import os
from datetime import datetime, timezone, timedelta
import requests

URL = "https://api.fmarket.vn/res/products/filter"

HEADERS = {
    "Accept": "application/json, text/plain, */*",
    "Content-Type": "application/json",
    "Origin": "https://fmarket.vn",
    "Referer": "https://fmarket.vn/",
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
}

PAYLOAD = {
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

ASSET_TYPE_MAP = {
    "STOCK": "Cổ phiếu",
    "BALANCED": "Cân bằng",
    "BOND": "Trái phiếu",
    "MONEY_MARKET": "Trái phiếu",
}


def detect_fund_type(item):
    for key in ("dataFundAssetType", "productAssetType", "fundAssetType"):
        asset = item.get(key)
        if isinstance(asset, dict):
            code = (asset.get("code") or "").upper()
            if code in ASSET_TYPE_MAP:
                return ASSET_TYPE_MAP[code]

    name_lower = (item.get("name") or "").lower()
    if "trái phiếu" in name_lower or "tiền tệ" in name_lower or "thanh khoản" in name_lower:
        return "Trái phiếu"
    if "cân bằng" in name_lower:
        return "Cân bằng"
    return "Cổ phiếu"


def format_date(ts):
    if not ts:
        return ""
    try:
        vn_tz = timezone(timedelta(hours=7))
        if isinstance(ts, (int, float)):
            sec = ts / 1000 if ts > 1e11 else ts
            return datetime.fromtimestamp(sec, tz=vn_tz).strftime("%d/%m/%Y")
        return str(ts)[:10]
    except Exception:
        return ""


def fetch_funds():
    print("Dang ket noi toi he thong du lieu Fmarket...")
    resp = requests.post(URL, headers=HEADERS, json=PAYLOAD, timeout=20)
    resp.raise_for_status()
    raw = resp.json()

    rows = raw.get("data", {}).get("rows", [])
    if not rows:
        raise ValueError("Khong nhan duoc danh sach quy tu Fmarket.")

    funds = []
    for item in rows:
        owner = item.get("owner") or {}
        nav_change = item.get("productNavChange") or {}

        funds.append({
            "code": item.get("shortName") or item.get("code") or "",
            "name": item.get("name") or "",
            "company": owner.get("shortName") or owner.get("name") or "",
            "type": detect_fund_type(item),
            "nav": item.get("nav"),
            "navDate": format_date(nav_change.get("updateAt") or item.get("navDate")),
            "m6": nav_change.get("navTo6Months"),
            "y1": nav_change.get("navTo12Months"),
            "y3": nav_change.get("navTo36Months"),
            "inception": nav_change.get("navToBeginning"),
        })

    vn_tz = timezone(timedelta(hours=7))
    output = {
        "updated_at": datetime.now(vn_tz).strftime("%H:%M %d/%m/%Y"),
        "total": len(funds),
        "funds": funds,
    }

    base_dir = os.path.dirname(os.path.abspath(__file__))
    json_path = os.path.join(base_dir, "funds.json")
    js_path = os.path.join(base_dir, "funds-data.js")

    with open(json_path, "w", encoding="utf-8") as f:
        json.dump(output, f, ensure_ascii=False, indent=2)

    with open(js_path, "w", encoding="utf-8") as f:
        f.write("window.FMARKET_DATA = ")
        json.dump(output, f, ensure_ascii=False)
        f.write(";\n")

    print(f"Thanh cong! Da keo va phan loai {len(funds)} quy mo.")


if __name__ == "__main__":
    fetch_funds()