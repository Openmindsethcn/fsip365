/* FSIP365 - Bang Gia Vang & Chi so Vi mo */

/* ================= 4. GOLD & MACRO MARKET BOARD ================= */
 let goldUnit = 'luong';

 const marketState = {
 updated_at: '',
 xauUsd: 3657.75,
 xauChangePct: -0.38,
 usdVndMarket: 26047,
 sbvRate: 25717,
 btcUsd: 46911.20,
 btcChangePct: 2.66,
 brentUsd: 90.01,
 brentChangePct: 0.40,
 wtiUsd: 81.05,
 vnIndex: 1643.33,
 vnChange: -5.30,
 vnChangePct: -0.32,
 domesticGold: [
 {
 brand: 'Vàng miếng SJC 999.9',
 tag: 'Vàng miếng quốc gia',
 badgeClass: 'b-sjc',
 buyLuong: 131.50,
 sellLuong: 135.50
 },
 {
 brand: 'Vàng nhẫn DOJI 999.9',
 tag: 'Hưng Thịnh Vượng',
 badgeClass: 'b-doji',
 buyLuong: 126.00,
 sellLuong: 130.20
 },
 {
 brand: 'Vàng nhẫn trơn PNJ 999.9',
 tag: 'Nhẫn ép vỉ 24K',
 badgeClass: 'b-pnj',
 buyLuong: 125.50,
 sellLuong: 130.00
 },
 {
 brand: 'Vàng nhẫn Ngọc Thẩm 24K',
 tag: 'Nhẫn trơn Miền Tây',
 badgeClass: 'b-nt',
 buyLuong: 119.50,
 sellLuong: 123.00
 }
 ]
 };

 if (window.MARKET_DATA && typeof window.MARKET_DATA === 'object') {
 Object.assign(marketState, window.MARKET_DATA);
 }

 function fmtVi(num, decimals = 2) {
 return Number(num).toLocaleString('vi-VN', {
 minimumFractionDigits: decimals,
 maximumFractionDigits: decimals
 });
 }

 function setGoldUnit(unit) {
 goldUnit = unit;
 document.getElementById('btn-luong')?.classList.toggle('active', unit === 'luong');
 document.getElementById('btn-chi')?.classList.toggle('active', unit === 'chi');
 renderGoldTable();
 }

 function renderGoldTable() {
 const esc = typeof escapeHtml === 'function' ? escapeHtml : (s => String(s || ''));
 const domesticSyncEl = document.getElementById('gold-domestic-sync');
 if (domesticSyncEl) {
 if (marketState.updated_at) {
 domesticSyncEl.innerHTML = `🕒 Cập nhật giá vàng SJC, DOJI, PNJ, Ngọc Thẩm lúc: <strong>${esc(marketState.updated_at)}</strong>`;
 } else {
 domesticSyncEl.innerHTML = `🕒 Giá vàng SJC, DOJI, PNJ, Ngọc Thẩm: <strong>Dữ liệu tham chiếu mặc định</strong>`;
 }
 }

 const tbody = document.getElementById('gold-tbody');
 if (!tbody) return;
 const factor = goldUnit === 'luong' ? 1 : 0.1;
 const unitLabel = goldUnit === 'luong' ? 'tr/lượng' : 'tr/chỉ';

 const worldVndLuong = (marketState.xauUsd * 1.205653 * marketState.usdVndMarket) / 1e6;
 const worldVndDisplay = worldVndLuong * factor;
 const xauSign = marketState.xauChangePct >= 0 ? '+' : '';
 const xauCls = marketState.xauChangePct >= 0 ? 'pos' : 'neg';

 const worldRow = `
 <tr id="row-xau">
 <td>
 <strong>Vàng Thế giới (XAU/USD)</strong>
 <span class="sub-note">Giao ngay quốc tế (Tham chiếu PAXG/USDT real-time) • Quy đổi chưa gồm thuế, phí</span>
 </td>
 <td><span class="brand-badge b-world">Quốc tế (LIVE)</span></td>
 <td colspan="2" data-label="Giá quốc tế">
 <span class="price-strong">$${fmtVi(marketState.xauUsd, 2)} /oz</span>
 <span class="${xauCls}" style="margin-left:8px; font-size:0.85rem;">(${xauSign}${fmtVi(marketState.xauChangePct, 2)}%)</span>
 <span class="sub-note">Quy đổi tham khảo: ≈ <strong>${fmtVi(worldVndDisplay, 2)} ${unitLabel}</strong></span>
 </td>
 <td data-label="Chênh lệch"><span class="spread-tag">Theo thị trường</span></td>
 </tr>
 `;

 const domesticRows = marketState.domesticGold.map(item => {
 const buy = item.buyLuong * factor;
 const sell = item.sellLuong * factor;
 const spread = (item.sellLuong - item.buyLuong) * factor;
 const breakEvenPct = item.buyLuong > 0 ? ((item.sellLuong - item.buyLuong) / item.buyLuong) * 100 : 0;
 return `
 <tr>
 <td><strong>${esc(item.brand)}</strong></td>
 <td><span class="brand-badge ${esc(item.badgeClass)}">${esc(item.tag)}</span></td>
 <td data-label="Mua vào"><span class="price-strong">${fmtVi(buy, 2)}</span> <span style="font-size:0.82rem; color:#64748b;">${unitLabel}</span></td>
 <td data-label="Bán ra"><span class="price-strong" style="color:#d97706;">${fmtVi(sell, 2)}</span> <span style="font-size:0.82rem; color:#64748b;">${unitLabel}</span></td>
 <td data-label="Chênh lệch"><span class="spread-tag">${fmtVi(spread, 2)} ${unitLabel}</span><span class="sub-note">Hòa vốn: +${fmtVi(breakEvenPct, 2)}%</span></td>
 </tr>
 `;
 }).join('');

 tbody.innerHTML = worldRow + domesticRows;
 }

 function renderMacroCards() {
 const vnSign = marketState.vnChange >= 0 ? '▲ +' : '▼ ';
 const vnCls = marketState.vnChange >= 0 ? 'pos' : 'neg';
 const valVnEl = document.getElementById('val-vnindex');
 const subVnEl = document.getElementById('sub-vnindex');
 if (valVnEl) valVnEl.innerText = fmtVi(marketState.vnIndex, 2);
 if (subVnEl) {
 subVnEl.innerHTML =
 `<span class="${vnCls}">${vnSign}${fmtVi(marketState.vnChange, 2)} (${fmtVi(marketState.vnChangePct, 2)}%)</span> • HOSE`;
 }

 const valUsdEl = document.getElementById('val-usd');
 const subUsdEl = document.getElementById('sub-usd');
 if (valUsdEl) valUsdEl.innerText = Number(marketState.sbvRate).toLocaleString('vi-VN') + ' đ';
 const sbvSourceNote = marketState.updated_at ? `NHNN (${marketState.updated_at})` : 'NHNN công bố';
 if (subUsdEl) {
 subUsdEl.innerText =
 `${sbvSourceNote} • Quốc tế: ~${Number(Math.round(marketState.usdVndMarket)).toLocaleString('vi-VN')} đ`;
 }

 const btcSign = marketState.btcChangePct >= 0 ? '▲ +' : '▼ ';
 const btcCls = marketState.btcChangePct >= 0 ? 'pos' : 'neg';
 const btcVndTrieu = (marketState.btcUsd * marketState.usdVndMarket) / 1e6;
 const valBtcEl = document.getElementById('val-btc');
 const subBtcEl = document.getElementById('sub-btc');
 if (valBtcEl) {
 valBtcEl.innerText = '$' + Number(marketState.btcUsd).toLocaleString('en-US', {
 minimumFractionDigits: 2,
 maximumFractionDigits: 2
 });
 }
 if (subBtcEl) {
 subBtcEl.innerHTML =
 `<span class="${btcCls}">${btcSign}${fmtVi(marketState.btcChangePct, 2)}%</span> • ≈ ${fmtVi(btcVndTrieu, 0)} tr VNĐ`;
 }

 const oilSign = marketState.brentChangePct >= 0 ? '+' : '';
 const oilCls = marketState.brentChangePct >= 0 ? 'pos' : 'neg';
 const valOilEl = document.getElementById('val-oil');
 const subOilEl = document.getElementById('sub-oil');
 if (valOilEl) {
 valOilEl.innerHTML =
 `$${fmtVi(marketState.brentUsd, 2)} <span style="font-size:0.85rem; font-weight:500; color:#64748b;">/thùng</span>`;
 }
 if (subOilEl) {
 subOilEl.innerHTML =
 `Brent: <strong>$${fmtVi(marketState.brentUsd, 2)}</strong> (<span class="${oilCls}">${oilSign}${fmtVi(marketState.brentChangePct, 2)}%</span>) • WTI: <strong>$${fmtVi(marketState.wtiUsd, 2)}</strong>`;
 }
 }

 function flashElement(id) {
 const el = document.getElementById(id);
 if (!el) return;
 el.classList.remove('flash-update');
 void el.offsetWidth;
 el.classList.add('flash-update');
 }

 async function fetchUsdRateOnce() {
 try {
 const fxRes = await fetch('https://open.er-api.com/v6/latest/USD');
 if (fxRes.ok) {
 const fxData = await fxRes.json();
 if (fxData && fxData.rates && fxData.rates.VND) {
 marketState.usdVndMarket = fxData.rates.VND;
 renderGoldTable();
 renderMacroCards();
 }
 }
 } catch (e) {}
 }

 async function refreshAllLive(force = false) {
 if (document.hidden && !force) return;

 try {
 const btcRes = await fetch('https://api.binance.com/api/v3/ticker/24hr?symbol=BTCUSDT');
 if (btcRes.ok) {
 const btcData = await btcRes.json();
 marketState.btcUsd = parseFloat(btcData.lastPrice);
 marketState.btcChangePct = parseFloat(btcData.priceChangePercent);
 flashElement('card-btc');
 }
 } catch (e) {}

 try {
 const goldRes = await fetch('https://api.binance.com/api/v3/ticker/24hr?symbol=PAXGUSDT');
 if (goldRes.ok) {
 const goldData = await goldRes.json();
 marketState.xauUsd = parseFloat(goldData.lastPrice);
 marketState.xauChangePct = parseFloat(goldData.priceChangePercent);
 flashElement('row-xau');
 }
 } catch (e) {}

 renderGoldTable();
 renderMacroCards();

 const now = new Date();
 const timeStr = now.toLocaleTimeString('vi-VN') + ' ngày ' + now.toLocaleDateString('vi-VN');
 const lastSyncEl = document.getElementById('last-sync');
 if (lastSyncEl) lastSyncEl.innerText = 'Đồng bộ quốc tế lúc: ' + timeStr;
 }

 function manualRefreshAll() {
 fetchUsdRateOnce();
 refreshAllLive(true);
 }

 document.addEventListener('visibilitychange', () => {
 if (!document.hidden) {
 refreshAllLive(true);
 }
 });

 let lastWasMobile = window.innerWidth <= 768;
 window.addEventListener('resize', () => {
 const nowMobile = window.innerWidth <= 768;
 if (nowMobile !== lastWasMobile) {
 lastWasMobile = nowMobile;
 if (typeof renderFunds === 'function') renderFunds();
 }
 });
