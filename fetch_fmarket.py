import json
import os
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone, timedelta
import requests

URL = "https://api.fmarket.vn/res/products/filter"
DETAIL_URL_TMPL = "https://api.fmarket.vn/res/products/{fund_id}"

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
            if ts <= 0:
                return ""
            sec = ts / 1000 if ts > 1e11 else ts
            dt = datetime.fromtimestamp(sec, tz=vn_tz)
            if dt.year < 1995:
                return ""
            return dt.strftime("%d/%m/%Y")
        s = str(ts).strip()
        if s.startswith("1970"):
            return ""
        return s[:10]
    except Exception:
        return ""


def parse_fee_tiers(fee_list, fee_type):
    if not isinstance(fee_list, list):
        return []

    filtered = [f for f in fee_list if isinstance(f, dict) and f.get("type") == fee_type]
    normal_only = [
        f for f in filtered
        if ((f.get("productProgram") or {}).get("scheme") or {}).get("code") == "NORMAL"
    ]
    source = normal_only if normal_only else filtered

    seen = set()
    tiers = []
    for f in source:
        fee_val = f.get("fee")
        if fee_val is None:
            continue
        begin_v = f.get("beginVolume")
        end_v = f.get("endVolume")
        begin_op = (f.get("beginRelationalOperator") or {}).get("code") or ">="
        end_op = (f.get("endRelationalOperator") or {}).get("code") or "<"
        unit = f.get("feeUnitType") or ("DAY" if f.get("isUnitByDay") else "MONTH")
        sig = (begin_v, end_v, fee_val, unit)
        if sig in seen:
            continue
        seen.add(sig)
        tiers.append({
            "min": begin_v,
            "minOp": begin_op,
            "max": end_v,
            "maxOp": end_op,
            "fee": round(float(fee_val), 4),
            "unit": unit,
        })

    tiers.sort(key=lambda x: (x["min"] if x["min"] is not None else -1))
    return tiers


def fetch_fund_detail(session, fund_id):
    if not fund_id:
        return {}
    try:
        resp = session.get(DETAIL_URL_TMPL.format(fund_id=fund_id), headers=HEADERS, timeout=15)
        if resp.status_code != 200:
            return {}
        data = resp.json().get("data")
        return data if isinstance(data, dict) else {}
    except Exception:
        return {}


