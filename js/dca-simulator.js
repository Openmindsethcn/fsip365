/* FSIP365 - La ban Phan bo & Phong thi nghiem Lich su DCA */

/* ================= 2. HISTORICAL DCA & PORTFOLIO SIMULATOR (HISTORY-DATA.JS) ================= */
 const DCA_COLORS = [
 { hex: '#059669', bg: 'rgba(5, 150, 105, 0.10)', chipCls: 'c0', pickCls: 'picked-0' },
 { hex: '#d97706', bg: 'rgba(217, 119, 6, 0.10)', chipCls: 'c1', pickCls: 'picked-1' },
 { hex: '#2563eb', bg: 'rgba(37, 99, 235, 0.10)', chipCls: 'c2', pickCls: 'picked-2' }
 ];

 const fallbackHistory = {
 updated_at: 'Dữ liệu mẫu',
 total_assets: 3,
 assets: {
 VESAF: {
 code: 'VESAF',
 name: 'Quỹ Đầu tư Cổ phiếu Tiếp cận Thị trường VinaCapital',
 group: 'Quỹ mở',
 subType: 'Quỹ cổ phiếu',
 currency: 'VND',
 series: [['2022-04-01', 26500], ['2022-11-15', 19200], ['2023-06-12', 24500], ['2024-01-10', 27800], ['2024-06-10', 30200], ['2025-01-10', 31450]]
 },
 DCDS: {
 code: 'DCDS',
 name: 'Quỹ Đầu tư Chứng khoán Năng động DC',
 group: 'Quỹ mở',
 subType: 'Quỹ cổ phiếu',
 currency: 'VND',
 series: [['2022-04-01', 72000], ['2022-11-15', 51500], ['2023-06-12', 64000], ['2024-01-10', 73500], ['2024-06-10', 81000], ['2025-01-10', 84200]]
 },
 VFF: {
 code: 'VFF',
 name: 'Quỹ Đầu tư Trái phiếu Bảo Thịnh VinaCapital',
 group: 'Quỹ mở',
 subType: 'Quỹ trái phiếu',
 currency: 'VND',
 series: [['2022-04-01', 11200], ['2022-11-15', 11650], ['2023-06-12', 12180], ['2024-01-10', 12720], ['2024-06-10', 13150], ['2025-01-10', 13680]]
 }
 }
 };

 const histData = (window.HISTORY_DATA && window.HISTORY_DATA.assets && Object.keys(window.HISTORY_DATA.assets).length > 0)
 ? window.HISTORY_DATA
 : fallbackHistory;

 let dcaSelectedCodes = [];
 let dcaMode = 'compare'; // 'compare' | 'portfolio'
 let dcaWeights = {}; // { CODE: number }
 let dcaRebalanceFreq = '12m'; // 'none' | '6m' | '12m'
 let dcaCurrentGroup = 'ALL';
 let dcaChartInstance = null;
 let dcaDrawdownChartInstance = null;
 let dcaLogOpen = false;

 function parseIsoDate(str) {
 const [y, m, d] = str.split('-').map(Number);
 return new Date(y, m - 1, d);
 }

 function formatIsoDate(dt) {
 const y = dt.getFullYear();
 const m = String(dt.getMonth() + 1).padStart(2, '0');
 const d = String(dt.getDate()).padStart(2, '0');
 return `${y}-${m}-${d}`;
 }

 function formatVnDate(str) {
 if (!str || str.length < 10) return str || '—';
 const [y, m, d] = str.slice(0, 10).split('-');
 return `${d}/${m}/${y}`;
 }

 function formatDurationDays(days) {
 if (!days || days <= 0) return '0 ngày (Luôn xanh)';
 if (days < 45) return `${Math.round(days)} ngày`;
 const months = (days / 30.4375).toFixed(1).replace('.', ',');
 return `${months} tháng (${Math.round(days)} ngày)`;
 }

 function initDcaSimulator() {
 const allKeys = Object.keys(histData.assets);
 const statusEl = document.getElementById('dca-data-status');
 if (statusEl) {
 statusEl.innerText = `Phòng thí nghiệm dữ liệu lịch sử thực tế (${allKeys.length} quỹ mở, ETF, chỉ số & kênh quốc tế) • Cập nhật lúc: ${histData.updated_at}`;
 }

 const defaultPair = ['VESAF', 'DCDS'].filter(c => histData.assets[c]);
 dcaSelectedCodes = defaultPair.length >= 2 ? defaultPair : allKeys.slice(0, 2);
 syncDefaultWeights();

 let maxDate = '2020-01-01';
 allKeys.forEach(k => {
 const s = histData.assets[k].series;
 if (s && s.length > 0) {
 const lastD = s[s.length - 1][0];
 if (lastD > maxDate) maxDate = lastD;
 }
 });
 const endInput = document.getElementById('dca-end');
 if (endInput) endInput.value = maxDate;

 setDcaTimeRange('3y', false);
 renderStrategyExtra();
 renderDcaSelectedChips();
 renderPortfolioWeightBox();
 renderDcaAssetPool();
 runDcaSimulation();
 }

 function syncDefaultWeights() {
 const n = dcaSelectedCodes.length;
 if (n === 0) {
 dcaWeights = {};
 return;
 }
 if (n === 1) {
 dcaWeights = { [dcaSelectedCodes[0]]: 100 };
 } else if (n === 2) {
 dcaWeights = { [dcaSelectedCodes[0]]: 70, [dcaSelectedCodes[1]]: 30 };
 } else {
 dcaWeights = { [dcaSelectedCodes[0]]: 50, [dcaSelectedCodes[1]]: 30, [dcaSelectedCodes[2]]: 20 };
 }
 }

 function setDcaMode(mode) {
 dcaMode = mode;
 document.getElementById('btn-mode-compare').classList.toggle('active', mode === 'compare');
 document.getElementById('btn-mode-portfolio').classList.toggle('active', mode === 'portfolio');
 if (mode === 'portfolio') {
 const sum = dcaSelectedCodes.reduce((acc, c) => acc + (Number(dcaWeights[c]) || 0), 0);
 if (Math.abs(sum - 100) > 0.1) syncDefaultWeights();
 }
 renderPortfolioWeightBox();
 runDcaSimulation();
 }

 function setPortfolioPresetWeights(arr) {
 dcaSelectedCodes.forEach((c, idx) => {
 dcaWeights[c] = arr[idx] !== undefined ? arr[idx] : 0;
 });
 renderPortfolioWeightBox();
 runDcaSimulation();
 }

 function updateSingleWeight(code, val) {
 dcaWeights[code] = Math.max(0, Math.min(100, parseFloat(val) || 0));
 updateWeightSumBadge();
 runDcaSimulation();
 }

 function normalizePortfolioWeights() {
 const sum = dcaSelectedCodes.reduce((acc, c) => acc + (Number(dcaWeights[c]) || 0), 0);
 if (sum <= 0) {
 syncDefaultWeights();
 } else {
 let running = 0;
 dcaSelectedCodes.forEach((c, idx) => {
 if (idx === dcaSelectedCodes.length - 1) {
 dcaWeights[c] = Math.max(0, Math.round(100 - running));
 } else {
 const w = Math.round((dcaWeights[c] / sum) * 100);
 dcaWeights[c] = w;
 running += w;
 }
 });
 }
 renderPortfolioWeightBox();
 runDcaSimulation();
 }

 function updateWeightSumBadge() {
 const badge = document.getElementById('dca-weight-sum-badge');
 if (!badge) return;
 const sum = dcaSelectedCodes.reduce((acc, c) => acc + (Number(dcaWeights[c]) || 0), 0);
 if (Math.abs(sum - 100) < 0.1) {
 badge.innerHTML = `<span style="color:var(--green); font-weight:700;">Tổng: 100% ✓</span>`;
 } else {
 badge.innerHTML = `<span style="color:var(--red); font-weight:700;">Tổng: ${sum}%</span> <button type="button" class="quick-pill" style="margin-left:4px;" onclick="normalizePortfolioWeights()">Chuẩn hóa 100%</button>`;
 }
 }

 function renderPortfolioWeightBox() {
 const box = document.getElementById('dca-portfolio-box');
 if (!box) return;
 if (dcaMode !== 'portfolio') {
 box.style.display = 'none';
 return;
 }
 box.style.display = 'block';

 if (dcaSelectedCodes.length === 0) {
 box.innerHTML = `<div style="font-size:0.84rem; color:#92400e;">Chọn 1–3 quỹ bên dưới để chia tỷ trọng danh mục.</div>`;
 return;
 }

 const rows = dcaSelectedCodes.map((code, idx) => {
 const cHex = DCA_COLORS[idx] ? DCA_COLORS[idx].hex : '#059669';
 const w = dcaWeights[code] !== undefined ? dcaWeights[code] : 0;
 return `
 <div class="dca-weight-row">
 <span><span class="dca-dot" style="background:${cHex};"></span><strong>${code}</strong></span>
 <div class="dca-weight-input-wrap">
 <input type="number" class="dca-weight-input" value="${w}" min="0" max="100" step="5" oninput="updateSingleWeight('${code}', this.value)">
 <span style="font-weight:700; color:var(--slate);">%</span>
 </div>
 </div>
 `;
 }).join('');

 let presetBtns = '';
 if (dcaSelectedCodes.length === 2) {
 presetBtns = `
 <button type="button" class="quick-pill" onclick="setPortfolioPresetWeights([80, 20])">80 / 20</button>
 <button type="button" class="quick-pill" onclick="setPortfolioPresetWeights([70, 30])">70 / 30</button>
 <button type="button" class="quick-pill" onclick="setPortfolioPresetWeights([60, 40])">60 / 40</button>
 <button type="button" class="quick-pill" onclick="setPortfolioPresetWeights([50, 50])">50 / 50</button>
 `;
 } else if (dcaSelectedCodes.length === 3) {
 presetBtns = `
 <button type="button" class="quick-pill" onclick="setPortfolioPresetWeights([60, 25, 15])">60/25/15</button>
 <button type="button" class="quick-pill" onclick="setPortfolioPresetWeights([50, 30, 20])">50/30/20</button>
 <button type="button" class="quick-pill" onclick="setPortfolioPresetWeights([34, 33, 33])">Chia đều</button>
 `;
 }

 box.innerHTML = `
 <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; font-size:0.83rem;">
 <strong style="color:#92400e;">⚖️ Phân bổ tỷ trọng danh mục:</strong>
 <span id="dca-weight-sum-badge"></span>
 </div>
 ${rows}
 <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-top:8px; padding-top:8px; border-top:1px dashed #fcd34d;">
 <div class="quick-pills" style="margin-top:0;">${presetBtns}</div>
 <select id="dca-rebalance-select" onchange="dcaRebalanceFreq = this.value; runDcaSimulation();" style="padding:5px 8px; border-radius:6px; border:1px solid #cbd5e1; font-family:inherit; font-size:0.8rem; font-weight:600; background:#fff;">
 <option value="12m" ${dcaRebalanceFreq === '12m' ? 'selected' : ''}>Tái cân bằng: Mỗi 12 tháng</option>
 <option value="6m" ${dcaRebalanceFreq === '6m' ? 'selected' : ''}>Tái cân bằng: Mỗi 6 tháng</option>
 <option value="none" ${dcaRebalanceFreq === 'none' ? 'selected' : ''}>Không tái cân bằng (Thả nổi)</option>
 </select>
 </div>
 `;
 updateWeightSumBadge();
 }

 function renderStrategyExtra() {
 const strategy = document.getElementById('dca-strategy').value;
 const box = document.getElementById('dca-strategy-extra');
 if (!box) return;

 if (strategy === 'standard') {
 box.style.display = 'none';
 box.innerHTML = '';
 return;
 }

 box.style.display = 'block';
 if (strategy === 'smart_dip') {
 box.innerHTML = `
 <div class="dca-form-row" style="gap:10px; margin-bottom:10px;">
 <div class="form-group" style="margin-bottom:0;">
 <label style="font-size:0.8rem;">Kích hoạt bắt đáy khi giảm từ đỉnh:</label>
 <select id="dca-dip-threshold" onchange="runDcaSimulation()" style="padding:7px 10px; font-size:0.88rem;">
 <option value="10">-10% từ đỉnh</option>
 <option value="15" selected>-15% từ đỉnh</option>
 <option value="20">-20% từ đỉnh</option>
 </select>
 </div>
 <div class="form-group" style="margin-bottom:0;">
 <label style="font-size:0.8rem;">Bơm thêm vốn dự phòng mỗi lần:</label>
 <select id="dca-dip-mult" onchange="runDcaSimulation()" style="padding:7px 10px; font-size:0.88rem;">
 <option value="0.5">+50% mức góp kỳ</option>
 <option value="1" selected>+100% mức góp kỳ (Gấp đôi)</option>
 <option value="2">+200% mức góp kỳ (Gấp ba)</option>
 </select>
 </div>
 </div>
 <div class="form-group" style="margin-bottom:0;">
 <label style="font-size:0.8rem;">Trần ngân sách dự phòng bắt đáy tối đa:</label>
 <select id="dca-dip-max" onchange="runDcaSimulation()" style="padding:7px 10px; font-size:0.88rem;">
 <option value="3">Tối đa 3 lần bơm thêm vốn</option>
 <option value="5" selected>Tối đa 5 lần bơm thêm vốn (Khuyên dùng)</option>
 <option value="8">Tối đa 8 lần bơm thêm vốn</option>
 <option value="12">Tối đa 12 lần bơm thêm vốn</option>
 <option value="0">Không giới hạn (Bắt đáy mọi nhịp giảm)</option>
 </select>
 </div>
 `;
 } else if (strategy === 'step_up') {
 box.innerHTML = `
 <div class="form-group" style="margin-bottom:0;">
 <label style="font-size:0.8rem;">Tự động tăng mức góp thêm sau mỗi 12 tháng:</label>
 <select id="dca-stepup-pct" onchange="runDcaSimulation()" style="padding:7px 10px; font-size:0.88rem;">
 <option value="5">+5% / năm (Theo lạm phát)</option>
 <option value="10" selected>+10% / năm (Theo đà tăng thu nhập)</option>
 <option value="15">+15% / năm (Tích sản tăng tốc)</option>
 </select>
 </div>
 `;
 }
 }

 function applyStressTest(type) {
 const allKeys = Object.keys(histData.assets);
 let maxDate = '2020-01-01';
 allKeys.forEach(k => {
 const s = histData.assets[k].series;
 if (s && s.length > 0 && s[s.length - 1][0] > maxDate) maxDate = s[s.length - 1][0];
 });
 document.getElementById('dca-end').value = maxDate;

 if (type === 'peak2022') {
 setDcaMode('compare');
 const picks = ['VESAF', 'DCDS', 'VNINDEX'].filter(c => histData.assets[c]);
 dcaSelectedCodes = picks.length ? picks : allKeys.slice(0, 2);
 document.getElementById('dca-start').value = '2022-04-01';
 document.getElementById('dca-strategy').value = 'standard';
 } else if (type === 'covid2020') {
 setDcaMode('compare');
 const picks = ['VESAF', 'DCDS', 'VNINDEX'].filter(c => histData.assets[c]);
 dcaSelectedCodes = picks.length ? picks : allKeys.slice(0, 2);
 document.getElementById('dca-start').value = '2020-03-24';
 document.getElementById('dca-strategy').value = 'standard';
 } else if (type === 'sleep7030') {
 const stockFund = ['VESAF', 'DCDS', 'VMEEF'].find(c => histData.assets[c]) || allKeys[0];
 const defensiveFund = allKeys.find(c => {
 const a = histData.assets[c];
 const st = (a.subType || '').toLowerCase();
 return c !== stockFund && (st.includes('trái phiếu') || st.includes('cân bằng'));
 }) || (histData.assets['XAU_VND'] ? 'XAU_VND' : (allKeys[1] || stockFund));

 dcaSelectedCodes = stockFund === defensiveFund ? [stockFund] : [stockFund, defensiveFund];
 dcaWeights = dcaSelectedCodes.length === 2
 ? { [dcaSelectedCodes[0]]: 70, [dcaSelectedCodes[1]]: 30 }
 : { [dcaSelectedCodes[0]]: 100 };
 dcaRebalanceFreq = '12m';
 document.getElementById('dca-strategy').value = 'standard';
 setDcaTimeRange('3y', false);
 setDcaMode('portfolio');
 } else if (type === 'smartdip') {
 setDcaMode('compare');
 const picks = ['VESAF', 'DCDS'].filter(c => histData.assets[c]);
 dcaSelectedCodes = picks.length ? picks : allKeys.slice(0, 2);
 document.getElementById('dca-start').value = '2022-01-04';
 document.getElementById('dca-strategy').value = 'smart_dip';
 }

 syncDefaultWeightsIfNeeded();
 renderStrategyExtra();
 renderDcaSelectedChips();
 renderPortfolioWeightBox();
 renderDcaAssetPool();
 runDcaSimulation();
 }

 function syncDefaultWeightsIfNeeded() {
 const sum = dcaSelectedCodes.reduce((acc, c) => acc + (Number(dcaWeights[c]) || 0), 0);
 if (Math.abs(sum - 100) > 0.1) syncDefaultWeights();
 }

 function toggleDcaDayField() {
 const freq = document.getElementById('dca-freq').value;
 const dayGroup = document.getElementById('dca-day-group');
 if (dayGroup) {
 dayGroup.style.opacity = freq === 'weekly' ? '0.45' : '1';
 document.getElementById('dca-day').disabled = freq === 'weekly';
 }
 }

 function setDcaGroup(group, btn) {
 dcaCurrentGroup = group;
 document.querySelectorAll('.dca-grp-btn').forEach(b => b.classList.remove('active'));
 if (btn) btn.classList.add('active');
 renderDcaAssetPool();
 }

 function renderDcaSelectedChips() {
 const bar = document.getElementById('dca-selected-bar');
 const countEl = document.getElementById('dca-picked-count');
 if (countEl) countEl.innerText = `Đã chọn ${dcaSelectedCodes.length}/3`;
 if (!bar) return;

 if (dcaSelectedCodes.length === 0) {
 bar.innerHTML = `<span style="font-size:0.84rem; color:var(--muted);">Hãy bấm chọn 1 đến 3 quỹ/kênh bên dưới để chạy giả lập...</span>`;
 return;
 }

 bar.innerHTML = dcaSelectedCodes.map((code, idx) => {
 const cls = DCA_COLORS[idx] ? DCA_COLORS[idx].chipCls : 'c0';
 return `
 <span class="dca-chip ${cls}">
 ${code}
 <button type="button" title="Bỏ chọn ${code}" onclick="toggleDcaAsset('${code}')">×</button>
 </span>
 `;
 }).join('');
 }

 function renderDcaAssetPool() {
 const pool = document.getElementById('dca-pool-grid');
 if (!pool) return;
 const kw = (document.getElementById('dca-search').value || '').trim().toLowerCase();
 const maxReached = dcaSelectedCodes.length >= 3;

 const list = Object.values(histData.assets).filter(item => {
 const matchGrp = dcaCurrentGroup === 'ALL' || item.group === dcaCurrentGroup;
 const matchKw = !kw ||
 item.code.toLowerCase().includes(kw) ||
 (item.name && item.name.toLowerCase().includes(kw)) ||
 (item.group && item.group.toLowerCase().includes(kw));
 return matchGrp && matchKw;
 });

 list.sort((a, b) => {
 const ia = dcaSelectedCodes.indexOf(a.code);
 const ib = dcaSelectedCodes.indexOf(b.code);
 if (ia !== -1 && ib !== -1) return ia - ib;
 if (ia !== -1) return -1;
 if (ib !== -1) return 1;
 return a.code.localeCompare(b.code);
 });

 pool.innerHTML = list.map(item => {
 const selIdx = dcaSelectedCodes.indexOf(item.code);
 const isPicked = selIdx !== -1;
 const pickClass = isPicked ? DCA_COLORS[selIdx].pickCls : '';
 const disabledAttr = (!isPicked && maxReached) ? 'disabled' : '';
 const firstDate = item.series && item.series.length ? formatVnDate(item.series[0][0]) : '';
 return `
 <button type="button" class="dca-asset-btn ${pickClass}" ${disabledAttr} onclick="toggleDcaAsset('${item.code}')">
 <div class="dca-asset-top">
 <span>${item.code}</span>
 <span style="font-size:0.72rem; font-weight:600; color:var(--muted);">${item.group}</span>
 </div>
 <div class="dca-asset-sub">${item.name || item.subType} • Từ ${firstDate}</div>
 </button>
 `;
 }).join('');
 }

 function toggleDcaAsset(code) {
 const idx = dcaSelectedCodes.indexOf(code);
 if (idx !== -1) {
 dcaSelectedCodes.splice(idx, 1);
 delete dcaWeights[code];
 } else {
 if (dcaSelectedCodes.length >= 3) return;
 dcaSelectedCodes.push(code);
 }
 syncDefaultWeights();
 renderDcaSelectedChips();
 renderPortfolioWeightBox();
 renderDcaAssetPool();
 runDcaSimulation();
 }

 function setDcaTimeRange(mode, shouldRun = true) {
 const endVal = document.getElementById('dca-end').value;
 const endDt = endVal ? parseIsoDate(endVal) : new Date();
 let startDt = new Date(endDt.getTime());

 if (mode === '1y') {
 startDt.setFullYear(startDt.getFullYear() - 1);
 } else if (mode === '3y') {
 startDt.setFullYear(startDt.getFullYear() - 3);
 } else if (mode === '5y') {
 startDt.setFullYear(startDt.getFullYear() - 5);
 } else if (mode === 'covid') {
 startDt = new Date(2020, 3, 1);
 } else if (mode === 'peak2022') {
 startDt = new Date(2022, 0, 4);
 } else if (mode === 'max') {
 let earliest = '2099-12-31';
 const targets = dcaSelectedCodes.length > 0 ? dcaSelectedCodes : Object.keys(histData.assets);
 targets.forEach(c => {
 const s = histData.assets[c] && histData.assets[c].series;
 if (s && s.length > 0 && s[0][0] < earliest) earliest = s[0][0];
 });
 startDt = earliest !== '2099-12-31' ? parseIsoDate(earliest) : new Date(2018, 0, 1);
 }

 document.getElementById('dca-start').value = formatIsoDate(startDt);
 if (shouldRun) runDcaSimulation();
 }

 function findNextTradingPoint(series, targetDateStr, maxDateStr) {
 let lo = 0, hi = series.length - 1, ans = -1;
 while (lo <= hi) {
 const mid = (lo + hi) >> 1;
 if (series[mid][0] >= targetDateStr) {
 ans = mid;
 hi = mid - 1;
 } else {
 lo = mid + 1;
 }
 }
 if (ans !== -1 && series[ans][0] <= maxDateStr) {
 return series[ans];
 }
 return null;
 }

 function findPrevTradingPoint(series, targetDateStr) {
 let lo = 0, hi = series.length - 1, ans = -1;
 while (lo <= hi) {
 const mid = (lo + hi) >> 1;
 if (series[mid][0] <= targetDateStr) {
 ans = mid;
 lo = mid + 1;
 } else {
 hi = mid - 1;
 }
 }
 return ans !== -1 ? series[ans] : null;
 }

 function calculateXIRR(cashflows) {
 if (!cashflows || cashflows.length < 2) return null;
 const t0 = cashflows[0].date.getTime();
 const tEnd = cashflows[cashflows.length - 1].date.getTime();
 const totalDays = (tEnd - t0) / 86400000;
 if (totalDays < 30) return null;

 function npv(rate) {
 if (rate <= -0.9999) return Infinity;
 let sum = 0;
 for (let i = 0; i < cashflows.length; i++) {
 const yrs = (cashflows[i].date.getTime() - t0) / (365.25 * 86400000);
 sum += cashflows[i].amount / Math.pow(1 + rate, yrs);
 }
 return sum;
 }

 let low = -0.95;
 let high = 10.0;
 let fLow = npv(low);
 let fHigh = npv(high);
 if (isNaN(fLow) || isNaN(fHigh) || fLow * fHigh > 0) return null;

 for (let iter = 0; iter < 65; iter++) {
 const mid = (low + high) / 2;
 const fMid = npv(mid);
 if (Math.abs(fMid) < 1e-4) return mid * 100;
 if (fLow * fMid <= 0) {
 high = mid;
 fHigh = fMid;
 } else {
 low = mid;
 fLow = fMid;
 }
 }
 return ((low + high) / 2) * 100;
 }

 function generateScheduleDates(startStr, endStr, freq, dayOfMonth) {
 const dates = [];
 const startDt = parseIsoDate(startStr);
 const endDt = parseIsoDate(endStr);
 if (startDt > endDt) return dates;

 if (freq === 'weekly') {
 let cur = new Date(startDt.getTime());
 while (cur <= endDt) {
 dates.push(formatIsoDate(cur));
 cur.setDate(cur.getDate() + 7);
 }
 return dates;
 }

 const stepMonths = freq === 'quarterly' ? 3 : 1;
 let y = startDt.getFullYear();
 let m = startDt.getMonth();

 while (true) {
 const maxDayInMonth = new Date(y, m + 1, 0).getDate();
 const d = Math.min(dayOfMonth, maxDayInMonth);
 const candidate = new Date(y, m, d);
 if (candidate > endDt) break;
 if (candidate >= startDt) {
 dates.push(formatIsoDate(candidate));
 }
 m += stepMonths;
 if (m >= 12) {
 y += Math.floor(m / 12);
 m = m % 12;
 }
 }
 return dates;
 }

 // Tính biểu phí bán & thuế TNCN 0,1% theo tuổi nắm giữ của từng lô
 function estimateRedemptionFeeRate(asset, daysHeld) {
 const grp = asset.group || '';
 const sub = (asset.subType || '').toLowerCase();
 if (grp === 'Quỹ mở') {
 if (sub.includes('trái phiếu')) {
 if (daysHeld < 90) return 0.005;
 if (daysHeld < 180) return 0.002;
 return 0.0;
 }
 // Quỹ cổ phiếu / cân bằng + 0.1% thuế TNCN
 if (daysHeld < 180) return 0.015 + 0.001;
 if (daysHeld < 365) return 0.010 + 0.001;
 if (daysHeld < 730) return 0.005 + 0.001;
 return 0.001;
 }
 if (grp === 'ETF & Chỉ số' || grp === 'Bluechip VN') {
 if (asset.code === 'VNINDEX') return 0.0;
 return 0.0015 + 0.001;
 }
 return 0.0;
 }

 function getStrategyOptions() {
 const strategy = document.getElementById('dca-strategy').value;
 const dipThreshold = strategy === 'smart_dip'
 ? (parseFloat(document.getElementById('dca-dip-threshold')?.value) || 15)
 : 15;
 const dipMult = strategy === 'smart_dip'
 ? (parseFloat(document.getElementById('dca-dip-mult')?.value) || 1)
 : 1;
 const rawDipMax = document.getElementById('dca-dip-max')?.value;
 const dipMaxTriggers = strategy === 'smart_dip'
 ? (rawDipMax !== undefined ? parseInt(rawDipMax, 10) : 5)
 : 0;
 const stepUpPct = strategy === 'step_up'
 ? (parseFloat(document.getElementById('dca-stepup-pct')?.value) || 10)
 : 10;
 return { strategy, dipThreshold, dipMult, dipMaxTriggers, stepUpPct };
 }

 function computeAssetDca(asset, simStartStr, simEndStr, initialAmt, periodicAmt, freq, dayOfMonth, stratOpts) {
 const series = asset.series || [];
 if (series.length === 0) return null;

 const effectiveStart = simStartStr > series[0][0] ? simStartStr : series[0][0];
 const lastAvailPoint = findPrevTradingPoint(series, simEndStr);
 if (!lastAvailPoint || effectiveStart > lastAvailPoint[0]) return null;

 const effectiveEnd = lastAvailPoint[0];
 const finalPrice = lastAvailPoint[1];
 const endDt = parseIsoDate(effectiveEnd);

 // Xây dựng lịch mua cơ bản
 const rawEvents = [];
 const firstPt = findNextTradingPoint(series, effectiveStart, effectiveEnd);
 if (!firstPt) return null;
 const baseStartDt = parseIsoDate(firstPt[0]);

 if (initialAmt > 0) {
 rawEvents.push({
 scheduledDate: effectiveStart,
 execDate: firstPt[0],
 price: firstPt[1],
 amount: initialAmt,
 note: 'Vốn ban đầu'
 });
 }

 if (periodicAmt > 0) {
 const schedule = generateScheduleDates(effectiveStart, effectiveEnd, freq, dayOfMonth);
 schedule.forEach(schedDate => {
 const pt = findNextTradingPoint(series, schedDate, effectiveEnd);
 if (pt) {
 let amt = periodicAmt;
 if (stratOpts.strategy === 'step_up') {
 const yrsElapsed = Math.floor((parseIsoDate(pt[0]).getTime() - baseStartDt.getTime()) / (365.25 * 86400000));
 if (yrsElapsed > 0) {
 amt = Math.round(periodicAmt * Math.pow(1 + stratOpts.stepUpPct / 100, yrsElapsed));
 }
 }
 rawEvents.push({
 scheduledDate: schedDate,
 execDate: pt[0],
 price: pt[1],
 amount: amt,
 note: stratOpts.strategy === 'step_up' ? 'Định kỳ (Step-up)' : 'Định kỳ'
 });
 }
 });
 }

 // Nếu bật Smart DCA: quét chuỗi giá từ firstPt[0] đến effectiveEnd để kích hoạt bơm thêm vốn khi giảm sâu
 const hasInitial = initialAmt > 0;
 const periodicCount = rawEvents.filter(e => e.note !== 'Vốn ban đầu').length;
 let dipTriggerCount = 0;
 const maxDipAllowed = stratOpts.dipMaxTriggers || 0;
 if (stratOpts.strategy === 'smart_dip' && periodicAmt > 0) {
 let athPrice = 0;
 let lastDipBuyTime = -Infinity;
 const dipBonusAmt = Math.round(periodicAmt * stratOpts.dipMult);

 for (let i = 0; i < series.length; i++) {
 const [dStr, closePrice] = series[i];
 if (dStr < firstPt[0]) continue;
 if (dStr > effectiveEnd) break;

 if (closePrice > athPrice) {
 athPrice = closePrice;
 } else if (athPrice > 0) {
 const ddPct = ((athPrice - closePrice) / athPrice) * 100;
 const curTime = parseIsoDate(dStr).getTime();
 const withinBudget = maxDipAllowed === 0 || dipTriggerCount < maxDipAllowed;
 // Cooldown tối thiểu 21 ngày & kiểm tra trần ngân sách dự phòng
 if (withinBudget && ddPct >= stratOpts.dipThreshold && (curTime - lastDipBuyTime) >= 21 * 86400000) {
 rawEvents.push({
 scheduledDate: dStr,
 execDate: dStr,
 price: closePrice,
 amount: dipBonusAmt,
 note: `Bắt đáy (-${ddPct.toFixed(1)}%)`
 });
 lastDipBuyTime = curTime;
 dipTriggerCount++;
 }
 }
 }
 }

 rawEvents.sort((a, b) => a.execDate.localeCompare(b.execDate));
 if (rawEvents.length === 0) return null;

 const transactions = [];
 const cashflows = [];
 const lots = [];
 let totalUnits = 0;
 let totalInvested = 0;

 rawEvents.forEach(ev => {
 const units = ev.amount / ev.price;
 totalUnits += units;
 totalInvested += ev.amount;
 lots.push({ execDate: ev.execDate, units, amount: ev.amount });
 transactions.push({
 scheduledDate: ev.scheduledDate,
 execDate: ev.execDate,
 price: ev.price,
 amount: ev.amount,
 unitsBought: units,
 totalUnits,
 totalInvested,
 marketValue: totalUnits * ev.price,
 note: ev.note
 });
 cashflows.push({ date: parseIsoDate(ev.execDate), amount: -ev.amount });
 });

 // Tính giá trị thực nhận nếu tất toán hôm nay (sau phí bán & thuế TNCN)
 let totalExitFeeAndTax = 0;
 lots.forEach(lot => {
 const lotVal = lot.units * finalPrice;
 const daysHeld = Math.max(0, (endDt.getTime() - parseIsoDate(lot.execDate).getTime()) / 86400000);
 const feeRate = estimateRedemptionFeeRate(asset, daysHeld);
 totalExitFeeAndTax += lotVal * feeRate;
 });

 // Quét toàn bộ chuỗi phiên để tính Max Drawdown, Underwater Period, Win-rate & chuỗi biểu đồ
 const firstExecDate = transactions[0].execDate;
 let txPtr = 0;
 let runningUnits = 0;
 let runningInvested = 0;
 let peakVal = 0;
 let maxDrawdown = 0;
 let maxDrawdownDate = firstExecDate;
 let maxProfit = -Infinity;
 let maxProfitPct = 0;
 let maxProfitDate = firstExecDate;

 let underwaterStartTime = null;
 let maxUnderwaterDays = 0;
 let greenSessions = 0;
 let totalSessions = 0;

 const valMap = new Map();
 const ddMap = new Map();
 const invMap = new Map();

 for (let i = 0; i < series.length; i++) {
 const [dStr, closePrice] = series[i];
 if (dStr < firstExecDate) continue;
 if (dStr > effectiveEnd) break;

 while (txPtr < transactions.length && transactions[txPtr].execDate <= dStr) {
 runningUnits = transactions[txPtr].totalUnits;
 runningInvested = transactions[txPtr].totalInvested;
 txPtr++;
 }

 const curVal = runningUnits * closePrice;
 const curProfit = curVal - runningInvested;
 if (curProfit > maxProfit) {
 maxProfit = curProfit;
 maxProfitPct = runningInvested > 0 ? (curProfit / runningInvested) * 100 : 0;
 maxProfitDate = dStr;
 }
 totalSessions++;
 if (curVal >= runningInvested - 1) {
 greenSessions++;
 if (underwaterStartTime !== null) {
 const dur = (parseIsoDate(dStr).getTime() - underwaterStartTime) / 86400000;
 if (dur > maxUnderwaterDays) maxUnderwaterDays = dur;
 underwaterStartTime = null;
 }
 } else {
 if (underwaterStartTime === null) {
 underwaterStartTime = parseIsoDate(dStr).getTime();
 } else {
 const dur = (parseIsoDate(dStr).getTime() - underwaterStartTime) / 86400000;
 if (dur > maxUnderwaterDays) maxUnderwaterDays = dur;
 }
 }

 if (curVal > peakVal) peakVal = curVal;
 let dd = 0;
 if (peakVal > 0) {
 dd = ((curVal - peakVal) / peakVal) * 100;
 if (dd < maxDrawdown) {
 maxDrawdown = dd;
 maxDrawdownDate = dStr;
 }
 }

 valMap.set(dStr, Math.round(curVal));
 ddMap.set(dStr, Number(dd.toFixed(2)));
 invMap.set(dStr, Math.round(runningInvested));
 }

 const finalValue = totalUnits * finalPrice;
 const netRedemptionValue = Math.max(0, finalValue - totalExitFeeAndTax);
 const netProfit = finalValue - totalInvested;
 const roiPct = (netProfit / totalInvested) * 100;
 const winRatePct = totalSessions > 0 ? (greenSessions / totalSessions) * 100 : 100;

 cashflows.push({ date: endDt, amount: finalValue });
 const xirrPct = calculateXIRR(cashflows);

 return {
 asset,
 isPortfolio: false,
 firstExecDate,
 effectiveEnd,
 hasInitial,
 periodicCount,
 periodsCount: transactions.length,
 dipTriggerCount,
 dipMaxTriggers: maxDipAllowed,
 totalInvested,
 finalValue,
 netRedemptionValue,
 totalExitFeeAndTax,
 netProfit,
 roiPct,
 xirrPct,
 maxProfit: maxProfit === -Infinity ? netProfit : maxProfit,
 maxProfitPct: maxProfit === -Infinity ? roiPct : maxProfitPct,
 maxProfitDate,
 maxDrawdown,
 maxDrawdownDate,
 maxUnderwaterDays,
 winRatePct,
 totalUnits,
 finalPrice,
 transactions,
 valMap,
 ddMap,
 invMap
 };
 }

 // Chạy mô phỏng Danh mục Phối trộn Tỷ trọng + Tái cân bằng định kỳ
 function computePortfolioDca(selectedAssets, weightsMap, rebalanceFreq, simStartStr, simEndStr, initialAmt, periodicAmt, freq, dayOfMonth, stratOpts) {
 if (!selectedAssets || selectedAssets.length === 0) return null;

 // Chuẩn hóa tỷ trọng về tổng 1.0
 const rawSum = selectedAssets.reduce((acc, a) => acc + (Number(weightsMap[a.code]) || 0), 0);
 if (rawSum <= 0) return null;
 const normWeights = {};
 selectedAssets.forEach(a => {
 normWeights[a.code] = (Number(weightsMap[a.code]) || 0) / rawSum;
 });

 // Lấy mốc bắt đầu chung mà tất cả thành phần đều có dữ liệu
 let effectiveStart = simStartStr;
 let effectiveEnd = simEndStr;
 selectedAssets.forEach(a => {
 if (a.series[0][0] > effectiveStart) effectiveStart = a.series[0][0];
 const lastPt = findPrevTradingPoint(a.series, simEndStr);
 if (!lastPt) effectiveEnd = '1900-01-01';
 else if (lastPt[0] < effectiveEnd) effectiveEnd = lastPt[0];
 });
 if (effectiveStart > effectiveEnd) return null;

 // Gom toàn bộ ngày giao dịch chung của các thành phần
 const dateSet = new Set();
 selectedAssets.forEach(a => {
 a.series.forEach(pt => {
 if (pt[0] >= effectiveStart && pt[0] <= effectiveEnd) dateSet.add(pt[0]);
 });
 });
 const calDates = Array.from(dateSet).sort();
 if (calDates.length === 0) return null;

 // Hàm lấy giá gần nhất của từng tài sản tại ngày dStr
 const getPricesAt = (dStr) => {
 const prices = {};
 for (const a of selectedAssets) {
 const pt = findPrevTradingPoint(a.series, dStr);
 if (!pt) return null;
 prices[a.code] = pt[1];
 }
 return prices;
 };

 // Tìm ngày đầu tiên cả nhóm cùng có giá
 let startCalIdx = 0;
 while (startCalIdx < calDates.length && !getPricesAt(calDates[startCalIdx])) {
 startCalIdx++;
 }
 if (startCalIdx >= calDates.length) return null;

 const firstExecDate = calDates[startCalIdx];
 const baseStartDt = parseIsoDate(firstExecDate);
 const endDt = parseIsoDate(effectiveEnd);

 // Lên lịch các kỳ giải ngân cơ bản
 const schedQueue = [];
 if (initialAmt > 0) {
 schedQueue.push({ schedDate: effectiveStart, amount: initialAmt, note: 'Vốn ban đầu' });
 }
 if (periodicAmt > 0) {
 const schedule = generateScheduleDates(effectiveStart, effectiveEnd, freq, dayOfMonth);
 schedule.forEach(sd => {
 let amt = periodicAmt;
 if (stratOpts.strategy === 'step_up') {
 const yrsElapsed = Math.floor((parseIsoDate(sd).getTime() - baseStartDt.getTime()) / (365.25 * 86400000));
 if (yrsElapsed > 0) amt = Math.round(periodicAmt * Math.pow(1 + stratOpts.stepUpPct / 100, yrsElapsed));
 }
 schedQueue.push({
 schedDate: sd,
 amount: amt,
 note: stratOpts.strategy === 'step_up' ? 'Định kỳ (Step-up)' : 'Định kỳ'
 });
 });
 }
 schedQueue.sort((a, b) => a.schedDate.localeCompare(b.schedDate));

 const unitsHeld = {};
 selectedAssets.forEach(a => { unitsHeld[a.code] = 0; });

 const transactions = [];
 const cashflows = [];
 const hasInitial = initialAmt > 0;
 const periodicCount = schedQueue.filter(e => e.note !== 'Vốn ban đầu').length;
 const maxDipAllowed = stratOpts.dipMaxTriggers || 0;
 let schedPtr = 0;
 let totalInvested = 0;
 let dipTriggerCount = 0;
 let rebalanceCount = 0;

 let peakNavIndex = 0;
 let lastDipBuyTime = -Infinity;
 let lastRebalanceDate = parseIsoDate(firstExecDate);
 const rebalanceMonths = rebalanceFreq === '6m' ? 6 : (rebalanceFreq === '12m' ? 12 : 0);

 let peakVal = 0;
 let maxDrawdown = 0;
 let maxDrawdownDate = firstExecDate;
 let maxProfit = -Infinity;
 let maxProfitPct = 0;
 let maxProfitDate = firstExecDate;
 let underwaterStartTime = null;
 let maxUnderwaterDays = 0;
 let greenSessions = 0;
 let totalSessions = 0;

 const valMap = new Map();
 const ddMap = new Map();
 const invMap = new Map();

 const startPrices = getPricesAt(firstExecDate);

 for (let i = startCalIdx; i < calDates.length; i++) {
 const dStr = calDates[i];
 const prices = getPricesAt(dStr);
 if (!prices) continue;
 const curDt = parseIsoDate(dStr);

 // Chỉ số tổng hợp chuẩn hóa (bắt đầu = 100) để đo ngưỡng Smart DCA
 let syntheticIdx = 0;
 selectedAssets.forEach(a => {
 syntheticIdx += normWeights[a.code] * (prices[a.code] / startPrices[a.code]) * 100;
 });
 if (syntheticIdx > peakNavIndex) peakNavIndex = syntheticIdx;

 // 1. Thực hiện các kỳ nạp tiền đến hạn
 while (schedPtr < schedQueue.length && schedQueue[schedPtr].schedDate <= dStr) {
 const ev = schedQueue[schedPtr];
 schedPtr++;
 selectedAssets.forEach(a => {
 const allocAmt = ev.amount * normWeights[a.code];
 unitsHeld[a.code] += allocAmt / prices[a.code];
 });
 totalInvested += ev.amount;

 let curValAfter = 0;
 selectedAssets.forEach(a => { curValAfter += unitsHeld[a.code] * prices[a.code]; });

 transactions.push({
 scheduledDate: ev.schedDate,
 execDate: dStr,
 price: syntheticIdx,
 amount: ev.amount,
 unitsBought: ev.amount / syntheticIdx,
 totalUnits: curValAfter / syntheticIdx,
 totalInvested,
 marketValue: curValAfter,
 note: ev.note
 });
 cashflows.push({ date: curDt, amount: -ev.amount });
 }

 // 2. Kiểm tra kích hoạt Smart DCA bắt đáy
 if (stratOpts.strategy === 'smart_dip' && periodicAmt > 0 && peakNavIndex > 0) {
 const ddFromPeak = ((peakNavIndex - syntheticIdx) / peakNavIndex) * 100;
 const withinBudget = maxDipAllowed === 0 || dipTriggerCount < maxDipAllowed;
 if (withinBudget && ddFromPeak >= stratOpts.dipThreshold && (curDt.getTime() - lastDipBuyTime) >= 21 * 86400000) {
 const dipBonusAmt = Math.round(periodicAmt * stratOpts.dipMult);
 selectedAssets.forEach(a => {
 const allocAmt = dipBonusAmt * normWeights[a.code];
 unitsHeld[a.code] += allocAmt / prices[a.code];
 });
 totalInvested += dipBonusAmt;
 lastDipBuyTime = curDt.getTime();
 dipTriggerCount++;

 let curValAfter = 0;
 selectedAssets.forEach(a => { curValAfter += unitsHeld[a.code] * prices[a.code]; });

 transactions.push({
 scheduledDate: dStr,
 execDate: dStr,
 price: syntheticIdx,
 amount: dipBonusAmt,
 unitsBought: dipBonusAmt / syntheticIdx,
 totalUnits: curValAfter / syntheticIdx,
 totalInvested,
 marketValue: curValAfter,
 note: `Bắt đáy (-${ddFromPeak.toFixed(1)}%)`
 });
 cashflows.push({ date: curDt, amount: -dipBonusAmt });
 }
 }

 // 3. Kiểm tra Tái cân bằng định kỳ (Rebalance)
 if (rebalanceMonths > 0 && totalInvested > 0) {
 const monthsSinceRebal = (curDt.getFullYear() - lastRebalanceDate.getFullYear()) * 12 + (curDt.getMonth() - lastRebalanceDate.getMonth());
 if (monthsSinceRebal >= rebalanceMonths && curDt.getDate() >= lastRebalanceDate.getDate()) {
 let totalPortVal = 0;
 selectedAssets.forEach(a => { totalPortVal += unitsHeld[a.code] * prices[a.code]; });
 if (totalPortVal > 0) {
 selectedAssets.forEach(a => {
 unitsHeld[a.code] = (totalPortVal * normWeights[a.code]) / prices[a.code];
 });
 lastRebalanceDate = curDt;
 rebalanceCount++;
 }
 }
 }

 if (totalInvested <= 0) continue;

 let curVal = 0;
 selectedAssets.forEach(a => { curVal += unitsHeld[a.code] * prices[a.code]; });

 const curProfit = curVal - totalInvested;
 if (curProfit > maxProfit) {
 maxProfit = curProfit;
 maxProfitPct = totalInvested > 0 ? (curProfit / totalInvested) * 100 : 0;
 maxProfitDate = dStr;
 }

 totalSessions++;
 if (curVal >= totalInvested - 1) {
 greenSessions++;
 if (underwaterStartTime !== null) {
 const dur = (curDt.getTime() - underwaterStartTime) / 86400000;
 if (dur > maxUnderwaterDays) maxUnderwaterDays = dur;
 underwaterStartTime = null;
 }
 } else {
 if (underwaterStartTime === null) underwaterStartTime = curDt.getTime();
 else {
 const dur = (curDt.getTime() - underwaterStartTime) / 86400000;
 if (dur > maxUnderwaterDays) maxUnderwaterDays = dur;
 }
 }

 if (curVal > peakVal) peakVal = curVal;
 let dd = 0;
 if (peakVal > 0) {
 dd = ((curVal - peakVal) / peakVal) * 100;
 if (dd < maxDrawdown) {
 maxDrawdown = dd;
 maxDrawdownDate = dStr;
 }
 }

 valMap.set(dStr, Math.round(curVal));
 ddMap.set(dStr, Number(dd.toFixed(2)));
 invMap.set(dStr, Math.round(totalInvested));
 }

 if (transactions.length === 0 || totalInvested <= 0) return null;

 const endPrices = getPricesAt(effectiveEnd);
 let finalValue = 0;
 const breakdown = [];
 selectedAssets.forEach(a => {
 const val = unitsHeld[a.code] * endPrices[a.code];
 finalValue += val;
 breakdown.push({
 code: a.code,
 targetPct: Math.round(normWeights[a.code] * 100),
 value: val
 });
 });

 // Ước tính phí bán & thuế TNCN theo bình quân tuổi nắm giữ và tỷ trọng từng thành phần
 const avgDaysHeld = Math.max(0, (endDt.getTime() - baseStartDt.getTime()) / (2 * 86400000));
 let totalExitFeeAndTax = 0;
 breakdown.forEach(b => {
 const aObj = histData.assets[b.code];
 totalExitFeeAndTax += b.value * estimateRedemptionFeeRate(aObj, avgDaysHeld);
 });

 const netRedemptionValue = Math.max(0, finalValue - totalExitFeeAndTax);
 const netProfit = finalValue - totalInvested;
 const roiPct = (netProfit / totalInvested) * 100;
 const winRatePct = totalSessions > 0 ? (greenSessions / totalSessions) * 100 : 100;

 cashflows.push({ date: endDt, amount: finalValue });
 const xirrPct = calculateXIRR(cashflows);

 const labelCombo = selectedAssets.map(a => `${a.code} (${Math.round(normWeights[a.code] * 100)}%)`).join(' + ');

 return {
 asset: {
 code: 'DANH MỤC',
 name: `Danh mục phối trộn: ${labelCombo}`,
 group: rebalanceFreq === 'none' ? 'Thả nổi tự nhiên' : `Tái cân bằng ${rebalanceFreq === '6m' ? '6 tháng' : '12 tháng'}`
 },
 isPortfolio: true,
 breakdown,
 rebalanceCount,
 firstExecDate: transactions[0].execDate,
 effectiveEnd,
 hasInitial,
 periodicCount,
 periodsCount: transactions.length,
 dipTriggerCount,
 dipMaxTriggers: maxDipAllowed,
 totalInvested,
 finalValue,
 netRedemptionValue,
 totalExitFeeAndTax,
 netProfit,
 roiPct,
 xirrPct,
 maxProfit: maxProfit === -Infinity ? netProfit : maxProfit,
 maxProfitPct: maxProfit === -Infinity ? roiPct : maxProfitPct,
 maxProfitDate,
 maxDrawdown,
 maxDrawdownDate,
 maxUnderwaterDays,
 winRatePct,
 transactions,
 valMap,
 ddMap,
 invMap
 };
 }

 // Tính giá trị Sổ tiết kiệm 6%/năm theo đúng từng khoản nạp thực tế của result
 function computeBankBenchmarkAt(transactions, targetDateStr, annualRate = 0.06) {
 const tTarget = parseIsoDate(targetDateStr).getTime();
 let total = 0;
 for (let i = 0; i < transactions.length; i++) {
 const tx = transactions[i];
 if (tx.execDate > targetDateStr) break;
 const yrs = Math.max(0, (tTarget - parseIsoDate(tx.execDate).getTime()) / (365.25 * 86400000));
 total += tx.amount * Math.pow(1 + annualRate, yrs);
 }
 return Math.round(total);
 }

 function runDcaSimulation() {
 const summaryWrap = document.getElementById('dca-summary-wrap');
 const insightWrap = document.getElementById('dca-insight-wrap');
 const logWrap = document.getElementById('dca-log-wrap');

 if (dcaSelectedCodes.length === 0) {
 summaryWrap.innerHTML = `<div class="result-note">Vui lòng chọn ít nhất 1 đến 3 quỹ hoặc kênh đầu tư ở <strong>Bước 1</strong> để chạy mô phỏng.</div>`;
 insightWrap.innerHTML = '';
 logWrap.innerHTML = '';
 if (dcaChartInstance) { dcaChartInstance.destroy(); dcaChartInstance = null; }
 if (dcaDrawdownChartInstance) { dcaDrawdownChartInstance.destroy(); dcaDrawdownChartInstance = null; }
 return;
 }

 const initialAmt = Math.max(0, parseFloat(document.getElementById('dca-initial').value) || 0);
 const periodicAmt = Math.max(0, parseFloat(document.getElementById('dca-periodic').value) || 0);
 const freq = document.getElementById('dca-freq').value;
 const dayOfMonth = Math.min(Math.max(parseInt(document.getElementById('dca-day').value, 10) || 10, 1), 28);
 let startStr = document.getElementById('dca-start').value;
 const endStr = document.getElementById('dca-end').value;
 const syncStart = document.getElementById('dca-sync-start').checked;
 const stratOpts = getStrategyOptions();

 if (!startStr || !endStr || startStr >= endStr) {
 summaryWrap.innerHTML = `<div class="result-note">Vui lòng chọn ngày bắt đầu nhỏ hơn ngày kết thúc.</div>`;
 insightWrap.innerHTML = '';
 return;
 }

 if ((syncStart || dcaMode === 'portfolio') && dcaSelectedCodes.length > 1) {
 let commonStart = startStr;
 dcaSelectedCodes.forEach(code => {
 const a = histData.assets[code];
 if (a && a.series && a.series.length > 0 && a.series[0][0] > commonStart) {
 commonStart = a.series[0][0];
 }
 });
 startStr = commonStart;
 }

 let results = [];
 if (dcaMode === 'portfolio') {
 const selectedAssets = dcaSelectedCodes.map(c => histData.assets[c]).filter(Boolean);
 const portRes = computePortfolioDca(selectedAssets, dcaWeights, dcaRebalanceFreq, startStr, endStr, initialAmt, periodicAmt, freq, dayOfMonth, stratOpts);
 if (portRes) {
 portRes.colorInfo = DCA_COLORS[0];
 results = [portRes];
 }
 } else {
 results = dcaSelectedCodes
 .map((code, idx) => {
 const asset = histData.assets[code];
 if (!asset) return null;
 const res = computeAssetDca(asset, startStr, endStr, initialAmt, periodicAmt, freq, dayOfMonth, stratOpts);
 if (res) res.colorInfo = DCA_COLORS[idx] || DCA_COLORS[0];
 return res;
 })
 .filter(Boolean);
 }

 if (results.length === 0) {
 summaryWrap.innerHTML = `<div class="result-note">Không có đủ dữ liệu giao dịch trong khoảng thời gian đã chọn. Hãy thử mở rộng khoảng ngày hoặc bấm nút <strong>Tối đa</strong>.</div>`;
 insightWrap.innerHTML = '';
 return;
 }

 results.forEach(r => {
 r.bankFinalValue = computeBankBenchmarkAt(r.transactions, r.effectiveEnd, 0.06);
 });

 renderDcaTable(results, startStr, stratOpts);
 renderDcaInsights(results, stratOpts);
 renderDcaCharts(results);
 renderDcaLog(results);
 }

 function renderDcaTable(results, appliedStartStr, stratOpts) {
 const wrap = document.getElementById('dca-summary-wrap');

 let bestFinal = -Infinity, bestCodeFinal = null;
 let bestXirr = -Infinity, bestCodeXirr = null;
 let bestMaxProfit = -Infinity, bestCodeMaxProfit = null;
 let bestDd = -Infinity, bestCodeDd = null;

 results.forEach(r => {
 if (r.finalValue > bestFinal) { bestFinal = r.finalValue; bestCodeFinal = r.asset.code; }
 if (r.xirrPct !== null && r.xirrPct > bestXirr) { bestXirr = r.xirrPct; bestCodeXirr = r.asset.code; }
 if (r.maxProfit > bestMaxProfit) { bestMaxProfit = r.maxProfit; bestCodeMaxProfit = r.asset.code; }
 if (r.maxDrawdown > bestDd) { bestDd = r.maxDrawdown; bestCodeDd = r.asset.code; }
 });

 const stratLabelMap = {
 standard: 'DCA Đều đặn',
 smart_dip: `Smart DCA (Bắt đáy -${stratOpts.dipThreshold}%)`,
 step_up: `Step-up DCA (+${stratOpts.stepUpPct}%/năm)`
 };

 const headers = results.map(r => `
 <th>
 <span class="dca-dot" style="background:${r.colorInfo.hex};"></span>
 <strong style="font-size:1rem;">${r.asset.code}</strong>
 <span class="sub-note">${r.asset.group}</span>
 </th>
 `).join('');

 wrap.innerHTML = `
 <div style="font-size:0.86rem; color:var(--slate); margin-bottom:10px; display:flex; justify-content:space-between; flex-wrap:wrap; gap:6px;">
 <span>📅 Giai đoạn áp dụng: <strong>${formatVnDate(appliedStartStr)}</strong> → <strong>${formatVnDate(results[0].effectiveEnd)}</strong></span>
 <span>⚙️ Kỷ luật: <strong>${stratLabelMap[stratOpts.strategy]}</strong></span>
 </div>
 <div class="compare-table-wrap" style="border-color:var(--border);">
 <table class="compare-table">
 <thead>
 <tr>
 <th style="background:#f8fafc; width:235px;">Chỉ số đối chiếu & Tâm lý</th>
 ${headers}
 </tr>
 </thead>
 <tbody>
 <tr>
 <td class="metric-label">Tên quỹ / Cấu trúc danh mục</td>
 ${results.map(r => {
 const extraBreak = r.isPortfolio && r.breakdown
 ? `<div style="margin-top:4px; font-size:0.78rem; color:#0f172a;">${r.breakdown.map(b => `• ${b.code}: <strong>${fmt(b.value)}</strong>`).join(' &nbsp;|&nbsp; ')}</div>`
 : '';
 return `<td style="font-size:0.84rem; color:#475569;"><span class="m-col-head"><span class="dca-dot" style="background:${r.colorInfo.hex}; margin-right:0;"></span>${r.asset.code}</span><div class="m-col-val">${r.asset.name}${extraBreak}</div></td>`;
 }).join('')}
 </tr>
 <tr>
 <td class="metric-label">Số lần giải ngân thực tế</td>
 ${results.map(r => {
 const dipCapStr = r.dipMaxTriggers > 0 ? `/${r.dipMaxTriggers}` : '';
 const dipBadge = r.dipTriggerCount > 0 ? ` <span class="best-badge" style="background:#fef3c7; color:#92400e;">+${r.dipTriggerCount}${dipCapStr} bắt đáy</span>` : '';
 const initStr = r.hasInitial ? ' + 1 vốn đầu' : '';
 return `<td><span class="m-col-head"><span class="dca-dot" style="background:${r.colorInfo.hex}; margin-right:0;"></span>${r.asset.code}</span><div class="m-col-val"><strong>${r.periodicCount} kỳ định kỳ</strong>${initStr}${dipBadge}</div></td>`;
 }).join('')}
 </tr>
 <tr>
 <td class="metric-label">Tổng vốn gốc tự bỏ ra</td>
 ${results.map(r => `<td><span class="m-col-head"><span class="dca-dot" style="background:${r.colorInfo.hex}; margin-right:0;"></span>${r.asset.code}</span><div class="m-col-val"><strong>${fmt(r.totalInvested)}</strong></div></td>`).join('')}
 </tr>
 <tr>
 <td class="metric-label">Giá trị tài sản cuối kỳ (NAV)</td>
 ${results.map(r => {
 const badge = (results.length > 1 && r.asset.code === bestCodeFinal) ? '<span class="best-badge">Cao nhất</span>' : '';
 return `<td><span class="m-col-head"><span class="dca-dot" style="background:${r.colorInfo.hex}; margin-right:0;"></span>${r.asset.code}</span><div class="m-col-val"><strong style="font-size:1.05rem; color:${r.colorInfo.hex};">${fmt(r.finalValue)}</strong>${badge}</div></td>`;
 }).join('')}
 </tr>
 <tr>
 <td class="metric-label">Thực nhận nếu tất toán hôm nay</td>
 ${results.map(r => `<td><span class="m-col-head"><span class="dca-dot" style="background:${r.colorInfo.hex}; margin-right:0;"></span>${r.asset.code}</span><div class="m-col-val"><strong>${fmt(r.netRedemptionValue)}</strong> <span class="sub-note">(Trừ phí bán & thuế ≈ ${fmt(r.totalExitFeeAndTax)})</span></div></td>`).join('')}
 </tr>
 <tr>
 <td class="metric-label">Lãi / Lỗ ròng & Lãi suất XIRR</td>
 ${results.map(r => {
 const cls = r.netProfit >= 0 ? 'pos' : 'neg';
 const sign = r.netProfit >= 0 ? '+' : '';
 const xirrStr = r.xirrPct !== null ? `${sign}${r.xirrPct.toFixed(2).replace('.', ',')}%/năm` : 'N/A';
 const badge = (results.length > 1 && r.asset.code === bestCodeXirr) ? '<span class="best-badge">Hiệu quả nhất</span>' : '';
 return `<td><span class="m-col-head"><span class="dca-dot" style="background:${r.colorInfo.hex}; margin-right:0;"></span>${r.asset.code}</span><div class="m-col-val"><span class="${cls}">${sign}${fmt(r.netProfit)} (${sign}${r.roiPct.toFixed(1).replace('.', ',')}%)</span><span class="sub-note">XIRR: <strong>${xirrStr}</strong> ${badge}</span></div></td>`;
 }).join('')}
 </tr>
 <tr>
 <td class="metric-label">So với Gửi tiết kiệm 6%/năm</td>
 ${results.map(r => {
 const diffBank = r.finalValue - r.bankFinalValue;
 const cls = diffBank >= 0 ? 'pos' : 'neg';
 const sign = diffBank >= 0 ? '+' : '';
 return `<td><span class="m-col-head"><span class="dca-dot" style="background:${r.colorInfo.hex}; margin-right:0;"></span>${r.asset.code}</span><div class="m-col-val"><span class="${cls}">${sign}${fmt(diffBank)}</span> <span class="sub-note">(Tiết kiệm đạt ${fmt(r.bankFinalValue)})</span></div></td>`;
 }).join('')}
 </tr>
 <tr>
 <td class="metric-label">Lợi nhuận cao nhất</td>
 ${results.map(r => {
 const cls = r.maxProfit >= 0 ? 'pos' : 'neg';
 const sign = r.maxProfit >= 0 ? '+' : '';
 const badge = (results.length > 1 && r.asset.code === bestCodeMaxProfit) ? '<span class="best-badge">Cao nhất</span>' : '';
 return `<td><span class="m-col-head"><span class="dca-dot" style="background:${r.colorInfo.hex}; margin-right:0;"></span>${r.asset.code}</span><div class="m-col-val"><span class="${cls}">${sign}${fmt(r.maxProfit)} (${sign}${r.maxProfitPct.toFixed(1).replace('.', ',')}%)</span>${badge} <span class="sub-note">(Đỉnh ngày ${formatVnDate(r.maxProfitDate)})</span></div></td>`;
 }).join('')}
 </tr>
 <tr>
 <td class="metric-label">Sụt giảm sâu nhất (Max Drawdown)</td>
 ${results.map(r => {
 const badge = (results.length > 1 && r.asset.code === bestCodeDd) ? '<span class="best-badge">Êm nhất</span>' : '';
 return `<td><span class="m-col-head"><span class="dca-dot" style="background:${r.colorInfo.hex}; margin-right:0;"></span>${r.asset.code}</span><div class="m-col-val"><span class="neg">${r.maxDrawdown.toFixed(2).replace('.', ',')}%</span>${badge} <span class="sub-note">(Đáy ngày ${formatVnDate(r.maxDrawdownDate)})</span></div></td>`;
 }).join('')}
 </tr>
 <tr>
 <td class="metric-label">Thời gian gồng lỗ lâu nhất</td>
 ${results.map(r => `<td><span class="m-col-head"><span class="dca-dot" style="background:${r.colorInfo.hex}; margin-right:0;"></span>${r.asset.code}</span><div class="m-col-val"><strong>${formatDurationDays(r.maxUnderwaterDays)}</strong> <span class="sub-note">(Tỷ lệ phiên có lãi: <strong>${r.winRatePct.toFixed(1).replace('.', ',')}%</strong>)</span></div></td>`).join('')}
 </tr>
 </tbody>
 </table>
 </div>
 <div class="dca-share-bar">
 <span style="font-size:0.83rem; color:var(--slate);">📤 <strong>Lưu hoặc gửi kịch bản này:</strong> Link giữ nguyên toàn bộ quỹ, ngày bắt đầu & chiến lược bạn vừa chọn.</span>
 <div class="dca-share-btns">
 <button type="button" class="btn-share-action primary-share" onclick="copyDcaShareLink()">🔗 Sao chép link kịch bản này</button>
 <button type="button" class="btn-share-action" onclick="copyDcaSummaryText()">📋 Copy tóm tắt kết quả (Zalo/FB)</button>
 </div>
 </div>
 `;
 window._lastDcaResults = results;
 window._lastDcaMeta = { appliedStartStr, stratOpts };
 }

 function renderDcaInsights(results, stratOpts) {
 const wrap = document.getElementById('dca-insight-wrap');
 if (!wrap || results.length === 0) return;

 const sortedByVal = results.slice().sort((a, b) => b.finalValue - a.finalValue);
 const top = sortedByVal[0];
 const diffBank = top.finalValue - top.bankFinalValue;

 const bullet1 = diffBank >= 0
 ? `<strong>Hiệu quả vượt kênh an toàn:</strong> ${top.asset.code} đạt <strong>${fmt(top.finalValue)}</strong> (XIRR ${top.xirrPct !== null ? top.xirrPct.toFixed(1).replace('.', ',') + '%/năm' : 'N/A'}), cao hơn <strong>+${fmt(diffBank)}</strong> so với gửi tiết kiệm 6%/năm trên cùng dòng tiền.${results.length > 1 ? ` Trong nhóm đối chiếu, ${top.asset.code} vượt ${sortedByVal[sortedByVal.length - 1].asset.code} khoảng <strong>${fmt(top.finalValue - sortedByVal[sortedByVal.length - 1].finalValue)}</strong>.` : ''}`
 : `<strong>Góc nhìn chu kỳ ngắn:</strong> Trong khung thời gian này, ${top.asset.code} đang thấp hơn sổ tiết kiệm 6%/năm khoảng <strong>${fmt(Math.abs(diffBank))}</strong>. Quỹ cổ phiếu cần tối thiểu 3–5 năm để chu kỳ tăng trưởng doanh nghiệp phản ánh vào NAV.`;

 const bullet2 = `<strong>Thử thách tâm lý thực tế:</strong> Đã có giai đoạn danh mục sụt giảm sâu nhất <strong>${top.maxDrawdown.toFixed(1).replace('.', ',')}%</strong> (vào ngày ${formatVnDate(top.maxDrawdownDate)}) và tài khoản nằm dưới vốn gốc liên tục <strong>${formatDurationDays(top.maxUnderwaterDays)}</strong>. ${stratOpts.strategy === 'smart_dip' && top.dipTriggerCount > 0 ? `Nhờ kích hoạt <strong>${top.dipTriggerCount} lần bơm thêm vốn bắt đáy</strong>, bạn đã gom được lượng lớn chứng chỉ quỹ giá rẻ ngay vùng chiết khấu.` : 'Nếu hoảng loạn bán tháo đúng vùng đáy đó thay vì giữ kỷ luật tích sản, nhà đầu tư sẽ biến khoản lỗ tạm thời thành lỗ thật.'}`;

 const bullet3 = `<strong>Bài học phí & thuế:</strong> Nếu tất toán toàn bộ ngay hôm nay, tổng phí bán và thuế TNCN 0,1% ước tính khoảng <strong>${fmt(top.totalExitFeeAndTax)}</strong>. Với quỹ mở, các lô nắm giữ trên 24 tháng sẽ được miễn phí bán (0%), chỉ chịu 0,1% thuế khi rút tiền.`;

 wrap.innerHTML = `
 <div class="dca-insight-box">
 <div class="dca-insight-title">💡 Chẩn đoán & Bài học Thực chiến (Open Mindset)</div>
 <ul class="dca-insight-list">
 <li>${bullet1}</li>
 <li>${bullet2}</li>
 <li>${bullet3}</li>
 </ul>
 </div>
 `;
 }

 function renderDcaCharts(results) {
 if (typeof Chart === 'undefined') return;
 const canvasMain = document.getElementById('dcaHistoryChart');
 const canvasDd = document.getElementById('dcaDrawdownChart');
 if (!canvasMain || !canvasDd) return;

 const showBank = document.getElementById('dca-show-bank')?.checked;

 // Gom toàn bộ mốc ngày có dữ liệu trên valMap
 const dateSet = new Set();
 results.forEach(r => {
 r.valMap.forEach((_, d) => dateSet.add(d));
 });

 let allDates = Array.from(dateSet).sort();
 if (allDates.length > 140) {
 const step = Math.ceil(allDates.length / 130);
 const sampled = [];
 for (let i = 0; i < allDates.length; i += step) sampled.push(allDates[i]);
 if (sampled[sampled.length - 1] !== allDates[allDates.length - 1]) {
 sampled.push(allDates[allDates.length - 1]);
 }
 allDates = sampled;
 }

 const labels = allDates.map(d => formatVnDate(d));

 // Helper lấy giá trị gần nhất <= d trên Map đã sắp xếp
 function getLatestFromMap(mapObj, dStr) {
 if (mapObj.has(dStr)) return mapObj.get(dStr);
 let lastVal = null;
 for (const [k, v] of mapObj.entries()) {
 if (k <= dStr) lastVal = v;
 else break;
 }
 return lastVal;
 }

 // Tầng 1: Biểu đồ tăng trưởng tài sản
 const mainDatasets = results.map(r => {
 const data = allDates.map(d => getLatestFromMap(r.valMap, d) ?? 0);
 return {
 label: r.asset.code,
 data,
 borderColor: r.colorInfo.hex,
 backgroundColor: r.colorInfo.bg,
 borderWidth: 2.4,
 fill: results.length === 1,
 tension: 0.18,
 pointRadius: allDates.length <= 36 ? 3 : 0,
 pointHoverRadius: 5
 };
 });

 const baseRef = results[0];
 const sameCapital = results.every(r => Math.abs(r.totalInvested - baseRef.totalInvested) < 100);
 let capNoteEl = document.getElementById('dca-chart-cap-note');
 if (!capNoteEl && canvasMain.parentElement) {
 capNoteEl = document.createElement('div');
 capNoteEl.id = 'dca-chart-cap-note';
 capNoteEl.className = 'dca-cap-note';
 canvasMain.parentElement.parentElement.insertBefore(capNoteEl, canvasMain.parentElement);
 }
 if (capNoteEl) {
 if (!sameCapital && results.length > 1) {
 capNoteEl.style.display = 'block';
 capNoteEl.innerHTML = `ℹ️ <strong>Lưu ý về đường Vốn gốc:</strong> Do Smart DCA kích hoạt số lần bắt đáy khác nhau giữa các kênh (${results.map(r => `${r.asset.code}: <strong>${fmt(r.totalInvested)}</strong>`).join(' vs. ')}), đường Vốn gốc & Tiết kiệm 6% đang vẽ tham chiếu theo dòng tiền của <strong>${baseRef.asset.code}</strong>.`;
 } else {
 capNoteEl.style.display = 'none';
 }
 }

 const principalData = allDates.map(d => getLatestFromMap(baseRef.invMap, d) ?? 0);
 mainDatasets.push({
 label: sameCapital ? 'Tổng vốn gốc đã nạp' : `Tổng vốn gốc (${baseRef.asset.code})`,
 data: principalData,
 borderColor: '#64748b',
 backgroundColor: 'transparent',
 borderWidth: 1.8,
 borderDash: [5, 4],
 fill: false,
 tension: 0.1,
 pointRadius: 0,
 pointHoverRadius: 4
 });

 if (showBank) {
 const bankData = allDates.map(d => computeBankBenchmarkAt(baseRef.transactions, d, 0.06));
 mainDatasets.push({
 label: sameCapital ? 'Tiết kiệm 6%/năm (cùng dòng tiền)' : `Tiết kiệm 6%/năm (theo vốn ${baseRef.asset.code})`,
 data: bankData,
 borderColor: '#0284c7',
 backgroundColor: 'transparent',
 borderWidth: 1.8,
 borderDash: [2, 3],
 fill: false,
 tension: 0.15,
 pointRadius: 0,
 pointHoverRadius: 4
 });
 }

 if (dcaChartInstance) dcaChartInstance.destroy();
 dcaChartInstance = new Chart(canvasMain.getContext('2d'), {
 type: 'line',
 data: { labels, datasets: mainDatasets },
 options: {
 responsive: true,
 maintainAspectRatio: false,
 interaction: { mode: 'index', intersect: false },
 plugins: {
 legend: {
 position: 'top',
 labels: {
 font: { family: "'Be Vietnam Pro', sans-serif", size: 12 },
 usePointStyle: true,
 padding: 14
 }
 },
 tooltip: {
 backgroundColor: '#0f172a',
 titleFont: { family: "'Be Vietnam Pro', sans-serif", size: 13 },
 bodyFont: { family: "'Be Vietnam Pro', sans-serif", size: 12 },
 padding: 12,
 callbacks: {
 label: function(context) {
 return ' ' + context.dataset.label + ': ' + fmt(context.parsed.y);
 }
 }
 }
 },
 scales: {
 x: {
 grid: { display: false },
 ticks: { maxTicksLimit: 8, font: { family: "'Be Vietnam Pro', sans-serif", size: 11 } }
 },
 y: {
 beginAtZero: true,
 grid: { color: '#f1f5f9' },
 ticks: {
 font: { family: "'Be Vietnam Pro', sans-serif", size: 11 },
 callback: function(value) { return fmtShort(value); }
 }
 }
 }
 }
 });

 // Tầng 2: Biểu đồ độ sâu sụt giảm từ đỉnh (Underwater Drawdown %)
 const ddDatasets = results.map(r => {
 const data = allDates.map(d => getLatestFromMap(r.ddMap, d) ?? 0);
 return {
 label: `Sụt giảm ${r.asset.code} (%)`,
 data,
 borderColor: results.length === 1 ? '#dc2626' : r.colorInfo.hex,
 backgroundColor: results.length === 1 ? 'rgba(220, 38, 38, 0.14)' : r.colorInfo.bg,
 borderWidth: 1.9,
 fill: true,
 tension: 0.18,
 pointRadius: 0,
 pointHoverRadius: 4
 };
 });

 if (dcaDrawdownChartInstance) dcaDrawdownChartInstance.destroy();
 dcaDrawdownChartInstance = new Chart(canvasDd.getContext('2d'), {
 type: 'line',
 data: { labels, datasets: ddDatasets },
 options: {
 responsive: true,
 maintainAspectRatio: false,
 interaction: { mode: 'index', intersect: false },
 plugins: {
 legend: {
 position: 'top',
 labels: {
 font: { family: "'Be Vietnam Pro', sans-serif", size: 11 },
 usePointStyle: true,
 padding: 10
 }
 },
 tooltip: {
 backgroundColor: '#0f172a',
 padding: 10,
 callbacks: {
 label: function(context) {
 return ` ${context.dataset.label}: ${Number(context.parsed.y).toFixed(2).replace('.', ',')}%`;
 }
 }
 }
 },
 scales: {
 x: {
 grid: { display: false },
 ticks: { maxTicksLimit: 8, font: { family: "'Be Vietnam Pro', sans-serif", size: 10 } }
 },
 y: {
 max: 0,
 grid: { color: '#f1f5f9' },
 ticks: {
 font: { family: "'Be Vietnam Pro', sans-serif", size: 10 },
 callback: function(value) { return value + '%'; }
 }
 }
 }
 }
 });
 }

 function renderDcaLog(results) {
 const logWrap = document.getElementById('dca-log-wrap');
 if (!logWrap) return;

 const primary = results[0];
 const rowsHtml = primary.transactions.slice().reverse().map((tx, idx) => {
 const periodNum = primary.transactions.length - idx;
 const isBonus = tx.note && tx.note.includes('Bắt đáy');
 const rowStyle = isBonus ? 'background:#fffbeb;' : '';
 const otherCols = results.slice(1).map(r => {
 const matchTx = r.transactions.find(t => t.scheduledDate === tx.scheduledDate);
 if (!matchTx) return `<td>—</td>`;
 return `<td>${Number(matchTx.price).toLocaleString('vi-VN', { maximumFractionDigits: 2 })} <span class="sub-note">(${matchTx.unitsBought.toFixed(2)} đv)</span></td>`;
 }).join('');

 const priceDisplay = primary.isPortfolio
 ? `Chỉ số ${Number(tx.price).toFixed(1)}`
 : `${Number(tx.price).toLocaleString('vi-VN', { maximumFractionDigits: 2 })} <span class="sub-note">(${tx.unitsBought.toFixed(2)} đv)</span>`;

 return `
 <tr style="${rowStyle}">
 <td><strong>Lần ${periodNum}</strong><span class="sub-note">${tx.note || ''}</span></td>
 <td>${formatVnDate(tx.execDate)}</td>
 <td><strong>${fmt(tx.amount)}</strong></td>
 <td>${priceDisplay}</td>
 ${otherCols}
 <td><strong>${fmt(tx.marketValue)}</strong></td>
 </tr>
 `;
 }).join('');

 const extraHeaders = results.slice(1).map(r => `<th>Giá khớp ${r.asset.code}</th>`).join('');

 logWrap.innerHTML = `
 <div class="table-wrap" style="max-height:360px; border:1px solid var(--border); border-radius:10px;">
 <table style="min-width:620px;">
 <thead>
 <tr>
 <th>Lần nạp</th>
 <th>Ngày khớp</th>
 <th>Số tiền nạp</th>
 <th>Giá khớp ${primary.asset.code}</th>
 ${extraHeaders}
 <th>Giá trị ${primary.asset.code} sau kỳ</th>
 </tr>
 </thead>
 <tbody>${rowsHtml}</tbody>
 </table>
 </div>
 `;
 }

 function toggleDcaLog() {
 dcaLogOpen = !dcaLogOpen;
 const wrap = document.getElementById('dca-log-wrap');
 const btn = document.getElementById('btn-toggle-dca-log');
 wrap.classList.toggle('open', dcaLogOpen);
 btn.innerText = dcaLogOpen
 ? '📋 Thu gọn nhật ký từng kỳ giải ngân ↑'
 : '📋 Xem chi tiết nhật ký từng kỳ giải ngân ↓';
 }

