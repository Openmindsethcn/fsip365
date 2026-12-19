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
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    "Accept-Language": "vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7",
}

DEFAULT_STATE = {
    "updated_at": "",
    "sbvRate": 25717,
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


def parse_usd_vnd(text):
    """Trích xuất tỷ giá USD/VND hợp lệ (khoảng 22.000 - 32.000 đồng)."""
    matches = re.findall(r"\b(2[2-9]|3[0-2])[\.,](\d{3})(?:[\.,]\d{1,2})?\b", str(text))
    for head, tail in matches:
        val = int(f"{head}{tail}")
        if 22000 <= val <= 32000:
            return val
    return 0


def parse_gold_cell(text):
    """Chuẩn hóa mọi định dạng giá vàng VN về đơn vị triệu đồng/lượng."""
    cleaned = re.sub(r"\b999[\.,]?9\b|\b24k\b", "", str(text), flags=re.IGNORECASE)
    matches = re.findall(r"\d[\d\.,]{3,}", cleaned)
    for m in matches:
        digits = re.sub(r"[^\d]", "", m)
        if len(digits) < 4:
            continue
        val = float(digits)
        while val > 400.0:
            val /= 10.0
        if 50.0 <= val <= 400.0:
            return round(val, 2)
    return 0.0


def update_gold_brand(state, keyword, buy_luong, sell_luong):
    if buy_luong <= 0 or sell_luong <= 0 or buy_luong > sell_luong:
        return False
    for item in state["domesticGold"]:
        if keyword.lower() in item["brand"].lower():
            item["buyLuong"] = round(float(buy_luong), 2)
            item["sellLuong"] = round(float(sell_luong), 2)
            return True
    return False


def fetch_sbv_rate(state):
    # Nguồn 1: Cổng thông tin Ngân hàng Nhà nước Việt Nam (sbv.gov.vn)
    try:
        url = "https://www.sbv.gov.vn/webcenter/portal/vi/menu/rm/tygia"
        res = requests.get(url, headers=HEADERS, timeout=15)
        if res.ok:
            soup = BeautifulSoup(res.text, "html.parser")
            for el in soup.find_all(["tr", "p", "div", "span"]):
                txt = el.get_text(" ", strip=True)
                if len(txt) < 220 and ("Tỷ giá trung tâm" in txt or "Đô la Mỹ" in txt or "USD" in txt):
                    rate = parse_usd_vnd(txt)
                    if rate > 0:
                        state["sbvRate"] = rate
                        print("OK SBV Rate (Nguồn 1 - sbv.gov.vn):", rate)
                        return
    except Exception as e:
        print("SBV Nguồn 1 không phản hồi:", e)

    # Nguồn 2: Trang tổng hợp tỷ giá trung tâm NHNN (gia.ai.vn)
    try:
        url = "https://gia.ai.vn/ty-gia-trung-tam"
        res = requests.get(url, headers=HEADERS, timeout=15)
        if res.ok:
            soup = BeautifulSoup(res.text, "html.parser")
            page_text = soup.get_text(" ", strip=True)
            match = re.search(r"Tỷ giá trung tâm[^\.]{0,90}", page_text, flags=re.IGNORECASE)
            if match:
                rate = parse_usd_vnd(match.group(0))
                if rate > 0:
                    state["sbvRate"] = rate
                    print("OK SBV Rate (Nguồn 2 - gia.ai.vn):", rate)
                    return
    except Exception as e:
        print("SBV Nguồn 2 lỗi:", e)

    # Nguồn 3: Dự phòng từ bảng tỷ giá 24h
    try:
        url = "https://www.24h.com.vn/ty-gia-ngoai-te-ttcb-c426.html"
        res = requests.get(url, headers=HEADERS, timeout=15)
        if res.ok:
            soup = BeautifulSoup(res.text, "html.parser")
            for tr in soup.find_all("tr"):
                txt = tr.get_text(" ", strip=True)
                if "trung tâm" in txt.lower() and len(txt) < 200:
                    rate = parse_usd_vnd(txt)
                    if rate > 0:
                        state["sbvRate"] = rate
                        print("OK SBV Rate (Nguồn 3 - 24h):", rate)
                        return
    except Exception as e:
        print("SBV Nguồn 3 lỗi:", e)

    print("Cảnh báo: Không lấy được tỷ giá trung tâm NHNN từ cả 3 nguồn, giữ số liệu cũ.")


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
                    buy = parse_gold_cell(row.get("BuyValue", 0))
                    sell = parse_gold_cell(row.get("SellValue", 0))
                    if update_gold_brand(state, "SJC", buy, sell):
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
                    buy = parse_gold_cell(row.get("giamua", 0))
                    sell = parse_gold_cell(row.get("giaban", 0))
                    if update_gold_brand(state, "PNJ", buy, sell):
                        print("OK PNJ:", buy, sell)
                        break
    except Exception as e:
        print("Lỗi lấy PNJ:", e)


def fetch_doji(state):
    # Nguồn 1: API chính thức của DOJI (HTTPS)
    try:
        url = "https://giavang.doji.vn/api/giavang/?api_key=258fbd2a72ce8481089d88b678e9fe4f"
        res = requests.get(url, headers=HEADERS, timeout=12)
        if res.ok and "<Row" in res.text:
            root = ET.fromstring(res.content)
            for row in root.findall(".//Row"):
                name = row.attrib.get("Name", "")
                if "Hưng Thịnh Vượng" in name or "Nhẫn Tròn 9999" in name:
                    buy = parse_gold_cell(row.attrib.get("Buy", ""))
                    sell = parse_gold_cell(row.attrib.get("Sell", ""))
                    if update_gold_brand(state, "DOJI", buy, sell):
                        print("OK DOJI (Nguồn 1 - API DOJI):", buy, sell)
                        return
    except Exception as e:
        print("DOJI Nguồn 1 không phản hồi:", e)

    # Nguồn 2: Bảng tổng hợp chuyên biệt DOJI tại giavang.org
    try:
        url = "https://giavang.org/trong-nuoc/doji/"
        res = requests.get(url, headers=HEADERS, timeout=15)
        if res.ok:
            soup = BeautifulSoup(res.text, "html.parser")
            for tr in soup.find_all("tr"):
                cells = [td.get_text(" ", strip=True) for td in tr.find_all(["td", "th"])]
                row_text = " ".join(cells)
                if ("Hưng Thịnh Vượng" in row_text or "Nhẫn Tròn 9999" in row_text) and len(cells) >= 3:
                    prices = [parse_gold_cell(c) for c in cells[1:]]
                    prices = [p for p in prices if p > 0]
                    if len(prices) >= 2 and update_gold_brand(state, "DOJI", prices[0], prices[1]):
                        print("OK DOJI (Nguồn 2 - giavang.org):", prices[0], prices[1])
                        return
    except Exception as e:
        print("DOJI Nguồn 2 lỗi:", e)

    # Nguồn 3: Dự phòng từ bảng giá vàng 24h
    try:
        url = "https://www.24h.com.vn/gia-vang-hom-nay-c425.html"
        res = requests.get(url, headers=HEADERS, timeout=15)
        if res.ok:
            soup = BeautifulSoup(res.text, "html.parser")
            for tr in soup.find_all("tr"):
                cells = [td.get_text(" ", strip=True) for td in tr.find_all(["td", "th"])]
                row_text = " ".join(cells)
                if ("DOJI" in row_text and ("Nhẫn" in row_text or "Hưng Thịnh" in row_text)) and len(cells) >= 3:
                    prices = [parse_gold_cell(c) for c in cells[1:]]
                    prices = [p for p in prices if p > 0]
                    if len(prices) >= 2 and update_gold_brand(state, "DOJI", prices[0], prices[1]):
                        print("OK DOJI (Nguồn 3 - 24h):", prices[0], prices[1])
                        return
    except Exception as e:
        print("DOJI Nguồn 3 lỗi:", e)

    print("Cảnh báo: Không lấy được DOJI từ cả 3 nguồn, giữ giá cũ.")


def fetch_ngoc_tham(state):
    try:
        url = "https://ngoctham.com/bang-gia-vang/"
        res = requests.get(url, headers=HEADERS, timeout=15)
        if res.ok:
            soup = BeautifulSoup(res.text, "html.parser")
            for tr in soup.find_all("tr"):
                cells = [td.get_text(" ", strip=True) for td in tr.find_all(["td", "th"])]
                row_text = " ".join(cells)
                if ("Nhẫn" in row_text or "999.9" in row_text) and len(cells) >= 3:
                    prices = [parse_gold_cell(c) for c in cells[1:]]
                    prices = [p for p in prices if p > 0]
                    if len(prices) >= 2 and update_gold_brand(state, "Ngọc Thẩm", prices[0], prices[1]):
                        print("OK Ngọc Thẩm:", prices[0], prices[1])
                        break
    except Exception as e:
        print("Lỗi lấy Ngọc Thẩm:", e)


def main():
    state = load_existing_state()
    fetch_sbv_rate(state)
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