def build_fund_record(item, detail):
    owner = item.get("owner") or {}
    nav_change = item.get("productNavChange") or {}
    extra = item.get("extra") or {}
    fund_report = detail.get("fundReport") or {}
    risk_obj = detail.get("riskLevel") or {}
    sup_bank = (detail.get("productSupervisoryBankAccount") or {}).get("bank") or {}

    asset_alloc = []
    for a in (detail.get("productAssetHoldingList") or []):
        if not isinstance(a, dict) or a.get("assetPercent") is None:
            continue
        at = a.get("assetType") or {}
        asset_alloc.append({
            "code": at.get("code") or "",
            "name": at.get("name") or "",
            "pct": round(float(a.get("assetPercent")), 2),
            "color": at.get("colorCode") or "",
        })

    raw_holdings = detail.get("productTopHoldingList") or detail.get("productTopHoldingBondList") or []
    top_holdings = []
    for h in raw_holdings[:10]:
        if not isinstance(h, dict) or not h.get("stockCode"):
            continue
        top_holdings.append({
            "code": h.get("stockCode") or "",
            "industry": h.get("industry") or "",
            "pct": round(float(h.get("netAssetPercent")), 2) if h.get("netAssetPercent") is not None else None,
            "type": h.get("type") or "",
        })

    industries = []
    for ind in (detail.get("productIndustriesHoldingList") or []):
        if not isinstance(ind, dict) or not ind.get("industry") or ind.get("assetPercent") is None:
            continue
        industries.append({
            "name": ind.get("industry"),
            "pct": round(float(ind.get("assetPercent")), 2),
        })

    documents = []
    for doc in (detail.get("productDocuments") or [])[:5]:
        if not isinstance(doc, dict) or not doc.get("url"):
            continue
        doc_type = (doc.get("documentType") or {}).get("name") or ""
        documents.append({
            "name": doc.get("fileName") or doc_type or "Tài liệu",
            "applyAt": doc.get("applyAt") or "",
            "url": doc.get("url"),
        })

    fee_list = detail.get("productFeeList") or []
    buy_fees = parse_fee_tiers(fee_list, "BUY")
    sell_fees = parse_fee_tiers(fee_list, "SELL")
    sip_sell_fees = parse_fee_tiers(detail.get("productFeeSipList") or [], "SELL")

    return {
        "id": item.get("id"),
        "code": item.get("shortName") or item.get("code") or "",
        "name": item.get("name") or "",
        "company": owner.get("shortName") or owner.get("name") or "",
        "companyFull": owner.get("name") or "",
        "depository": (owner.get("securityDepositoryCenter") or {}).get("name") or "",
        "type": detect_fund_type(item),
        "nav": item.get("nav"),
        "navDate": format_date(extra.get("lastNAVDate") or item.get("navDate") or nav_change.get("updateAt")),
        "m1": nav_change.get("navTo1Months"),
        "m3": nav_change.get("navTo3Months"),
        "m6": nav_change.get("navTo6Months"),
        "ytd": nav_change.get("navToLastYear"),
        "y1": nav_change.get("navTo12Months"),
        "y3": nav_change.get("navTo36Months"),
        "y3Ann": nav_change.get("annualizedReturn36Months"),
        "y5": nav_change.get("navTo60Months"),
        "y7": nav_change.get("navTo7Years"),
        "y10": nav_change.get("navTo10Years"),
        "inception": nav_change.get("navToBeginning") or nav_change.get("navToEstablish"),
        "inceptionDate": format_date(item.get("firstIssueAt")),
        "managementFee": item.get("managementFee"),
        "aum": fund_report.get("totalAssetValue"),
        "aumStr": fund_report.get("totalAssetValueStr") or "",
        "riskLevel": risk_obj.get("name") or "",
        "supervisoryBank": sup_bank.get("shortName") or sup_bank.get("name") or "",
        "buyMin": detail.get("buyMinValue"),
        "completeDays": item.get("completeTransactionDuration"),
        "tradingDays": detail.get("productTransactionDateModelList") or [],
        "closedOrderAt": detail.get("closedOrderBookAt") or "",
        "website": item.get("websiteURL") or item.get("website") or "",
        "description": (item.get("description") or "").strip(),
        "buyFees": buy_fees,
        "sellFees": sell_fees,
        "sipSellFees": sip_sell_fees,
        "assetAllocation": asset_alloc,
        "topHoldings": top_holdings,
        "industries": industries,
        "documents": documents,
    }


def fetch_funds():
    print("Dang ket noi toi he thong du lieu Fmarket...")
    session = requests.Session()
    resp = session.post(URL, headers=HEADERS, json=PAYLOAD, timeout=20)
    resp.raise_for_status()
    raw = resp.json()

    rows = raw.get("data", {}).get("rows", [])
    if not rows:
        raise ValueError("Khong nhan duoc danh sach quy tu Fmarket.")

    details_by_id = {}
    fund_ids = [item.get("id") for item in rows if item.get("id")]
    with ThreadPoolExecutor(max_workers=8) as executor:
        future_map = {executor.submit(fetch_fund_detail, session, fid): fid for fid in fund_ids}
        for fut in as_completed(future_map):
            fid = future_map[fut]
            details_by_id[fid] = fut.result() or {}

    funds = [build_fund_record(item, details_by_id.get(item.get("id"), {})) for item in rows]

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

    print(f"Thanh cong! Da keo va phan loai {len(funds)} quy mo (kem chi tiet AUM, bieu phi, danh muc).")


if __name__ == "__main__":
    fetch_funds()
