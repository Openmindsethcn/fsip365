import json
import os
import re
import xml.etree.ElementTree as ET
from datetime import datetime, timezone, timedelta
import requests
from bs4 import BeautifulSoup

VN_TZ = timezone(timedelta(hours=7))
OUTPUT_FILE = "market-data.js"
HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
}

DEFAULT_STATE = {
    "updated_at": "",
    "sbvRate": 25725,
    "brentUsd": 90.01,
    "brentChangePct": 0.40,
    "wtiUsd": 81.05,
    "vnIndex": 1643.33,
    "vnChange": -5.30,
    "vnChangePct": -0.32,
    "domesticGold": [
        {
            "brand": "Vàng miếng SJC 999.9",
            "tag": "Vàng miếng quốc gia",
            "badgeClass": "b-sjc",
            "buyLuong": 131.50,
            "sellLuong": 135.50,
        },
        {
            "brand": "Vàng nhẫn DOJI 999.9",
            "tag": "Hưng Thịnh Vượng",
            "badgeClass": "b-doji",
            "buyLuong": 126.00,
            "sellLuong": 130.20,
        },
        {
            "brand": "Vàng nhẫn trơn PNJ 999.9",
            "tag": "Nhẫn ép vỉ 24K",
            "badgeClass": "b-pnj",
            "buyLuong": 125.50,
            "sellLuong": 130.00,
        },
        {
            "brand": "Vàng nhẫn Ngọc Thẩm 24K",
            "tag": "Nhẫn trơn Miền Tây",
            "badgeClass": "b-nt",
            "buyLuong": 119.50,
            "sellLuong": 123.00,
        },
    ],
}


def load_existing_state():
    if not os.path.exists(OUTPUT_FILE):
        return DEFAULT_STATE.copy()
    try:
        with open(OUTPUT_FILE, "r", encoding="utf-8") as f:
            raw = f.read()
        match = re.search(r"window\.MARKET_DATA\s*=\s*(\{.*\});", raw, re.DOTALL)
        if match:
            data = json.loads(match.group(1))
            merged = DEFAULT_STATE.copy()
            merged.update(data)
            return merged
    except Exception as e:
        print("Không đọc được file cũ, dùng mặc định:", e)
    return DEFAULT_STATE.copy()


def update_gold_brand(state, keyword, buy_luong, sell_luong):
    if buy_luong <= 0 or sell_luong <= 0:
        return
    for item in state["domesticGold"]:
        if keyword.lower() in item["brand"].lower():
            item["buyLuong"] = round(float(buy_luong), 2)
            item["sellLuong"] = round(float(sell_luong), 2)
            break


def fetch_vnindex(state):
    try:
        url = "https://bgapidatafeed.vps.com.vn/getlistindexdetail/10"
        res = requests.get(url, headers=HEADERS, timeout=15)
        if res.ok:
            data = res.json()
            if isinstance(data, list) and len(data) > 0:
                item = data[0]
                idx_val = float(item.get("cIndex", 0))
                ot = str(item.get("ot", ""))
                parts = ot.split("|")
                if idx_val > 0:
                    state["vnIndex"] = round(idx_val, 2)
                if len(parts) >= 2:
                    state["vnChange"] = round(float(parts[0]), 2)
                    state["vnChangePct"] = round(float(parts[1]), 2)
                print("OK VN-Index:", state["vnIndex"])
    except Exception as e:
        print("Lỗi lấy VN-Index:", e)


def fetch_oil(state):
    for symbol, key_price, key_pct in [
        ("BZ=F", "brentUsd", "brentChangePct"),
        ("CL=F", "wtiUsd", None),
    ]:
        try:
            url = f"https://query1.finance.yahoo.com/v8/finance/chart/{symbol}?interval=1d&range=2d"
            res = requests.get(url, headers=HEADERS, timeout=15)
            if res.ok:
                meta = res.json()["chart"]["result"][0]["meta"]
                price = float(meta.get("regularMarketPrice", 0))
                prev = float(meta.get("chartPreviousClose", 0))
                if price > 0:
                    state[key_price] = round(price, 2)
                    if key_pct and prev > 0:
                        state[key_pct] = round(((price - prev) / prev) * 100, 2)
        except Exception as e:
            print(f"Lỗi lấy dầu {symbol}:", e)