function buildDcaShareUrl() {
 const url = new URL(window.location.href);
 url.search = '';
 const p = url.searchParams;
 p.set('share', '1');
 p.set('mode', dcaMode);
 p.set('assets', dcaSelectedCodes.join(','));
 if (dcaMode === 'portfolio') {
 p.set('w', dcaSelectedCodes.map(c => dcaWeights[c] || 0).join(','));
 p.set('reb', dcaRebalanceFreq);
 }
 p.set('init', document.getElementById('dca-initial').value || '0');
 p.set('pmt', document.getElementById('dca-periodic').value || '3000000');
 const strat = document.getElementById('dca-strategy').value;
 p.set('strat', strat);
 if (strat === 'smart_dip') {
 p.set('dipTh', document.getElementById('dca-dip-threshold')?.value || '15');
 p.set('dipMult', document.getElementById('dca-dip-mult')?.value || '1');
 p.set('dipMax', document.getElementById('dca-dip-max')?.value || '5');
 } else if (strat === 'step_up') {
 p.set('stepPct', document.getElementById('dca-stepup-pct')?.value || '10');
 }
 p.set('freq', document.getElementById('dca-freq').value);
 p.set('day', document.getElementById('dca-day').value);
 p.set('start', document.getElementById('dca-start').value);
 p.set('end', document.getElementById('dca-end').value);
 p.set('sync', document.getElementById('dca-sync-start').checked ? '1' : '0');
 p.set('bank', document.getElementById('dca-show-bank').checked ? '1' : '0');
 return url.toString();
 }

 function copyDcaShareLink() {
 const shareUrl = buildDcaShareUrl();
 try {
 window.history.replaceState({}, '', shareUrl);
 } catch (e) {}
 copyTextToClipboard(shareUrl, '✅ Đã sao chép link kịch bản Backtest! Gửi link này là mở ra đúng biểu đồ của bạn.');
 }

 function copyDcaSummaryText() {
 const results = window._lastDcaResults;
 const meta = window._lastDcaMeta;
 if (!results || results.length === 0) return;

 const lines = [
 `📊 KẾT QUẢ BACKTEST LỊCH SỬ THỰC TẾ — FSIP365.com`,
 `📅 Giai đoạn: ${formatVnDate(meta.appliedStartStr)} → ${formatVnDate(results[0].effectiveEnd)}`
 ];
 results.forEach(r => {
 const sign = r.netProfit >= 0 ? '+' : '';
 const xirrStr = r.xirrPct !== null ? `${sign}${r.xirrPct.toFixed(1).replace('.', ',')}%/năm` : 'N/A';
 const diffBank = r.finalValue - r.bankFinalValue;
 const bSign = diffBank >= 0 ? '+' : '';
 lines.push(
 `• ${r.asset.code}: Vốn nạp ${fmt(r.totalInvested)} ➔ Giá trị cuối ${fmt(r.finalValue)} (${sign}${r.roiPct.toFixed(1).replace('.', ',')}%, XIRR ${xirrStr}) | So với tiết kiệm 6%: ${bSign}${fmt(diffBank)} | Sụt giảm sâu nhất: ${r.maxDrawdown.toFixed(1).replace('.', ',')}%`
 );
 });
 lines.push(`👉 Tự chạy thử miễn phí tại: https://fsip365.com/#gia-lap-dca`);
 copyTextToClipboard(lines.join('\n'), '📋 Đã copy tóm tắt kết quả! Bạn có thể dán ngay vào Zalo hoặc Facebook.');
 }

 function applyUrlParamsIfAny() {
 const params = new URLSearchParams(window.location.search);
 if (!params.has('assets')) return false;

 const rawAssets = (params.get('assets') || '').split(',').map(s => s.trim().toUpperCase()).filter(c => histData.assets[c]);
 if (rawAssets.length === 0) return false;

 dcaSelectedCodes = rawAssets.slice(0, 3);
 const mode = params.get('mode') === 'portfolio' ? 'portfolio' : 'compare';
 dcaMode = mode;
 document.getElementById('btn-mode-compare').classList.toggle('active', mode === 'compare');
 document.getElementById('btn-mode-portfolio').classList.toggle('active', mode === 'portfolio');

 if (mode === 'portfolio' && params.has('w')) {
 const wArr = params.get('w').split(',').map(v => parseFloat(v) || 0);
 dcaWeights = {};
 dcaSelectedCodes.forEach((c, idx) => {
 dcaWeights[c] = wArr[idx] !== undefined ? wArr[idx] : 0;
 });
 if (params.has('reb')) dcaRebalanceFreq = params.get('reb');
 } else {
 syncDefaultWeights();
 }

 if (params.has('init')) document.getElementById('dca-initial').value = params.get('init');
 if (params.has('pmt')) document.getElementById('dca-periodic').value = params.get('pmt');
 if (params.has('strat')) {
 document.getElementById('dca-strategy').value = params.get('strat');
 renderStrategyExtra();
 if (params.get('strat') === 'smart_dip') {
 if (params.has('dipTh') && document.getElementById('dca-dip-threshold')) document.getElementById('dca-dip-threshold').value = params.get('dipTh');
 if (params.has('dipMult') && document.getElementById('dca-dip-mult')) document.getElementById('dca-dip-mult').value = params.get('dipMult');
 if (params.has('dipMax') && document.getElementById('dca-dip-max')) document.getElementById('dca-dip-max').value = params.get('dipMax');
 } else if (params.get('strat') === 'step_up') {
 if (params.has('stepPct') && document.getElementById('dca-stepup-pct')) document.getElementById('dca-stepup-pct').value = params.get('stepPct');
 }
 }
 if (params.has('freq')) {
 document.getElementById('dca-freq').value = params.get('freq');
 toggleDcaDayField();
 }
 if (params.has('day')) document.getElementById('dca-day').value = params.get('day');
 if (params.has('start')) document.getElementById('dca-start').value = params.get('start');
 if (params.has('end')) document.getElementById('dca-end').value = params.get('end');
 if (params.has('sync')) document.getElementById('dca-sync-start').checked = params.get('sync') === '1';
 if (params.has('bank')) document.getElementById('dca-show-bank').checked = params.get('bank') === '1';

 renderDcaSelectedChips();
 renderPortfolioWeightBox();
 renderDcaAssetPool();
 runDcaSimulation();

 if (params.get('share') === '1') {
 setTimeout(() => {
 document.getElementById('gia-lap-dca')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
 }, 250);
 }
 return true;
 }

 function backtestSingleFund(code) {
 if (!histData.assets[code]) return;
 setDcaMode('compare');
 dcaSelectedCodes = [code];
 syncDefaultWeights();
 renderDcaSelectedChips();
 renderPortfolioWeightBox();
 renderDcaAssetPool();
 runDcaSimulation();
 document.getElementById('gia-lap-dca')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
 showFsipToast(`🧪 Đã nạp quỹ ${code} lên Phòng Backtest lịch sử!`);
 }

 function backtestComparedFunds() {
 const valid = selectedCodes.filter(c => histData.assets[c]).slice(0, 3);
 if (valid.length === 0) {
 showFsipToast('Các quỹ đang chọn chưa có chuỗi lịch sử dài hạn để Backtest.');
 return;
 }
 setDcaMode('compare');
 dcaSelectedCodes = valid;
 syncDefaultWeights();
 renderDcaSelectedChips();
 renderPortfolioWeightBox();
 renderDcaAssetPool();
 runDcaSimulation();
 document.getElementById('gia-lap-dca')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
 showFsipToast(`🧪 Đã chuyển nhóm ${valid.join(', ')} lên Backtest đối chiếu!`);
 }

 /* --- La bàn Phân bổ Danh mục (Mini Quiz 4 câu) --- */
 const COMPASS_QUESTIONS = [
 {
 id: 'q1',
 title: '1. Thời gian dự định nắm giữ khoản tích sản này?',
 options: [
 { label: 'Dưới 2 năm (cần dùng tiền sớm)', score: 1 },
 { label: 'Từ 2 – 5 năm (mục tiêu trung hạn)', score: 2 },
 { label: 'Trên 5 năm (tích sản dài hạn / hưu trí)', score: 3 }
 ]
 },
 {
 id: 'q2',
 title: '2. Nếu thị trường giảm khiến tài khoản tạm âm -20%, bạn sẽ:',
 options: [
 { label: 'Lo lắng mất ngủ, muốn rút tiền ra ngay', score: 1 },
 { label: 'Hơi sốt ruột nhưng vẫn giữ nguyên kỷ luật', score: 2 },
 { label: 'Bình tĩnh nạp thêm tiền để mua giá rẻ', score: 3 }
 ]
 },
 {
 id: 'q3',
 title: '3. Mức độ sẵn sàng của Quỹ dự phòng khẩn cấp (3–6 tháng chi tiêu)?',
 options: [
 { label: 'Chưa có quỹ dự phòng riêng', score: 1 },
 { label: 'Đã có quỹ dự phòng cơ bản', score: 2 },
 { label: 'Thu nhập ổn định + dư quỹ dự phòng', score: 3 }
 ]
 },
 {
 id: 'q4',
 title: '4. Mục tiêu ưu tiên nhất của bạn là gì?',
 options: [
 { label: 'Bảo toàn vốn, thắng lãi tiết kiệm nhẹ', score: 1 },
 { label: 'Cân bằng giữa tăng trưởng & độ êm ái', score: 2 },
 { label: 'Tối đa hóa tăng trưởng tài sản dài hạn', score: 3 }
 ]
 }
 ];

 let compassAnswers = { q1: 2, q2: 2, q3: 2, q4: 2 };
 let compassOpen = true;

 function toggleCompassCard() {
 compassOpen = !compassOpen;
 const body = document.getElementById('compass-body');
 const btn = document.getElementById('btn-toggle-compass');
 if (body) body.style.display = compassOpen ? 'block' : 'none';
 if (btn) btn.innerText = compassOpen ? 'Thu gọn ↑' : 'Mở trắc nghiệm ↓';
 }

 function selectCompassAnswer(qId, score) {
 compassAnswers[qId] = score;
 renderCompassQuiz();
 }

 function getCompassRecommendation() {
 const total = compassAnswers.q1 + compassAnswers.q2 + compassAnswers.q3 + compassAnswers.q4;
 if (total <= 6) {
 return {
 tag: 'Nhóm Thận trọng • Ưu tiên êm ái',
 title: 'Gợi ý: 30% Quỹ Cổ phiếu / 70% Quỹ Trái phiếu',
 desc: 'Phù hợp khi thời gian đầu tư chưa dài hoặc bạn ưu tiên giữ tâm lý ổn định, hạn chế tối đa biên độ sụt giảm mạnh khi thị trường biến động.',
 stockW: 30,
 bondW: 70
 };
 }
 if (total <= 8) {
 return {
 tag: 'Nhóm Cân bằng • Công thủ toàn diện',
 title: 'Gợi ý: 50% Quỹ Cổ phiếu / 50% Quỹ Trái phiếu',
 desc: 'Sự kết hợp hài hòa giúp danh mục vừa hưởng đà tăng trưởng của cổ phiếu, vừa có lớp đệm trái phiếu giảm xóc và tái cân bằng mỗi năm.',
 stockW: 50,
 bondW: 50
 };
 }
 if (total <= 10) {
 return {
 tag: 'Nhóm Tăng trưởng Chủ động • Khuyên dùng',
 title: 'Gợi ý: 70% Quỹ Cổ phiếu / 30% Quỹ Trái phiếu',
 desc: 'Tỷ trọng "ngủ ngon 70/30" kinh điển cho người đi làm tích sản trung và dài hạn: tối ưu hiệu suất lãi kép nhưng vẫn có 30% quỹ phòng thủ để tái cân bằng khi thị trường chiết khấu.',
 stockW: 70,
 bondW: 30
 };
 }
 return {
 tag: 'Nhóm Tăng trưởng Tối đa • Dài hạn',
 title: 'Gợi ý: 85% Quỹ Cổ phiếu / 15% Quỹ Trái phiếu',
 desc: 'Dành cho nhà đầu tư có tầm nhìn trên 5–10 năm, tâm lý vững vàng qua các nhịp điều chỉnh sâu và sẵn sàng tận dụng biến động để tích lũy số lượng chứng chỉ quỹ tối đa.',
 stockW: 85,
 bondW: 15
 };
 }

 function renderCompassQuiz() {
 const grid = document.getElementById('compass-questions-grid');
 const resBox = document.getElementById('compass-result-box');
 if (!grid || !resBox) return;

 grid.innerHTML = COMPASS_QUESTIONS.map(q => `
 <div class="compass-q">
 <div class="compass-q-title">${q.title}</div>
 <div class="compass-opts">
 ${q.options.map(opt => `
 <button type="button" class="compass-opt-btn ${compassAnswers[q.id] === opt.score ? 'selected' : ''}" onclick="selectCompassAnswer('${q.id}', ${opt.score})">
 ${compassAnswers[q.id] === opt.score ? '● ' : '○ '}${opt.label}
 </button>
 `).join('')}
 </div>
 </div>
 `).join('');

 const rec = getCompassRecommendation();
 resBox.innerHTML = `
 <div class="compass-res-info">
 <span class="compass-res-tag">${rec.tag}</span>
 <div class="compass-res-title">${rec.title}</div>
 <div class="compass-res-desc">${rec.desc}</div>
 </div>
 <button type="button" class="btn btn-gold" onclick="applyCompassToBacktest(${rec.stockW}, ${rec.bondW})">
 🚀 Chạy thử tỷ trọng ${rec.stockW}/${rec.bondW} trên dữ liệu lịch sử →
 </button>
 `;
 }

 function applyCompassToBacktest(stockW, bondW) {
 const allKeys = Object.keys(histData.assets);
 const stockFund = ['VESAF', 'DCDS', 'VMEEF'].find(c => histData.assets[c]) || allKeys[0];
 const bondFund = allKeys.find(c => {
 const a = histData.assets[c];
 const st = (a.subType || '').toLowerCase();
 return c !== stockFund && st.includes('trái phiếu');
 }) || allKeys.find(c => c !== stockFund) || stockFund;

 dcaSelectedCodes = stockFund === bondFund ? [stockFund] : [stockFund, bondFund];
 dcaWeights = dcaSelectedCodes.length === 2
 ? { [stockFund]: stockW, [bondFund]: bondW }
 : { [stockFund]: 100 };
 dcaRebalanceFreq = '12m';
 document.getElementById('dca-strategy').value = 'standard';
 renderStrategyExtra();
 setDcaTimeRange('3y', false);
 setDcaMode('portfolio');
 renderDcaSelectedChips();
 renderPortfolioWeightBox();
 renderDcaAssetPool();
 runDcaSimulation();
 document.getElementById('gia-lap-dca')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
 showFsipToast(`🧭 Đã áp dụng danh mục ${stockFund} (${stockW}%) + ${bondFund} (${bondW}%) vào Backtest!`);
 }