def fetch_sjc(state):
    try:
        url = "https://sjc.com.vn/GoldPrice/Services/PriceService.ashx"
        res = requests.post(url, headers=HEADERS, timeout=15)
        if res.ok:
            data = res.json()
            for row in data.get("data", []):
                type_name = str(row.get("TypeName", ""))
                if "SJC 1L" in type_name or "1L, 10L" in type_name:
                    buy = float(row.get("BuyValue", 0)) / 1e6
                    sell = float(row.get("SellValue", 0)) / 1e6
                    if buy > 10 and sell > 10:
                        update_gold_brand(state, "SJC", buy, sell)
                        print("OK SJC:", buy, sell)
                        break
    except Exception as e:
        print("Lỗi lấy SJC:", e)


def fetch_pnj(state):
    try:
        url = "https://edge-api.pnj.io/ecom-frontend/v1/get-gold-price?zone=11"
        res = requests.get(url, headers=HEADERS, timeout=15)
        if res.ok:
            data = res.json()
            for row in data.get("data", []):
                name = str(row.get("tensp", ""))
                if "Nhẫn Trơn PNJ" in name or row.get("masp") == "N24":
                    # PNJ trả đơn vị nghìn đồng/chỉ -> chia 100 ra triệu/lượng
                    buy = float(row.get("giamua", 0)) / 100.0
                    sell = float(row.get("giaban", 0)) / 100.0
                    if buy > 10 and sell > 10:
                        update_gold_brand(state, "PNJ", buy, sell)
                        print("OK PNJ:", buy, sell)
                        break
    except Exception as e:
        print("Lỗi lấy PNJ:", e)


def fetch_doji(state):
    try:
        url = "http://giavang.doji.vn/api/giavang/?api_key=258fbd2a72ce8481089d88b678e9fe4f"
        res = requests.get(url, headers=HEADERS, timeout=15)
        if res.ok:
            root = ET.fromstring(res.content)
            for row in root.findall(".//Row"):
                name = row.attrib.get("Name", "")
                if "Nhẫn Tròn 9999" in name or "Hưng Thịnh Vượng" in name:
                    buy_str = re.sub(r"[^\d]", "", row.attrib.get("Buy", "0"))
                    sell_str = re.sub(r"[^\d]", "", row.attrib.get("Sell", "0"))
                    buy = float(buy_str) / 100.0
                    sell = float(sell_str) / 100.0
                    if buy > 10 and sell > 10:
                        update_gold_brand(state, "DOJI", buy, sell)
                        print("OK DOJI:", buy, sell)
                        break
    except Exception as e:
        print("Lỗi lấy DOJI:", e)


def fetch_ngoc_tham(state):
    try:
        url = "https://ngoctham.com/bang-gia-vang/"
        res = requests.get(url, headers=HEADERS, timeout=15)
        if res.ok:
            soup = BeautifulSoup(res.text, "html.parser")
            for tr in soup.find_all("tr"):
                cells = [td.get_text(strip=True) for td in tr.find_all(["td", "th"])]
                row_text = " ".join(cells)
                if ("Nhẫn" in row_text or "999.9" in row_text) and len(cells) >= 3:
                    nums = []
                    for c in cells[1:]:
                        digits = re.sub(r"[^\d]", "", c)
                        if len(digits) >= 7:
                            nums.append(float(digits))
                    if len(nums) >= 2:
                        # Ngọc Thẩm niêm yết VNĐ/chỉ -> nhân 10 chia 1.000.000 ra triệu/lượng
                        buy = (nums[0] * 10) / 1e6
                        sell = (nums[1] * 10) / 1e6
                        if 50 < buy < 300 and 50 < sell < 300:
                            update_gold_brand(state, "Ngọc Thẩm", buy, sell)
                            print("OK Ngọc Thẩm:", buy, sell)
                            break
    except Exception as e:
        print("Lỗi lấy Ngọc Thẩm:", e)


def main():
    state = load_existing_state()
    fetch_vnindex(state)
    fetch_oil(state)
    fetch_sjc(state)
    fetch_pnj(state)
    fetch_doji(state)
    fetch_ngoc_tham(state)

    now_vn = datetime.now(VN_TZ)
    state["updated_at"] = now_vn.strftime("%H:%M ngày %d/%m/%Y")

    js_content = (
        "// Tự động cập nhật bởi GitHub Actions\n"
        f"window.MARKET_DATA = {json.dumps(state, ensure_ascii=False, indent=2)};\n"
    )
    with open(OUTPUT_FILE, "w", encoding="utf-8") as f:
        f.write(js_content)
    print("Đã xuất file:", OUTPUT_FILE)


if __name__ == "__main__":
    main()
