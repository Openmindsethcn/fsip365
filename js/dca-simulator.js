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

 const FSIP_STORAGE_KEY = 'fsip365_user_prefs_v2';
 let isViewingSharedLink = false;
 let compassForceResultView = false;

 function saveUserPrefs(forceCompassOnly = false) {
   try {
     let prev = {};
     try {
       prev = JSON.parse(localStorage.getItem(FSIP_STORAGE_KEY) || '{}') || {};
     } catch (e) {}

     const nextData = { ...prev };
     if (typeof compassAnswers !== 'undefined') {
       nextData.compassAnswers = { ...compassAnswers };
     }
     if (typeof compassPlanMoney !== 'undefined') {
       nextData.compassPlanMoney = { ...compassPlanMoney };
     }
     if (!forceCompassOnly && !isViewingSharedLink) {
       nextData.dcaSelectedCodes = dcaSelectedCodes.slice();
       nextData.dcaMode = dcaMode;
       nextData.dcaWeights = { ...dcaWeights };
       nextData.dcaRebalanceFreq = dcaRebalanceFreq;
     }
     localStorage.setItem(FSIP_STORAGE_KEY, JSON.stringify(nextData));
   } catch (e) {}
 }

 function loadUserPrefs() {
   try {
     const raw = localStorage.getItem(FSIP_STORAGE_KEY);
     if (!raw) return null;
     const data = JSON.parse(raw);
     if (!data || typeof data !== 'object') return null;

     if (data.compassAnswers && typeof data.compassAnswers === 'object') {
       ['q1', 'q2', 'q3', 'q4'].forEach(k => {
         if (data.compassAnswers[k] !== undefined) {
           compassAnswers[k] = data.compassAnswers[k];
         }
       });
       const allDone = ['q1', 'q2', 'q3', 'q4'].every(k => compassAnswers[k] !== null && compassAnswers[k] !== undefined);
       if (allDone) compassForceResultView = true;
     }
     if (data.compassPlanMoney && typeof data.compassPlanMoney === 'object') {
       if (typeof data.compassPlanMoney.initial === 'number') compassPlanMoney.initial = data.compassPlanMoney.initial;
       if (typeof data.compassPlanMoney.periodic === 'number') compassPlanMoney.periodic = data.compassPlanMoney.periodic;
     }
     if (Array.isArray(data.dcaSelectedCodes)) {
       const validCodes = data.dcaSelectedCodes.filter(c => histData.assets[c]).slice(0, 3);
       if (validCodes.length > 0) {
         dcaSelectedCodes = validCodes;
         if (data.dcaMode === 'portfolio' || data.dcaMode === 'compare') dcaMode = data.dcaMode;
         if (data.dcaWeights && typeof data.dcaWeights === 'object') dcaWeights = { ...data.dcaWeights };
         if (data.dcaRebalanceFreq) dcaRebalanceFreq = data.dcaRebalanceFreq;
       }
     }
     return data;
   } catch (e) {
     return null;
   }
 }

 function resetDcaSavedPrefs() {
   isViewingSharedLink = false;
   const allKeys = Object.keys(histData.assets);
   const defaultPair = ['VESAF', 'DCDS'].filter(c => histData.assets[c]);
   dcaSelectedCodes = defaultPair.length >= 2 ? defaultPair : allKeys.slice(0, 2);
   dcaMode = 'compare';
   dcaRebalanceFreq = '12m';
   syncDefaultWeights();
   document.getElementById('btn-mode-compare')?.classList.toggle('active', true);
   document.getElementById('btn-mode-portfolio')?.classList.toggle('active', false);
   saveUserPrefs(false);
   renderDcaSelectedChips();
   renderPortfolioWeightBox();
   renderDcaAssetPool();
   runDcaSimulation();
   showFsipToast('↺ Đã khôi phục danh mục mặc định (VESAF, DCDS)!');
 }

 function saveSharedScenarioAsMine() {
   isViewingSharedLink = false;
   saveUserPrefs(false);
   renderDcaSelectedChips();
   showFsipToast('💾 Đã lưu kịch bản này làm cấu hình cá nhân của bạn!');
 }

 function restoreMySavedPortfolio() {
   isViewingSharedLink = false;
   const allKeys = Object.keys(histData.assets);
   const defaultPair = ['VESAF', 'DCDS'].filter(c => histData.assets[c]);
   dcaSelectedCodes = defaultPair.length >= 2 ? defaultPair : allKeys.slice(0, 2);
   dcaMode = 'compare';
   syncDefaultWeights();
   loadUserPrefs();
   document.getElementById('btn-mode-compare')?.classList.toggle('active', dcaMode === 'compare');
   document.getElementById('btn-mode-portfolio')?.classList.toggle('active', dcaMode === 'portfolio');
   renderDcaSelectedChips();
   renderPortfolioWeightBox();
   renderDcaAssetPool();
   runDcaSimulation();
   showFsipToast('✅ Đã quay lại danh mục cá nhân đã lưu của bạn!');
 }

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

 function fmtMoneyCompact(val) {
 const abs = Math.abs(Number(val) || 0);
 if (abs >= 1e9) {
 return (abs / 1e9).toFixed(2).replace('.', ',').replace(/,0+$/, '') + ' tỷ';
 }
 if (abs >= 1e6) {
 return (abs / 1e6).toFixed(1).replace('.', ',').replace(/,0$/, '') + ' triệu';
 }
 if (abs >= 1e3) {
 return Math.round(abs / 1e3).toLocaleString('vi-VN') + ' nghìn đ';
 }
 return Math.round(abs).toLocaleString('vi-VN') + ' đ';
 }

 function initDcaSimulator() {
 const allKeys = Object.keys(histData.assets);
 const statusEl = document.getElementById('dca-data-status');
 if (statusEl) {
 statusEl.innerText = `Đặt chiến lược của bạn vào những giai đoạn biến động thực tế của thị trường Việt Nam (${allKeys.length} quỹ mở, ETF, chỉ số & kênh quốc tế) • Cập nhật lúc: ${histData.updated_at}`;
 }

 const defaultPair = ['VESAF', 'DCDS'].filter(c => histData.assets[c]);
 dcaSelectedCodes = defaultPair.length >= 2 ? defaultPair : allKeys.slice(0, 2);
 syncDefaultWeights();
 loadUserPrefs();
 document.getElementById('btn-mode-compare')?.classList.toggle('active', dcaMode === 'compare');
 document.getElementById('btn-mode-portfolio')?.classList.toggle('active', dcaMode === 'portfolio');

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
    if (!applyUrlParamsIfAny()) {
      runDcaSimulation();
    }
    setupMobileStickyObserver();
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

 function setDcaMode(mode, shouldRun = true) {
 dcaMode = mode;
 document.getElementById('btn-mode-compare')?.classList.toggle('active', mode === 'compare');
 document.getElementById('btn-mode-portfolio')?.classList.toggle('active', mode === 'portfolio');
 if (mode === 'portfolio') {
 const sum = dcaSelectedCodes.reduce((acc, c) => acc + (Number(dcaWeights[c]) || 0), 0);
 if (Math.abs(sum - 100) > 0.1) syncDefaultWeights();
 }
 saveUserPrefs(false);
 renderPortfolioWeightBox();
 if (shouldRun) runDcaSimulation();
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
 saveUserPrefs(false);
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
 ${(() => {
   const hasDefensive = dcaSelectedCodes.some(c => {
     if ((Number(dcaWeights[c]) || 0) <= 0) return false;
     const a = histData.assets[c];
     if (!a) return false;
     const st = (a.subType || '').toLowerCase();
     const grp = (a.group || '').toLowerCase();
     return st.includes('trái phiếu') || st.includes('cân bằng') || grp.includes('vàng') || c === 'XAU_VND';
   });
   if (hasDefensive) return '';
   return `<div style="margin-top:8px; padding:7px 10px; border-radius:7px; background:#fef2f2; border:1px solid #fecaca; color:#991b1b; font-size:0.79rem; line-height:1.45;">
     ⚠️ <strong>Lưu ý lớp đệm phòng thủ:</strong> Danh mục hiện phân bổ 100% nhóm cổ phiếu/tăng trưởng, chưa có <strong>Quỹ trái phiếu</strong> hoặc <strong>Vàng</strong> để giảm xóc khi thị trường giảm sâu.
   </div>`;
 })()}
 <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-top:8px; padding-top:8px; border-top:1px dashed #fcd34d;">
 <div class="quick-pills" style="margin-top:0;">${presetBtns}</div>
 <select id="dca-rebalance-select" onchange="dcaRebalanceFreq = this.value; saveUserPrefs(false); runDcaSimulation();" style="padding:5px 8px; border-radius:6px; border:1px solid #cbd5e1; font-family:inherit; font-size:0.8rem; font-weight:600; background:#fff;">
 <option value="12m" ${dcaRebalanceFreq === '12m' ? 'selected' : ''}>Tái cân bằng: Mỗi 12 tháng</option>
 <option value="6m" ${dcaRebalanceFreq === '6m' ? 'selected' : ''}>Tái cân bằng: Mỗi 6 tháng</option>
 <option value="none" ${dcaRebalanceFreq === 'none' ? 'selected' : ''}>Không tái cân bằng (Thả nổi)</option>
 </select>
 </div>
 `;
 updateWeightSumBadge();
 }

 function renderStrategyExtra() {
 const strategy = document.getElementById('dca-strategy')?.value || 'standard';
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

    const hasUserPicks = dcaSelectedCodes.length > 0;

    if (type === 'peak2022') {
      if (!hasUserPicks) {
        const picks = ['VESAF', 'DCDS', 'VNINDEX'].filter(c => histData.assets[c]);
        dcaSelectedCodes = picks.length ? picks : allKeys.slice(0, 2);
        setDcaMode('compare', false);
      }
      document.getElementById('dca-start').value = '2022-04-01';
      document.getElementById('dca-strategy').value = 'standard';
    } else if (type === 'covid2020') {
      if (!hasUserPicks) {
        const picks = ['VESAF', 'DCDS', 'VNINDEX'].filter(c => histData.assets[c]);
        dcaSelectedCodes = picks.length ? picks : allKeys.slice(0, 2);
        setDcaMode('compare', false);
      }
      document.getElementById('dca-start').value = '2020-03-24';
      document.getElementById('dca-strategy').value = 'standard';
    } else if (type === 'sleep7030') {
      if (dcaSelectedCodes.length >= 2) {
        dcaSelectedCodes = dcaSelectedCodes.slice(0, 2);
      } else if (dcaSelectedCodes.length === 1) {
        const firstCode = dcaSelectedCodes[0];
        const defensiveFund = allKeys.find(c => {
          const a = histData.assets[c];
          const st = (a.subType || '').toLowerCase();
          return c !== firstCode && (st.includes('trái phiếu') || st.includes('cân bằng'));
        }) || (histData.assets['XAU_VND'] && firstCode !== 'XAU_VND' ? 'XAU_VND' : allKeys.find(c => c !== firstCode));
        dcaSelectedCodes = defensiveFund ? [firstCode, defensiveFund] : [firstCode];
      } else {
        const stockFund = ['VESAF', 'DCDS', 'VMEEF'].find(c => histData.assets[c]) || allKeys[0];
        const defensiveFund = allKeys.find(c => {
          const a = histData.assets[c];
          const st = (a.subType || '').toLowerCase();
          return c !== stockFund && (st.includes('trái phiếu') || st.includes('cân bằng'));
        }) || (histData.assets['XAU_VND'] ? 'XAU_VND' : (allKeys[1] || stockFund));
        dcaSelectedCodes = stockFund === defensiveFund ? [stockFund] : [stockFund, defensiveFund];
      }

      dcaWeights = dcaSelectedCodes.length === 2
        ? { [dcaSelectedCodes[0]]: 70, [dcaSelectedCodes[1]]: 30 }
        : { [dcaSelectedCodes[0]]: 100 };
      dcaRebalanceFreq = '12m';
      document.getElementById('dca-strategy').value = 'standard';
      setDcaTimeRange('3y', false);
      setDcaMode('portfolio', false);
    } else if (type === 'smartdip') {
      if (!hasUserPicks) {
        const picks = ['VESAF', 'DCDS'].filter(c => histData.assets[c]);
        dcaSelectedCodes = picks.length ? picks : allKeys.slice(0, 2);
        setDcaMode('compare', false);
      }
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
 const freq = document.getElementById('dca-freq')?.value;
 const dayGroup = document.getElementById('dca-day-group');
 const dayEl = document.getElementById('dca-day');
 if (dayGroup) {
 dayGroup.style.opacity = freq === 'weekly' ? '0.45' : '1';
 }
 if (dayEl) {
 dayEl.disabled = freq === 'weekly';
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
 const summaryLabel = dcaSelectedCodes.length > 0
 ? `Đã chọn ${dcaSelectedCodes.length}/3: ${dcaSelectedCodes.join(', ')}`
 : 'Đã chọn 0/3';
 if (countEl) countEl.innerText = summaryLabel;
 if (!bar) return;

 if (dcaSelectedCodes.length === 0) {
 bar.innerHTML = `<span style="font-size:0.84rem; color:var(--muted);">Hãy bấm chọn 1 đến 3 quỹ/kênh bên dưới để chạy giả lập...</span>`;
 return;
 }

 const chipsHtml = dcaSelectedCodes.map((code, idx) => {
 const cls = DCA_COLORS[idx] ? DCA_COLORS[idx].chipCls : 'c0';
 return `
 <span class="dca-chip ${cls}">
 ${code}
 <button type="button" title="Bỏ chọn ${code}" onclick="toggleDcaAsset('${code}')">×</button>
 </span>
 `;
 }).join('<span style="font-weight:700; color:var(--slate);">,</span>');

 const sharedNotice = isViewingSharedLink
   ? `<div style="width:100%; margin-top:6px; padding-top:6px; border-top:1px dashed #cbd5e1; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; font-size:0.78rem; color:#1e40af;">
       <span>🔗 Đang xem kịch bản chia sẻ (dữ liệu cá nhân của bạn vẫn được giữ nguyên).</span>
       <span style="display:flex; gap:6px;">
         <button type="button" class="quick-pill" style="margin-top:0;" onclick="saveSharedScenarioAsMine()">💾 Lưu làm của tôi</button>
         <button type="button" class="quick-pill" style="margin-top:0;" onclick="restoreMySavedPortfolio()">↺ Về danh mục cũ</button>
       </span>
     </div>`
   : '';
 bar.innerHTML = `<span style="font-size:0.84rem; font-weight:700; color:var(--navy);">Đã chọn ${dcaSelectedCodes.length}/3:</span> ${chipsHtml}${sharedNotice}`;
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
 saveUserPrefs(false);
 renderDcaSelectedChips();
 renderPortfolioWeightBox();
 renderDcaAssetPool();
 runDcaSimulation();
 }

 function setDcaTimeRange(mode, shouldRun = true) {
 const endEl = document.getElementById('dca-end');
 const startEl = document.getElementById('dca-start');
 const endVal = endEl ? endEl.value : '';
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

 if (startEl) startEl.value = formatIsoDate(startDt);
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

 // Tính biểu phí bán & thuế TNCN 0,1% theo tuổi nắm giữ của từng lô (ưu tiên biểu phí thật từ Fmarket)
 function matchSellFeeTier(tiers, daysHeld) {
 for (let i = 0; i < tiers.length; i++) {
 const t = tiers[i];
 const val = t.unit === 'DAY' ? daysHeld : (daysHeld / 30.4375);
 const minV = t.min !== null && t.min !== undefined ? Number(t.min) : null;
 const maxV = t.max !== null && t.max !== undefined ? Number(t.max) : null;
 const okMin = minV === null ? true : (t.minOp === '>' ? val > minV : val >= minV);
 const okMax = maxV === null ? true : (t.maxOp === '<=' ? val <= maxV : val < maxV);
 if (okMin && okMax) return Number(t.fee) || 0;
 }
 return null;
 }

 function estimateRedemptionFeeRate(asset, daysHeld) {
 const grp = asset.group || '';
 const sub = (asset.subType || '').toLowerCase();
 if (grp === 'Quỹ mở') {
 const fData = typeof getFundByCode === 'function'
 ? getFundByCode(asset.code)
 : ((window.FMARKET_DATA && Array.isArray(window.FMARKET_DATA.funds))
 ? window.FMARKET_DATA.funds.find(f => f.code === asset.code)
 : null);
 if (fData && Array.isArray(fData.sellFees) && fData.sellFees.length > 0) {
 const matchedFeePct = matchSellFeeTier(fData.sellFees, daysHeld);
 if (matchedFeePct !== null) {
 return (matchedFeePct / 100) + 0.001;
 }
 }
 if (sub.includes('trái phiếu')) {
 if (daysHeld < 90) return 0.005 + 0.001;
 if (daysHeld < 180) return 0.002 + 0.001;
 return 0.001;
 }
 // Quỹ cổ phiếu / cân bằng + 0.1% thuế TNCN (dự phòng khi chưa có biểu phí thật)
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
 const strategy = document.getElementById('dca-strategy')?.value || 'standard';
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

 function computeReturnMilestones(returnPctList, firstExecDate, effectiveEnd) {
 const totalSessions = returnPctList.length;
 const spanDays = Math.max(1, (parseIsoDate(effectiveEnd).getTime() - parseIsoDate(firstExecDate).getTime()) / 86400000);
 const approxYears = Math.round(spanDays / 365.25);
 const stepCount = Math.max(3, Math.min(15, approxYears));

 const profitCounts = new Array(stepCount).fill(0);
 const lossCounts = new Array(stepCount).fill(0);

 for (let i = 0; i < totalSessions; i++) {
 const r = returnPctList[i];
 for (let k = 0; k < stepCount; k++) {
 const threshold = (k + 1) * 10;
 if (r > threshold) profitCounts[k]++;
 if (r < -threshold) lossCounts[k]++;
 }
 }

 const profitMilestones = [];
 const lossMilestones = [];
 for (let k = 0; k < stepCount; k++) {
 const threshold = (k + 1) * 10;
 profitMilestones.push({
 threshold,
 days: profitCounts[k],
 totalSessions,
 sharePct: totalSessions > 0 ? (profitCounts[k] / totalSessions) * 100 : 0
 });
 lossMilestones.push({
 threshold: -threshold,
 days: lossCounts[k],
 totalSessions,
 sharePct: totalSessions > 0 ? (lossCounts[k] / totalSessions) * 100 : 0
 });
 }

 return {
 totalSessions,
 milestoneStepCount: stepCount,
 profitMilestones,
 lossMilestones
 };
 }

 function computeAssetAllIn(asset, firstExecDate, effectiveEnd, totalCapital) {
 const series = asset.series || [];
 if (series.length === 0 || totalCapital <= 0) return null;

 const startPt = findNextTradingPoint(series, firstExecDate, effectiveEnd);
 const endPt = findPrevTradingPoint(series, effectiveEnd);
 if (!startPt || !endPt || startPt[0] > endPt[0]) return null;

 const actualStart = startPt[0];
 const actualEnd = endPt[0];
 const entryPrice = startPt[1];
 const finalPrice = endPt[1];
 const units = totalCapital / entryPrice;

 const startDt = parseIsoDate(actualStart);
 const endDt = parseIsoDate(actualEnd);

 let maxProfit = -Infinity;
 let maxProfitPct = 0;
 let maxProfitDate = actualStart;
 let maxDrawdown = 0;
 let maxDrawdownDate = actualStart;
 const returnPctList = [];
 const valMap = new Map();

 // Quét qua toàn bộ các phiên có trong dữ liệu lịch sử từ lúc vào vốn đến cuối kỳ
 for (let i = 0; i < series.length; i++) {
 const [dStr, closePrice] = series[i];
 if (dStr < actualStart) continue;
 if (dStr > actualEnd) break;

 const curVal = units * closePrice;
 const curProfit = curVal - totalCapital;
 const curPct = (curProfit / totalCapital) * 100;
 returnPctList.push(curPct);

 if (curProfit > maxProfit) {
 maxProfit = curProfit;
 maxProfitPct = curPct;
 maxProfitDate = dStr;
 }

 const dd = curPct < 0 ? curPct : 0;
 if (dd < maxDrawdown) {
 maxDrawdown = dd;
 maxDrawdownDate = dStr;
 }

 valMap.set(dStr, Math.round(curVal));
 }

 const finalValue = units * finalPrice;
 const netProfit = finalValue - totalCapital;
 const roiPct = (netProfit / totalCapital) * 100;
 const xirrPct = calculateXIRR([
 { date: startDt, amount: -totalCapital },
 { date: endDt, amount: finalValue }
 ]);
 const ms = computeReturnMilestones(returnPctList, actualStart, actualEnd);

 return {
 asset,
 isPortfolio: false,
 firstExecDate: actualStart,
 effectiveEnd: actualEnd,
 entryPrice,
 finalPrice,
 totalInvested: totalCapital,
 finalValue,
 netProfit,
 roiPct,
 xirrPct,
 maxProfit: maxProfit === -Infinity ? netProfit : maxProfit,
 maxProfitPct: maxProfit === -Infinity ? roiPct : maxProfitPct,
 maxProfitDate,
 maxDrawdown,
 maxDrawdownDate,
 valMap,
 ...ms
 };
 }

 function computePortfolioAllIn(selectedAssets, weightsMap, rebalanceFreq, firstExecDate, effectiveEnd, totalCapital) {
 if (!selectedAssets || selectedAssets.length === 0 || totalCapital <= 0) return null;
 const rawSum = selectedAssets.reduce((acc, a) => acc + (Number(weightsMap[a.code]) || 0), 0);
 if (rawSum <= 0) return null;
 const normWeights = {};
 selectedAssets.forEach(a => {
 normWeights[a.code] = (Number(weightsMap[a.code]) || 0) / rawSum;
 });

 const dateSet = new Set();
 selectedAssets.forEach(a => {
 a.series.forEach(pt => {
 if (pt[0] >= firstExecDate && pt[0] <= effectiveEnd) dateSet.add(pt[0]);
 });
 });
 const calDates = Array.from(dateSet).sort();
 if (calDates.length === 0) return null;

 const getPricesAt = (dStr) => {
 const prices = {};
 for (const a of selectedAssets) {
 const pt = findPrevTradingPoint(a.series, dStr);
 if (!pt) return null;
 prices[a.code] = pt[1];
 }
 return prices;
 };

 const startPrices = getPricesAt(firstExecDate);
 if (!startPrices) return null;

 const unitsHeld = {};
 selectedAssets.forEach(a => {
 unitsHeld[a.code] = (totalCapital * normWeights[a.code]) / startPrices[a.code];
 });

 const startDt = parseIsoDate(firstExecDate);
 const endDt = parseIsoDate(effectiveEnd);
 let lastRebalanceDate = startDt;
 const rebalanceMonths = rebalanceFreq === '6m' ? 6 : (rebalanceFreq === '12m' ? 12 : 0);

 let maxProfit = -Infinity;
 let maxProfitPct = 0;
 let maxProfitDate = firstExecDate;
 let maxDrawdown = 0;
 let maxDrawdownDate = firstExecDate;
 const returnPctList = [];
 const valMap = new Map();

 // Quét qua toàn bộ các phiên giao dịch của danh mục
 for (let i = 0; i < calDates.length; i++) {
 const dStr = calDates[i];
 const prices = getPricesAt(dStr);
 if (!prices) continue;
 const curDt = parseIsoDate(dStr);

      if (rebalanceMonths > 0) {
        const daysSinceRebal = (curDt.getTime() - lastRebalanceDate.getTime()) / 86400000;
        if (daysSinceRebal >= rebalanceMonths * 30.4375 - 1) {
 let totalPortVal = 0;
 selectedAssets.forEach(a => { totalPortVal += unitsHeld[a.code] * prices[a.code]; });
 if (totalPortVal > 0) {
 selectedAssets.forEach(a => {
 unitsHeld[a.code] = (totalPortVal * normWeights[a.code]) / prices[a.code];
 });
 lastRebalanceDate = curDt;
 }
 }
 }

 let curVal = 0;
 selectedAssets.forEach(a => { curVal += unitsHeld[a.code] * prices[a.code]; });
 const curProfit = curVal - totalCapital;
 const curPct = (curProfit / totalCapital) * 100;
 returnPctList.push(curPct);

 if (curProfit > maxProfit) {
 maxProfit = curProfit;
 maxProfitPct = curPct;
 maxProfitDate = dStr;
 }

 const dd = curPct < 0 ? curPct : 0;
 if (dd < maxDrawdown) {
 maxDrawdown = dd;
 maxDrawdownDate = dStr;
 }

 valMap.set(dStr, Math.round(curVal));
 }

 const endPrices = getPricesAt(effectiveEnd);
 if (!endPrices) return null;
 let finalValue = 0;
 selectedAssets.forEach(a => {
 finalValue += unitsHeld[a.code] * endPrices[a.code];
 });

 const netProfit = finalValue - totalCapital;
 const roiPct = (netProfit / totalCapital) * 100;
 const xirrPct = calculateXIRR([
 { date: startDt, amount: -totalCapital },
 { date: endDt, amount: finalValue }
 ]);
 const ms = computeReturnMilestones(returnPctList, firstExecDate, effectiveEnd);
 const labelCombo = selectedAssets.map(a => `${a.code} (${Math.round(normWeights[a.code] * 100)}%)`).join(' + ');

 return {
 asset: {
 code: 'DANH MỤC',
 name: `All-in Danh mục: ${labelCombo}`,
 group: rebalanceFreq === 'none' ? 'Thả nổi tự nhiên' : `Tái cân bằng ${rebalanceFreq === '6m' ? '6 tháng' : '12 tháng'}`
 },
 isPortfolio: true,
 firstExecDate,
 effectiveEnd,
 totalInvested: totalCapital,
 finalValue,
 netProfit,
 roiPct,
 xirrPct,
 maxProfit: maxProfit === -Infinity ? netProfit : maxProfit,
 maxProfitPct: maxProfit === -Infinity ? roiPct : maxProfitPct,
 maxProfitDate,
 maxDrawdown,
 maxDrawdownDate,
 valMap,
 ...ms
 };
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
 let maxDrawdown = 0;
 let maxDrawdownDate = firstExecDate;
 let maxProfit = -Infinity;
 let maxProfitPct = 0;
 let maxProfitDate = firstExecDate;

 let underwaterStartTime = null;
 let maxUnderwaterDays = 0;
 const returnPctList = [];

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
 const curPct = runningInvested > 0 ? (curProfit / runningInvested) * 100 : 0;
 returnPctList.push(curPct);
 if (curProfit > maxProfit) {
 maxProfit = curProfit;
 maxProfitPct = curPct;
 maxProfitDate = dStr;
 }
 if (curVal >= runningInvested - 1) {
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

 const dd = curPct < 0 ? curPct : 0;
 if (dd < maxDrawdown) {
 maxDrawdown = dd;
 maxDrawdownDate = dStr;
 }

 valMap.set(dStr, Math.round(curVal));
 ddMap.set(dStr, Number(dd.toFixed(2)));
 invMap.set(dStr, Math.round(runningInvested));
 }

    const finalValue = totalUnits * finalPrice;
    const netRedemptionValue = Math.max(0, finalValue - totalExitFeeAndTax);
    const netProfit = finalValue - totalInvested;
    const roiPct = (netProfit / totalInvested) * 100;
    const ms = computeReturnMilestones(returnPctList, firstExecDate, effectiveEnd);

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
      ...ms,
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
 const rebalanceDates = [];

 let peakNavIndex = 0;
 let lastDipBuyTime = -Infinity;
 let lastRebalanceDate = null;
 const rebalanceMonths = rebalanceFreq === '6m' ? 6 : (rebalanceFreq === '12m' ? 12 : 0);

 let maxDrawdown = 0;
 let maxDrawdownDate = firstExecDate;
 let maxProfit = -Infinity;
 let maxProfitPct = 0;
 let maxProfitDate = firstExecDate;
 let underwaterStartTime = null;
 let maxUnderwaterDays = 0;
 const returnPctList = [];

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
        if (lastRebalanceDate === null) {
          lastRebalanceDate = curDt;
        } else {
          const daysSinceRebal = (curDt.getTime() - lastRebalanceDate.getTime()) / 86400000;
          if (daysSinceRebal >= rebalanceMonths * 30.4375 - 1) {
            let totalPortVal = 0;
            selectedAssets.forEach(a => { totalPortVal += unitsHeld[a.code] * prices[a.code]; });
            if (totalPortVal > 0) {
              selectedAssets.forEach(a => {
                unitsHeld[a.code] = (totalPortVal * normWeights[a.code]) / prices[a.code];
              });
              lastRebalanceDate = curDt;
              rebalanceCount++;
              rebalanceDates.push(dStr);
            }
          }
        }
      }

 if (totalInvested <= 0) continue;

 let curVal = 0;
 selectedAssets.forEach(a => { curVal += unitsHeld[a.code] * prices[a.code]; });

 const curProfit = curVal - totalInvested;
 const curPct = totalInvested > 0 ? (curProfit / totalInvested) * 100 : 0;
 returnPctList.push(curPct);
 if (curProfit > maxProfit) {
 maxProfit = curProfit;
 maxProfitPct = curPct;
 maxProfitDate = dStr;
 }

 if (curVal >= totalInvested - 1) {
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

 const dd = curPct < 0 ? curPct : 0;
 if (dd < maxDrawdown) {
 maxDrawdown = dd;
 maxDrawdownDate = dStr;
 }

 valMap.set(dStr, Math.round(curVal));
 ddMap.set(dStr, Number(dd.toFixed(2)));
 invMap.set(dStr, Math.round(totalInvested));
 }

 if (transactions.length === 0 || totalInvested <= 0) return null;

 const endPrices = getPricesAt(effectiveEnd);
 if (!endPrices) return null;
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
 const totalSpanDays = Math.max(0, (endDt.getTime() - baseStartDt.getTime()) / 86400000);
 const avgDaysHeld = periodicAmt <= 0 ? totalSpanDays : (totalSpanDays / 2);
 let totalExitFeeAndTax = 0;
 breakdown.forEach(b => {
 const aObj = histData.assets[b.code];
 totalExitFeeAndTax += b.value * estimateRedemptionFeeRate(aObj, avgDaysHeld);
 });

    const netRedemptionValue = Math.max(0, finalValue - totalExitFeeAndTax);
    const netProfit = finalValue - totalInvested;
    const roiPct = (netProfit / totalInvested) * 100;
    const ms = computeReturnMilestones(returnPctList, firstExecDate, effectiveEnd);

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
 rebalanceDates,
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
      ...ms,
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

 function renderMilestonePillsHtml(milestones, isProfit) {
 if (!milestones || milestones.length === 0) return '—';
 const cls = isProfit ? 'pos' : 'neg';
 const op = isProfit ? '>' : '<';
 return `<div class="milestone-pills">${milestones.map(m => {
 const sign = m.threshold > 0 ? '+' : '';
 return `<span class="ms-pill ${cls}" title="${m.days}/${m.totalSessions} phiên">${op} ${sign}${m.threshold}%: <strong>${m.sharePct.toFixed(1).replace('.', ',')}%</strong></span>`;
 }).join('')}</div>`;
 }

 function renderDcaOverlap(codes) {
 const overlapWrap = document.getElementById('dca-overlap-wrap');
 if (!overlapWrap) return;
 if (!codes || codes.length < 2 || typeof renderPortfolioOverlapHtml !== 'function') {
 overlapWrap.innerHTML = '';
 return;
 }
 overlapWrap.innerHTML = renderPortfolioOverlapHtml(codes, '🧬 Soi độ trùng lặp Top 10 danh mục đang Backtest');
 }

 function runDcaSimulation() {
 const summaryWrap = document.getElementById('dca-summary-wrap');
 const allInWrap = document.getElementById('dca-allin-wrap');
 const insightWrap = document.getElementById('dca-insight-wrap');
 const overlapWrap = document.getElementById('dca-overlap-wrap');
 const logWrap = document.getElementById('dca-log-wrap');
 if (!summaryWrap || !insightWrap || !logWrap) return;

    if (dcaSelectedCodes.length === 0) {
      summaryWrap.innerHTML = `<div class="result-note">Vui lòng chọn ít nhất 1 đến 3 quỹ hoặc kênh đầu tư ở <strong>Bước 1</strong> để chạy mô phỏng.</div>`;
      if (allInWrap) allInWrap.innerHTML = '';
      insightWrap.innerHTML = '';
      if (overlapWrap) overlapWrap.innerHTML = '';
      logWrap.innerHTML = '';
      if (dcaChartInstance) { dcaChartInstance.destroy(); dcaChartInstance = null; }
      if (dcaDrawdownChartInstance) { dcaDrawdownChartInstance.destroy(); dcaDrawdownChartInstance = null; }
      updateMobileStickyBar([]);
      return;
    }

 const initialAmt = Math.max(0, parseFloat(document.getElementById('dca-initial')?.value) || 0);
 const periodicAmt = Math.max(0, parseFloat(document.getElementById('dca-periodic')?.value) || 0);
 const freq = document.getElementById('dca-freq')?.value || 'monthly';
 const dayOfMonth = Math.min(Math.max(parseInt(document.getElementById('dca-day')?.value, 10) || 10, 1), 28);
 let startStr = document.getElementById('dca-start')?.value || '';
 const endStr = document.getElementById('dca-end')?.value || '';
 const syncStart = Boolean(document.getElementById('dca-sync-start')?.checked);
 const stratOpts = getStrategyOptions();

 if (!startStr || !endStr || startStr >= endStr) {
 summaryWrap.innerHTML = `<div class="result-note">Vui lòng chọn ngày bắt đầu nhỏ hơn ngày kết thúc.</div>`;
 if (allInWrap) allInWrap.innerHTML = '';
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
 let allInResults = [];
 if (dcaMode === 'portfolio') {
 const selectedAssets = dcaSelectedCodes.map(c => histData.assets[c]).filter(Boolean);
 const portRes = computePortfolioDca(selectedAssets, dcaWeights, dcaRebalanceFreq, startStr, endStr, initialAmt, periodicAmt, freq, dayOfMonth, stratOpts);
 if (portRes) {
 portRes.colorInfo = DCA_COLORS[0];
 results = [portRes];
 const portAllIn = computePortfolioAllIn(selectedAssets, dcaWeights, dcaRebalanceFreq, portRes.firstExecDate, portRes.effectiveEnd, portRes.totalInvested);
 if (portAllIn) {
 portAllIn.colorInfo = { hex: '#7c3aed', bg: 'rgba(124, 58, 237, 0.10)' };
 allInResults = [portAllIn];
 }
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

 allInResults = results
 .map((r, idx) => {
 const ai = computeAssetAllIn(r.asset, r.firstExecDate, r.effectiveEnd, r.totalInvested);
 if (ai) {
 ai.colorInfo = results.length === 1
 ? { hex: '#7c3aed', bg: 'rgba(124, 58, 237, 0.10)' }
 : (DCA_COLORS[idx] || DCA_COLORS[0]);
 }
 return ai;
 })
 .filter(Boolean);
 }

 if (results.length === 0) {
 summaryWrap.innerHTML = `<div class="result-note">Không có đủ dữ liệu giao dịch trong khoảng thời gian đã chọn. Hãy thử mở rộng khoảng ngày hoặc bấm nút <strong>Tối đa</strong>.</div>`;
 if (allInWrap) allInWrap.innerHTML = '';
 insightWrap.innerHTML = '';
 return;
 }

 results.forEach(r => {
 r.bankFinalValue = computeBankBenchmarkAt(r.transactions, r.effectiveEnd, 0.06);
 });

 const showAllIn = Boolean(document.getElementById('dca-show-allin')?.checked) && periodicAmt > 0;
 window._lastAllInResults = showAllIn ? allInResults : [];
 window._lastShowAllIn = showAllIn;

    renderDcaTable(results, startStr, stratOpts);
    renderAllInTable(allInResults, results, showAllIn);
    renderDcaInsights(results, allInResults, stratOpts, showAllIn, periodicAmt);
    renderDcaOverlap(dcaSelectedCodes);
    renderDcaCharts(results, allInResults, showAllIn);
    renderDcaLog(results);
    updateMobileStickyBar(results);
  }

 function renderDcaTable(results, appliedStartStr, stratOpts) {
 const wrap = document.getElementById('dca-summary-wrap');
 if (!wrap || !results || results.length === 0) return;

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
 <div class="dca-strategy-block strat-dca">
 <div class="dca-strategy-header">
 <div class="dca-strategy-title">📈 CHIẾN LƯỢC 1: ĐẦU TƯ ĐỊNH KỲ (DCA)</div>
 <div class="dca-strategy-badges">
 <span class="dca-strat-pill">📅 ${formatVnDate(appliedStartStr)} → ${formatVnDate(results[0].effectiveEnd)}</span>
 <span class="dca-strat-pill">⚙️ Kỷ luật: ${stratLabelMap[stratOpts.strategy]}</span>
 </div>
 </div>
 <div class="compare-table-wrap" style="border-color:#bfdbfe;">
 <table class="compare-table">
 <thead>
 <tr>
 <th style="background:#f8fafc; width:245px;">Chỉ số đối chiếu & Tâm lý (DCA)</th>
 ${headers}
 </tr>
 </thead>
 <tbody>
 <tr>
 <td class="metric-label">Tên quỹ / Cấu trúc danh mục</td>
 ${results.map(r => {
 const extraBreak = r.isPortfolio && r.breakdown
 ? `<div style="margin-top:4px; font-size:0.78rem; color:#0f172a;">${r.breakdown.map(b => `• ${b.code}: <strong>${fmt(b.value)}</strong>`).join('  |  ')}</div>`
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
 const rebBadge = (r.isPortfolio && r.rebalanceCount > 0) ? ` <span class="best-badge" style="background:#dbeafe; color:#1e40af;">⚖️ ${r.rebalanceCount} lần tái cân bằng</span>` : '';
 return `<td><span class="m-col-head"><span class="dca-dot" style="background:${r.colorInfo.hex}; margin-right:0;"></span>${r.asset.code}</span><div class="m-col-val"><strong>${r.periodicCount} kỳ định kỳ</strong>${initStr}${dipBadge}${rebBadge}</div></td>`;
 }).join('')}
 </tr>
 <tr>
 <td class="metric-label">Tổng vốn gốc đã góp</td>
 ${results.map(r => `<td><span class="m-col-head"><span class="dca-dot" style="background:${r.colorInfo.hex}; margin-right:0;"></span>${r.asset.code}</span><div class="m-col-val"><strong>${fmt(r.totalInvested)}</strong></div></td>`).join('')}
 </tr>
          <tr>
            <td class="metric-label">Giá trị tài sản cuối kỳ (NAV)</td>
            ${results.map(r => {
              const badge = (results.length > 1 && r.asset.code === bestCodeFinal) ? '<span class="best-badge">Cao nhất</span>' : '';
              const fObj = typeof getFundByCode === 'function' ? getFundByCode(r.asset.code) : null;
              const hasRealSellFee = !r.isPortfolio && fObj && Array.isArray(fObj.sellFees) && fObj.sellFees.length > 0;
              const netNote = r.netRedemptionValue !== undefined
                ? `<span class="sub-note">Thực nhận sau ${hasRealSellFee ? 'biểu phí Fmarket' : 'phí ước tính'} & thuế 0,1%: <strong>${fmt(r.netRedemptionValue)}</strong></span>`
                : '';
              return `<td><span class="m-col-head"><span class="dca-dot" style="background:${r.colorInfo.hex}; margin-right:0;"></span>${r.asset.code}</span><div class="m-col-val"><strong style="font-size:1.05rem; color:${r.colorInfo.hex};">${fmt(r.finalValue)}</strong>${badge}${netNote}</div></td>`;
            }).join('')}
          </tr>
 <tr>
 <td class="metric-label">Lãi/Lỗ ròng và XIRR</td>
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
 <td class="metric-label">Âm vốn sâu nhất (So với vốn gốc)</td>
 ${results.map(r => {
 const badge = (results.length > 1 && r.asset.code === bestCodeDd) ? '<span class="best-badge">Êm nhất</span>' : '';
 const isNeg = Number(r.maxDrawdown.toFixed(2)) < 0;
 const valHtml = isNeg
 ? `<span class="neg">${r.maxDrawdown.toFixed(2).replace('.', ',')}%</span>${badge} <span class="sub-note">(Đáy ngày ${formatVnDate(r.maxDrawdownDate)})</span>`
 : `<span class="pos">0,00%</span>${badge} <span class="sub-note">(Luôn xanh, chưa từng âm vốn)</span>`;
 return `<td><span class="m-col-head"><span class="dca-dot" style="background:${r.colorInfo.hex}; margin-right:0;"></span>${r.asset.code}</span><div class="m-col-val">${valHtml}</div></td>`;
 }).join('')}
 </tr>
 <tr>
 <td class="metric-label">Thời gian gồng lỗ lâu nhất</td>
 ${results.map(r => `<td><span class="m-col-head"><span class="dca-dot" style="background:${r.colorInfo.hex}; margin-right:0;"></span>${r.asset.code}</span><div class="m-col-val"><strong>${formatDurationDays(r.maxUnderwaterDays)}</strong></div></td>`).join('')}
 </tr>
 </tbody>
 </table>
 </div>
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

 function renderAllInTable(allInResults, dcaResults, showAllIn = true) {
 const wrap = document.getElementById('dca-allin-wrap');
 if (!wrap) return;
 if (!showAllIn || !allInResults || allInResults.length === 0) {
 wrap.innerHTML = '';
 return;
 }

 const headers = allInResults.map(ai => `
 <th>
 <span class="dca-dot" style="background:${ai.colorInfo.hex};"></span>
 <strong style="font-size:1rem;">${ai.asset.code} (All-in)</strong>
 <span class="sub-note">Vào 100% vốn ngày ${formatVnDate(ai.firstExecDate)}</span>
 </th>
 `).join('');

 wrap.innerHTML = `
 <div class="dca-strategy-block strat-allin">
 <div class="dca-strategy-header">
 <div class="dca-strategy-title">💎 CHIẾN LƯỢC 2: BỎ 100% VỐN TỪ ĐẦU (ALL-IN)</div>
 <div class="dca-strategy-badges">
 <span class="dca-strat-pill">📅 ${formatVnDate(allInResults[0].firstExecDate)} → ${formatVnDate(allInResults[0].effectiveEnd)}</span>
 <span class="dca-strat-pill">💰 Giải ngân 1 lần • Cùng tổng vốn (${allInResults[0].totalSessions} phiên)</span>
 </div>
 </div>
 <div class="compare-table-wrap" style="border-color:#d8b4fe;">
 <table class="compare-table">
 <thead>
 <tr>
 <th style="background:#f3e8ff; width:245px; color:#581c87;">Chỉ tiêu đo lường (All-in)</th>
 ${headers}
 </tr>
 </thead>
 <tbody>
 <tr>
 <td class="metric-label">Tổng vốn bỏ 1 lần từ đầu</td>
 ${allInResults.map(ai => `<td><span class="m-col-head"><span class="dca-dot" style="background:${ai.colorInfo.hex}; margin-right:0;"></span>${ai.asset.code}</span><div class="m-col-val"><strong>${fmt(ai.totalInvested)}</strong> <span class="sub-note">(Khớp ngày ${formatVnDate(ai.firstExecDate)})</span></div></td>`).join('')}
 </tr>
 <tr>
 <td class="metric-label">Giá trị tài sản cuối kỳ (NAV)</td>
 ${allInResults.map((ai, idx) => {
 const dcaRef = dcaResults[idx];
 const diffDca = dcaRef ? (ai.finalValue - dcaRef.finalValue) : 0;
 const dSign = diffDca >= 0 ? '+' : '';
 const dCls = diffDca >= 0 ? 'pos' : 'neg';
 const compareTag = dcaRef ? `<span class="sub-note">So với DCA: <span class="${dCls}">${dSign}${fmt(diffDca)}</span></span>` : '';
 return `<td><span class="m-col-head"><span class="dca-dot" style="background:${ai.colorInfo.hex}; margin-right:0;"></span>${ai.asset.code}</span><div class="m-col-val"><strong style="font-size:1.05rem; color:${ai.colorInfo.hex};">${fmt(ai.finalValue)}</strong>${compareTag}</div></td>`;
 }).join('')}
 </tr>
 <tr>
 <td class="metric-label">Lãi/Lỗ ròng và CAGR (%/năm)</td>
 ${allInResults.map(ai => {
 const cls = ai.netProfit >= 0 ? 'pos' : 'neg';
 const sign = ai.netProfit >= 0 ? '+' : '';
 const xirrStr = ai.xirrPct !== null ? `${sign}${ai.xirrPct.toFixed(2).replace('.', ',')}%/năm` : 'N/A';
 return `<td><span class="m-col-head"><span class="dca-dot" style="background:${ai.colorInfo.hex}; margin-right:0;"></span>${ai.asset.code}</span><div class="m-col-val"><span class="${cls}">${sign}${fmt(ai.netProfit)} (${sign}${ai.roiPct.toFixed(1).replace('.', ',')}%)</span><span class="sub-note">Tăng trưởng kép: <strong>${xirrStr}</strong></span></div></td>`;
 }).join('')}
 </tr>
 <tr>
 <td class="metric-label">Lợi nhuận cao nhất đạt được</td>
 ${allInResults.map(ai => {
 const cls = ai.maxProfit >= 0 ? 'pos' : 'neg';
 const sign = ai.maxProfit >= 0 ? '+' : '';
 return `<td><span class="m-col-head"><span class="dca-dot" style="background:${ai.colorInfo.hex}; margin-right:0;"></span>${ai.asset.code}</span><div class="m-col-val"><span class="${cls}">${sign}${fmt(ai.maxProfit)} (${sign}${ai.maxProfitPct.toFixed(1).replace('.', ',')}%)</span> <span class="sub-note">(Đỉnh ngày ${formatVnDate(ai.maxProfitDate)})</span></div></td>`;
 }).join('')}
 </tr>
 <tr>
 <td class="metric-label">Âm vốn sâu nhất (So với vốn gốc)</td>
 ${allInResults.map(ai => {
 const isNeg = Number(ai.maxDrawdown.toFixed(2)) < 0;
 const valHtml = isNeg
 ? `<span class="neg">${ai.maxDrawdown.toFixed(2).replace('.', ',')}%</span> <span class="sub-note">(Đáy ngày ${formatVnDate(ai.maxDrawdownDate)})</span>`
 : `<span class="pos">0,00%</span> <span class="sub-note">(Luôn xanh, chưa từng âm vốn)</span>`;
 return `<td><span class="m-col-head"><span class="dca-dot" style="background:${ai.colorInfo.hex}; margin-right:0;"></span>${ai.asset.code}</span><div class="m-col-val">${valHtml}</div></td>`;
 }).join('')}
 </tr>
 <tr class="milestone-row">
 <td class="metric-label">Cơ hội chốt lời (${allInResults[0].milestoneStepCount} mốc lãi +10% → +${allInResults[0].milestoneStepCount * 10}%)</td>
 ${allInResults.map(ai => `<td><span class="m-col-head"><span class="dca-dot" style="background:${ai.colorInfo.hex}; margin-right:0;"></span>${ai.asset.code}</span><div class="m-col-val">${renderMilestonePillsHtml(ai.profitMilestones, true)}</div></td>`).join('')}
 </tr>
 <tr class="milestone-row">
 <td class="metric-label">Thời gian chịu lỗ (${allInResults[0].milestoneStepCount} mốc lỗ -10% → -${allInResults[0].milestoneStepCount * 10}%)</td>
 ${allInResults.map(ai => `<td><span class="m-col-head"><span class="dca-dot" style="background:${ai.colorInfo.hex}; margin-right:0;"></span>${ai.asset.code}</span><div class="m-col-val">${renderMilestonePillsHtml(ai.lossMilestones, false)}</div></td>`).join('')}
 </tr>
 </tbody>
 </table>
 </div>
 </div>
 `;
 }

 function renderDcaInsights(results, allInResults, stratOpts, showAllIn = true, periodicAmt = 3000000) {
 const wrap = document.getElementById('dca-insight-wrap');
 if (!wrap || results.length === 0) return;

 const isSingle = results.length === 1;
 const sortedByVal = results.slice().sort((a, b) => b.finalValue - a.finalValue);
 const top = sortedByVal[0];

 // 1. Hiệu suất
 const perfParts = results.map(r => {
 const roiStr = `${r.roiPct >= 0 ? 'lãi +' : 'lỗ '}${r.roiPct.toFixed(1).replace('.', ',')}%`;
 const xirrStr = r.xirrPct !== null
 ? ` (XIRR ${r.xirrPct >= 0 ? '+' : ''}${r.xirrPct.toFixed(2).replace('.', ',')}%/năm)`
 : '';
 return `<strong>${r.asset.code}</strong> ${roiStr}${xirrStr}`;
 });

 const beatBankItems = results.filter(r => r.finalValue >= r.bankFinalValue);
 const loseBankItems = results.filter(r => r.finalValue < r.bankFinalValue);
 let bankCompareSentence = '';

 if (isSingle) {
 const r = results[0];
 const diffBank = r.finalValue - r.bankFinalValue;
 bankCompareSentence = diffBank >= 0
 ? `Vượt gửi tiết kiệm 6%/năm khoảng <strong>${fmtMoneyCompact(diffBank)}</strong>.`
 : `Kém gửi tiết kiệm 6%/năm khoảng <strong>${fmtMoneyCompact(Math.abs(diffBank))}</strong>.`;
 } else if (loseBankItems.length === results.length) {
 const subject = results.length === 2 ? 'Cả hai' : 'Tất cả';
 const details = results.map(r => `${r.asset.code} thiệt ${fmtMoneyCompact(Math.abs(r.finalValue - r.bankFinalValue))}`).join(', ');
 bankCompareSentence = `${subject} đều kém gửi tiết kiệm 6%/năm (${details}).`;
 } else if (beatBankItems.length === results.length) {
 const subject = results.length === 2 ? 'Cả hai' : 'Tất cả';
 const details = results.map(r => `${r.asset.code} vượt ${fmtMoneyCompact(r.finalValue - r.bankFinalValue)}`).join(', ');
 bankCompareSentence = `${subject} đều vượt gửi tiết kiệm 6%/năm (${details}).`;
 } else {
 const details = results.map(r => {
 const d = r.finalValue - r.bankFinalValue;
 return `${r.asset.code} ${d >= 0 ? 'vượt ' + fmtMoneyCompact(d) : 'thiệt ' + fmtMoneyCompact(Math.abs(d))}`;
 }).join(', ');
 bankCompareSentence = `Đối chiếu gửi tiết kiệm 6%/năm: ${details}.`;
 }
 const item1 = `<strong>1. Hiệu suất:</strong> ${perfParts.join(', ')}. ${bankCompareSentence}`;

 // 2. Rủi ro
 let item2 = '';
 if (isSingle) {
 const r = results[0];
 if (Number(r.maxDrawdown.toFixed(2)) === 0) {
 item2 = `<strong>2. Rủi ro:</strong> Mức âm vốn sâu nhất so với tiền gốc đã nạp là <strong>0,0%</strong> — danh mục <strong>chưa từng bị âm vào vốn gốc</strong> trong suốt giai đoạn mô phỏng.`;
 } else {
 const uwText = r.maxUnderwaterDays <= 0
 ? '0 ngày gồng lỗ'
 : `${Math.round(r.maxUnderwaterDays)} ngày gồng lỗ`;
 item2 = `<strong>2. Rủi ro:</strong> Mức âm vốn sâu nhất so với tiền gốc đã nạp đạt <strong>${r.maxDrawdown.toFixed(1).replace('.', ',')}%</strong> (đáy ngày ${formatVnDate(r.maxDrawdownDate)}) với <strong>${uwText}</strong>.`;
 }
 } else {
 const ddValues = results.map(r => r.maxDrawdown);
 const allNeverNegative = ddValues.every(v => Number(v.toFixed(2)) === 0);
 if (allNeverNegative) {
 item2 = `<strong>2. Rủi ro:</strong> Mức âm vốn sâu nhất so với tiền gốc đã nạp của các kênh đều ở mức <strong>0,0%</strong> — <strong>chưa từng bị âm vào vốn gốc</strong> trong suốt chu kỳ này.`;
 } else {
 const maxSpread = Math.max(...ddValues) - Math.min(...ddValues);
 const avgDd = ddValues.reduce((s, v) => s + v, 0) / ddValues.length;
 const sortedByRecovery = results.slice().sort((a, b) => {
 if (a.maxUnderwaterDays !== b.maxUnderwaterDays) return a.maxUnderwaterDays - b.maxUnderwaterDays;
 return b.maxDrawdown - a.maxDrawdown;
 });
 const fastest = sortedByRecovery[0];

 if (maxSpread <= 1.5) {
 const uwParts = results.map(r => Number(r.maxDrawdown.toFixed(2)) === 0
 ? `${r.asset.code} chưa từng bị âm vào vốn gốc`
 : `${r.asset.code} mất ${Math.round(r.maxUnderwaterDays)} ngày gồng lỗ`).join(', ');
 item2 = `<strong>2. Rủi ro:</strong> Mức âm vốn sâu nhất so với tiền gốc đã nạp tương đương nhau (~<strong>${avgDd.toFixed(1).replace('.', ',')}%</strong>), nhưng ${uwParts}. <strong>${fastest.asset.code}</strong> giữ vốn ổn định và phục hồi nhanh hơn.`;
 } else {
 const ddParts = results.map(r => Number(r.maxDrawdown.toFixed(2)) === 0
 ? `${r.asset.code} 0,0% (chưa từng bị âm vào vốn gốc)`
 : `${r.asset.code} ${r.maxDrawdown.toFixed(1).replace('.', ',')}% (${Math.round(r.maxUnderwaterDays)} ngày gồng lỗ)`).join(', ');
 item2 = `<strong>2. Rủi ro:</strong> Mức âm vốn sâu nhất so với tiền gốc đã nạp lần lượt là ${ddParts}. <strong>${fastest.asset.code}</strong> giữ vốn êm và phục hồi nhanh hơn.`;
 }
 }
 }

 // 3. Tâm lý
 const worstDd = Math.min(...results.map(r => r.maxDrawdown));
 const worstDdStr = Number(worstDd.toFixed(2)) === 0 ? '0,0%' : `${worstDd.toFixed(1).replace('.', ',')}%`;
 const totalDipTriggers = results.reduce((s, r) => s + (r.dipTriggerCount || 0), 0);
 const smartDipNote = (stratOpts.strategy === 'smart_dip' && totalDipTriggers > 0)
 ? `Smart DCA đã kích hoạt <strong>${totalDipTriggers} lần bơm thêm vốn bắt đáy</strong> ngay vùng chiết khấu; `
 : '';
 const item3 = Number(worstDd.toFixed(2)) === 0
 ? `<strong>3. Tâm lý:</strong> Danh mục chưa từng rơi vào vùng âm vốn sâu nhất, giúp nhà đầu tư tránh áp lực tâm lý bán tháo. ${smartDipNote}DCA giúp mua đều CCQ theo kỷ luật, nhưng vẫn cần tầm nhìn 3–5 năm để chu kỳ doanh nghiệp phản ánh vào NAV.`
 : `<strong>3. Tâm lý:</strong> Nếu bán tháo tại vùng âm vốn sâu nhất <strong>${worstDdStr}</strong>, nhà đầu tư biến biên độ âm vốn tạm thời thành lỗ thật. ${smartDipNote}DCA giúp mua được CCQ dưới giá vốn, nhưng cần kỷ luật 3–5 năm để chu kỳ doanh nghiệp phản ánh vào NAV.`;

 // 4. DCA vs All-in (luôn giữ mục 4 kể cả khi tắt All-in hoặc tiền định kỳ = 0)
 let item4 = '';
 if (periodicAmt <= 0) {
 item4 = `<strong>4. DCA vs All-in:</strong> Bạn đang đặt tiền nạp định kỳ = 0 đ nên kịch bản hiện tại chính là bỏ 100% vốn từ đầu (All-in). Hãy nhập thêm tiền nạp mỗi kỳ để đối chiếu hiệu quả giữa chia nhỏ vốn DCA và giải ngân 1 lần.`;
 } else if (!showAllIn || !allInResults || allInResults.length === 0) {
 item4 = `<strong>4. DCA vs All-in:</strong> Đang tắt chế độ đối chiếu All-in. Bật lại ô <em>"So sánh với Bỏ 100% vốn từ đầu (All-in)"</em> ở Bước 2 để xem chênh lệch nếu giải ngân 100% vốn ngay ngày đầu.`;
 } else {
 const allPositive = allInResults.every(ai => ai.roiPct >= 0);
 const allNegative = allInResults.every(ai => ai.roiPct < 0);
 const statusWord = allPositive ? 'có lãi' : (allNegative ? 'tạm lỗ' : 'đạt hiệu suất');
 const aiDetailList = allInResults.map(ai => `${ai.asset.code} ${ai.roiPct >= 0 ? '+' : ''}${ai.roiPct.toFixed(1).replace('.', ',')}%`).join(', ');

 let aiBeatCount = 0;
 allInResults.forEach(ai => {
 const dcaMatch = results.find(r => r.asset.code === ai.asset.code) || results[0];
 if (dcaMatch && ai.finalValue > dcaMatch.finalValue) aiBeatCount++;
 });

 if (aiBeatCount > allInResults.length / 2) {
 item4 = `<strong>4. DCA vs All-in:</strong> All-in từ đầu ${statusWord} (${aiDetailList}) vì thị trường tăng sau giải ngân đầu, nhưng đây là kết quả một chu kỳ, không phải quy luật. DCA vẫn là công cụ kiểm soát rủi ro tâm lý tốt hơn.`;
 } else {
 item4 = `<strong>4. DCA vs All-in:</strong> All-in từ đầu ${statusWord} (${aiDetailList}), thấp hơn phương pháp DCA do thị trường có nhịp điều chỉnh sau điểm vào vốn đầu tiên. Chia nhỏ vốn theo DCA giúp hạ giá vốn bình quân và kiểm soát rủi ro tâm lý tốt hơn.`;
 }
 }

 // 5. Hàm ý
 const ddRefStr = Number(worstDd.toFixed(0)) === 0 ? '0%' : `${worstDd.toFixed(0)}%`;
 const item5 = dcaMode === 'portfolio'
 ? `<strong>5. Hàm ý:</strong> Mục tiêu dưới 3 năm → cân nhắc tăng tỷ trọng trái phiếu/tiết kiệm. Mục tiêu 3–5 năm → tiếp tục DCA và tái cân bằng định kỳ, chấp nhận biên độ âm vốn tạm thời <strong>${ddRefStr}</strong>. Muốn giảm thêm độ rung lắc → nâng tỷ trọng quỹ trái phiếu lên 30–50%.`
 : `<strong>5. Hàm ý:</strong> Mục tiêu dưới 3 năm → cân nhắc trái phiếu/tiết kiệm. Mục tiêu 3–5 năm → tiếp tục DCA, chấp nhận biên độ âm vốn tạm thời <strong>${ddRefStr}</strong>. Muốn thu hẹp vùng âm vốn sâu nhất → phân bổ thêm 20–30% trái phiếu.`;

 // Kết luận nhanh
 let conclusion = '';
 if (isSingle) {
 const r = results[0];
 const bankStatus = r.finalValue >= r.bankFinalValue ? 'vượt tiết kiệm 6%/năm' : 'chưa vượt tiết kiệm 6%/năm';
 conclusion = `<strong>Kết luận nhanh:</strong> <strong>${r.asset.code}</strong> ${r.netProfit >= 0 ? 'đạt lợi nhuận dương' : 'đang tạm lỗ'} trong giai đoạn này nhưng ${bankStatus}. Quỹ cổ phiếu chỉ nên là một phần trong danh mục dài hạn.`;
 } else {
 const second = sortedByVal[1];
 let bankSummary = '';
 if (loseBankItems.length === results.length) {
 bankSummary = results.length === 2 ? 'nhưng cả hai chưa vượt tiết kiệm' : 'nhưng chưa kênh nào vượt tiết kiệm';
 } else if (beatBankItems.length === results.length) {
 bankSummary = results.length === 2 ? 'và cả hai đều vượt tiết kiệm' : 'và tất cả đều vượt tiết kiệm';
 } else {
 bankSummary = `trong đó ${beatBankItems.map(r => r.asset.code).join(', ')} vượt tiết kiệm`;
 }
 const vsTarget = results.length === 2 ? second.asset.code : 'các kênh còn lại';
 conclusion = `<strong>Kết luận nhanh:</strong> <strong>${top.asset.code}</strong> vượt ${vsTarget} trong giai đoạn này, ${bankSummary}. Quỹ cổ phiếu chỉ nên là một phần trong danh mục dài hạn.`;
 }

 wrap.innerHTML = `
 <div class="dca-insight-box">
 <div class="dca-insight-title">💡 Chẩn đoán & Bài học Thực chiến (Open Mindset)</div>
 <ul class="dca-insight-list">
 <li>${item1}</li>
 <li>${item2}</li>
 <li>${item3}</li>
 <li>${item4}</li>
 <li>${item5}</li>
 </ul>
 <div class="dca-insight-conclusion">${conclusion}</div>
 </div>
 `;
 }

 function renderDcaCharts(results, allInResults = [], showAllIn = true) {
 if (typeof Chart === 'undefined') return;
 const canvasMain = document.getElementById('dcaHistoryChart');
 const canvasDd = document.getElementById('dcaDrawdownChart');
 if (!canvasMain || !canvasDd) return;

 const showBank = document.getElementById('dca-show-bank')?.checked;

 const dateSet = new Set();
 results.forEach(r => {
 r.valMap.forEach((_, d) => dateSet.add(d));
 });

    const allDates = Array.from(dateSet).sort();

 const labels = allDates.map(d => formatVnDate(d));

 function getLatestFromMap(mapObj, dStr) {
 if (mapObj.has(dStr)) return mapObj.get(dStr);
 let lastVal = null;
 for (const [k, v] of mapObj.entries()) {
 if (k <= dStr) lastVal = v;
 else break;
 }
 return lastVal;
 }

    const mainDatasets = results.map(r => {
      const data = allDates.map(d => getLatestFromMap(r.valMap, d) ?? 0);
      const dipDates = new Set(
        (r.transactions || [])
          .filter(tx => tx.note && tx.note.includes('Bắt đáy'))
          .map(tx => tx.execDate)
      );
      const hasDip = dipDates.size > 0;
      const baseRadius = allDates.length <= 36 ? 3 : 0;
      return {
        label: `${r.asset.code} (DCA)`,
        data,
        _dipDates: dipDates,
        borderColor: r.colorInfo.hex,
        backgroundColor: r.colorInfo.bg,
        borderWidth: 2.5,
        fill: results.length === 1,
        tension: 0.18,
        pointRadius: hasDip ? allDates.map(d => dipDates.has(d) ? 6 : baseRadius) : baseRadius,
        pointStyle: hasDip ? allDates.map(d => dipDates.has(d) ? 'triangle' : 'circle') : 'circle',
        pointBackgroundColor: hasDip ? allDates.map(d => dipDates.has(d) ? '#ef4444' : r.colorInfo.hex) : r.colorInfo.hex,
        pointBorderColor: hasDip ? allDates.map(d => dipDates.has(d) ? '#ffffff' : r.colorInfo.hex) : r.colorInfo.hex,
        pointBorderWidth: hasDip ? 1.5 : 1,
        pointHoverRadius: 6
      };
    });

 if (showAllIn && allInResults && allInResults.length > 0) {
 allInResults.forEach(ai => {
 const aiData = allDates.map(d => getLatestFromMap(ai.valMap, d) ?? 0);
 mainDatasets.push({
 label: `Bỏ 100% vốn từ đầu (${ai.asset.code})`,
 data: aiData,
 borderColor: ai.colorInfo.hex,
 backgroundColor: 'transparent',
 borderWidth: 2.1,
 borderDash: [7, 4],
 fill: false,
 tension: 0.18,
 pointRadius: 0,
 pointHoverRadius: 5
 });
 });
 }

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
 label: sameCapital ? 'Tổng vốn gốc đã góp' : `Tổng vốn gốc (${baseRef.asset.code})`,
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
              const dStr = allDates[context.dataIndex];
              const isDipPt = context.dataset._dipDates && context.dataset._dipDates.has(dStr);
              const dipTag = isDipPt ? ' [⚡ Bắt đáy Smart DCA]' : '';
              return ' ' + context.dataset.label + ': ' + fmt(context.parsed.y) + dipTag;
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

 const ddDatasets = results.map(r => {
 const data = allDates.map(d => getLatestFromMap(r.ddMap, d) ?? 0);
 return {
 label: `Mức âm vốn ${r.asset.code} (%)`,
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

 function exportBacktestChartPng(chartKind) {
 if (typeof Chart === 'undefined') {
 showFsipToast('Thư viện biểu đồ chưa sẵn sàng, vui lòng thử lại.');
 return;
 }
 const sourceChart = chartKind === 'drawdown' ? dcaDrawdownChartInstance : dcaChartInstance;
 const results = window._lastDcaResults || [];
 const meta = window._lastDcaMeta || {};
 if (!sourceChart || results.length === 0) {
 showFsipToast('Chưa có dữ liệu biểu đồ để xuất ảnh.');
 return;
 }

 const W = 1360;
 const kpiLineHeight = 22;
 const subLineHeight = 22;
 const exportCanvas = document.createElement('canvas');
 exportCanvas.width = W;
 const measureCtx = exportCanvas.getContext('2d');
 const wrapFn = typeof wrapCanvasLines === 'function' ? wrapCanvasLines : ((c, t) => [String(t || '')]);

 const stratMap = {
 standard: 'DCA Đều đặn',
 smart_dip: `Smart DCA (Bắt đáy -${meta.stratOpts?.dipThreshold || 15}%)`,
 step_up: `Step-up DCA (+${meta.stratOpts?.stepUpPct || 10}%/năm)`
 };
 const mainTitle = chartKind === 'drawdown'
 ? 'BIỂU ĐỒ MỨC ÂM SO VỚI VỐN GỐC ĐÃ NẠP (%)'
 : 'BIỂU ĐỒ BACKTEST HIỆU QUẢ TÍCH SẢN LỊCH SỬ (VNĐ)';
 const codesText = results.map(r => r.asset.code).join(', ');
 const subTitle = `Giai đoạn: ${formatVnDate(meta.appliedStartStr)} → ${formatVnDate(results[0].effectiveEnd)}   •   Kỷ luật: ${stratMap[meta.stratOpts?.strategy || 'standard']}   •   Danh mục: ${codesText}`;

 measureCtx.font = "700 26px 'Be Vietnam Pro', sans-serif";
 const titleLines = wrapFn(measureCtx, mainTitle, W - 300);
 const titleBlockH = titleLines.length * 32;

 measureCtx.font = "500 16px 'Be Vietnam Pro', sans-serif";
 const subLines = wrapFn(measureCtx, subTitle, W - 300);
 const subBlockH = subLines.length * subLineHeight;

 const headerBottomY = Math.max(88, 56 + titleBlockH - 26 + 8 + subBlockH);
 const chartTopY = headerBottomY + 14;
 const chartW = 1272;
 const chartH = 530;

 measureCtx.font = "600 13.5px 'Be Vietnam Pro', sans-serif";
 const wrappedKpis = results.map(item => {
 const sign = item.netProfit >= 0 ? '+' : '';
 const maxSign = item.maxProfit >= 0 ? '+' : '';
 const xirrTxt = item.xirrPct !== null ? `${sign}${item.xirrPct.toFixed(1).replace('.', ',')}%/năm` : 'N/A';
 const ddKpiTxt = Number(item.maxDrawdown.toFixed(2)) === 0
 ? '0,0% (chưa từng âm vốn)'
 : `${item.maxDrawdown.toFixed(1).replace('.', ',')}%`;
 const kpiLine = `${item.asset.code}: Vốn góp ${fmt(item.totalInvested)}  |  Tài sản cuối ${fmt(item.finalValue)} (${sign}${item.roiPct.toFixed(1).replace('.', ',')}%, XIRR ${xirrTxt})  |  Lợi nhuận cao nhất: ${maxSign}${fmt(item.maxProfit)} (${maxSign}${item.maxProfitPct.toFixed(1).replace('.', ',')}%)  |  Âm vốn sâu nhất: ${ddKpiTxt}`;
 return {
 color: item.colorInfo ? item.colorInfo.hex : '#0f172a',
 lines: wrapFn(measureCtx, kpiLine, W - 140)
 };
 });

 const totalKpiLines = wrappedKpis.reduce((sum, item) => sum + item.lines.length, 0);
 const footerTopY = chartTopY + chartH + 16;
 const footerBoxH = 50 + totalKpiLines * kpiLineHeight + Math.max(0, wrappedKpis.length - 1) * 4;
 const H = footerTopY + footerBoxH + 30;
 exportCanvas.height = H;
 const ctx = exportCanvas.getContext('2d');

 ctx.fillStyle = '#ffffff';
 ctx.fillRect(0, 0, W, H);
 ctx.fillStyle = '#0f172a';
 ctx.fillRect(0, 0, W, 10);
 ctx.fillStyle = '#d97706';
 ctx.fillRect(0, 10, W, 4);

 ctx.fillStyle = '#0f172a';
 ctx.font = "700 26px 'Be Vietnam Pro', sans-serif";
 titleLines.forEach((line, idx) => {
 ctx.fillText(line, 44, 56 + idx * 32);
 });

 ctx.fillStyle = '#475569';
 ctx.font = "500 16px 'Be Vietnam Pro', sans-serif";
 const subStartY = 56 + (titleLines.length - 1) * 32 + 30;
 subLines.forEach((line, idx) => {
 ctx.fillText(line, 44, subStartY + idx * subLineHeight);
 });

 ctx.fillStyle = '#fef3c7';
 ctx.beginPath();
 if (ctx.roundRect) {
 ctx.roundRect(W - 235, 30, 191, 44, 10);
 } else {
 ctx.rect(W - 235, 30, 191, 44);
 }
 ctx.fill();
 ctx.strokeStyle = '#fcd34d';
 ctx.lineWidth = 1.5;
 ctx.stroke();
 ctx.fillStyle = '#92400e';
 ctx.font = "700 18px 'Be Vietnam Pro', sans-serif";
 ctx.textAlign = 'center';
 ctx.fillText('FSIP365.com', W - 139, 58);
 ctx.textAlign = 'left';

 const tmpCanvas = document.createElement('canvas');
 tmpCanvas.width = chartW;
 tmpCanvas.height = chartH;
 const tmpCtx = tmpCanvas.getContext('2d');

    const clonedDatasets = sourceChart.data.datasets.map(ds => ({
      ...ds,
      data: Array.isArray(ds.data) ? ds.data.slice() : ds.data,
      pointRadius: Array.isArray(ds.pointRadius) ? ds.pointRadius.slice() : ds.pointRadius,
      pointStyle: Array.isArray(ds.pointStyle) ? ds.pointStyle.slice() : ds.pointStyle,
      pointBackgroundColor: Array.isArray(ds.pointBackgroundColor) ? ds.pointBackgroundColor.slice() : ds.pointBackgroundColor,
      pointBorderColor: Array.isArray(ds.pointBorderColor) ? ds.pointBorderColor.slice() : ds.pointBorderColor
    }));

 const centerWatermarkPlugin = {
 id: 'fsipCenterWatermark',
 afterDatasetsDraw(chart) {
 const { ctx: c, chartArea } = chart;
 if (!chartArea) return;
 const cx = (chartArea.left + chartArea.right) / 2;
 const cy = (chartArea.top + chartArea.bottom) / 2;
 const areaW = chartArea.right - chartArea.left;
 const areaH = chartArea.bottom - chartArea.top;

 const baseMainFont = 232;
 const baseSubFont = 72;
 const baseMainY = -40;
 const baseSubY = 112;

 c.save();
 c.font = `700 ${baseMainFont}px 'Be Vietnam Pro', sans-serif`;
 const mainWidth = c.measureText('fsip365.com').width;
 c.font = `600 ${baseSubFont}px 'Be Vietnam Pro', sans-serif`;
 const subWidth = c.measureText('Open Mindset • Dữ liệu lịch sử thực tế').width;

 const maxAllowedW = areaW * 0.94;
 const scaleW = Math.min(1, maxAllowedW / Math.max(mainWidth, subWidth, 1));
 const scaleH = Math.min(1, (areaH * 0.88) / 280);
 const scale = Math.min(scaleW, scaleH);

 const mainFontSize = Math.max(24, Math.round(baseMainFont * scale));
 const subFontSize = Math.max(10, Math.round(baseSubFont * scale));
 const mainOffsetY = Math.round(baseMainY * scale);
 const subOffsetY = Math.round(baseSubY * scale);

 c.translate(cx, cy);
 c.textAlign = 'center';
 c.textBaseline = 'middle';
 c.font = `700 ${mainFontSize}px 'Be Vietnam Pro', sans-serif`;
 c.fillStyle = 'rgba(15, 23, 42, 0.075)';
 c.fillText('fsip365.com', 0, mainOffsetY);
 c.font = `600 ${subFontSize}px 'Be Vietnam Pro', sans-serif`;
 c.fillStyle = 'rgba(15, 23, 42, 0.06)';
 c.fillText('Open Mindset • Dữ liệu lịch sử thực tế', 0, subOffsetY);
 c.restore();
 }
 };

 const isDd = chartKind === 'drawdown';
 const tmpChart = new Chart(tmpCtx, {
 type: 'line',
 data: {
 labels: sourceChart.data.labels.slice(),
 datasets: clonedDatasets
 },
 options: {
 responsive: false,
 animation: false,
 devicePixelRatio: 1,
 plugins: {
 legend: {
 position: 'top',
 labels: {
 font: { family: "'Be Vietnam Pro', sans-serif", size: 13, weight: '600' },
 usePointStyle: true,
 padding: 16
 }
 },
 tooltip: { enabled: false }
 },
 scales: {
 x: {
 grid: { display: false },
 ticks: { maxTicksLimit: 10, font: { family: "'Be Vietnam Pro', sans-serif", size: 12 } }
 },
 y: {
 beginAtZero: !isDd,
 max: isDd ? 0 : undefined,
 grid: { color: '#e2e8f0' },
 ticks: {
 font: { family: "'Be Vietnam Pro', sans-serif", size: 12 },
 callback: function(value) {
 return isDd ? (value + '%') : fmtShort(value);
 }
 }
 }
 }
 },
 plugins: [centerWatermarkPlugin]
 });

 ctx.drawImage(tmpCanvas, 44, chartTopY);
 tmpChart.destroy();

 ctx.fillStyle = '#f8fafc';
 ctx.fillRect(44, footerTopY, W - 88, footerBoxH);
 ctx.strokeStyle = '#e2e8f0';
 ctx.lineWidth = 1;
 ctx.strokeRect(44, footerTopY, W - 88, footerBoxH);

 let curY = footerTopY + 28;
 wrappedKpis.forEach(item => {
 ctx.fillStyle = item.color;
 ctx.beginPath();
 ctx.arc(64, curY - 5, 4.5, 0, Math.PI * 2);
 ctx.fill();

 ctx.fillStyle = '#0f172a';
 ctx.font = "600 13.5px 'Be Vietnam Pro', sans-serif";
 item.lines.forEach(line => {
 ctx.fillText(line, 76, curY);
 curY += kpiLineHeight;
 });
 curY += 4;
 });

 const sourceY = curY + 4;
 ctx.fillStyle = '#64748b';
 ctx.font = "500 13px 'Be Vietnam Pro', sans-serif";
 ctx.fillText('Nguồn công cụ & dữ liệu lịch sử: https://fsip365.com — Dự án Giáo dục Tài chính Cá nhân Open Mindset', 60, sourceY);

 const fileTag = chartKind === 'drawdown' ? 'tang2-am-von' : 'tang1-tang-truong';
 const cleanCodes = results.map(r => r.asset.code.toLowerCase()).join('-');
 const fileName = `fsip365-backtest-${fileTag}-${cleanCodes}.png`;

 exportCanvas.toBlob(blob => {
 if (!blob) return;
 const url = URL.createObjectURL(blob);
 const link = document.createElement('a');
 link.href = url;
 link.download = fileName;
 document.body.appendChild(link);
 link.click();
 document.body.removeChild(link);
 setTimeout(() => URL.revokeObjectURL(url), 1500);
 showFsipToast(`📸 Đã tải ảnh ${fileName} (chuẩn PC, có watermark fsip365.com)!`);
 }, 'image/png');
 }

  function renderDcaLog(results) {
    const logWrap = document.getElementById('dca-log-wrap');
    if (!logWrap) return;

    const dateSet = new Set();
    results.forEach(r => r.transactions.forEach(tx => dateSet.add(tx.execDate)));
    const allExecDatesDesc = Array.from(dateSet).sort((a, b) => b.localeCompare(a));

    const rowsHtml = allExecDatesDesc.map((dStr, idx) => {
      const periodNum = allExecDatesDesc.length - idx;
      let hasBonus = false;
      const noteTags = [];

      const assetCols = results.map(r => {
        const dayTxs = r.transactions.filter(t => t.execDate === dStr);
        if (dayTxs.length === 0) {
          return `<td>—</td><td>—</td>`;
        }
        let dayAmt = 0;
        let dayUnits = 0;
        dayTxs.forEach(t => {
          dayAmt += t.amount;
          dayUnits += t.unitsBought;
          if (t.note && t.note.includes('Bắt đáy')) hasBonus = true;
          if (t.note) {
            const prefix = results.length > 1 ? `[${r.asset.code}] ` : '';
            const fullTag = prefix + t.note;
            if (!noteTags.includes(fullTag)) noteTags.push(fullTag);
          }
        });
        const lastTx = dayTxs[dayTxs.length - 1];
        const priceText = r.isPortfolio
          ? `Chỉ số ${Number(lastTx.price).toFixed(1)}`
          : `${Number(lastTx.price).toLocaleString('vi-VN', { maximumFractionDigits: 2 })} (${dayUnits.toFixed(2)} đv)`;

        return `
          <td><strong>${fmt(dayAmt)}</strong><span class="sub-note">${priceText}</span></td>
          <td><strong>${fmt(lastTx.marketValue)}</strong></td>
        `;
      }).join('');

      const rowStyle = hasBonus ? 'background:#fffbeb;' : '';
      const noteHtml = noteTags.join(' • ');

      return `
        <tr style="${rowStyle}">
          <td><strong>Lần ${periodNum}</strong><span class="sub-note">${noteHtml}</span></td>
          <td>${formatVnDate(dStr)}</td>
          ${assetCols}
        </tr>
      `;
    }).join('');

    const assetHeaders = results.map(r => `<th>Nạp & Giá khớp ${r.asset.code}</th><th>Giá trị ${r.asset.code}</th>`).join('');

    logWrap.innerHTML = `
      <div class="table-wrap" style="max-height:360px; border:1px solid var(--border); border-radius:10px;">
        <table style="min-width:640px;">
          <thead>
            <tr>
              <th>Lần nạp</th>
              <th>Ngày khớp</th>
              ${assetHeaders}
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
 if (wrap) wrap.classList.toggle('open', dcaLogOpen);
 if (btn) {
 btn.innerText = dcaLogOpen
 ? '📋 Thu gọn nhật ký từng kỳ giải ngân ↑'
 : '📋 Xem chi tiết nhật ký từng kỳ giải ngân ↓';
 }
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
 p.set('init', document.getElementById('dca-initial')?.value || '0');
 p.set('pmt', document.getElementById('dca-periodic')?.value || '3000000');
 const strat = document.getElementById('dca-strategy')?.value || 'standard';
 p.set('strat', strat);
 if (strat === 'smart_dip') {
 p.set('dipTh', document.getElementById('dca-dip-threshold')?.value || '15');
 p.set('dipMult', document.getElementById('dca-dip-mult')?.value || '1');
 p.set('dipMax', document.getElementById('dca-dip-max')?.value || '5');
 } else if (strat === 'step_up') {
 p.set('stepPct', document.getElementById('dca-stepup-pct')?.value || '10');
 }
 p.set('freq', document.getElementById('dca-freq')?.value || 'monthly');
 p.set('day', document.getElementById('dca-day')?.value || '10');
 p.set('start', document.getElementById('dca-start')?.value || '');
 p.set('end', document.getElementById('dca-end')?.value || '');
 p.set('sync', document.getElementById('dca-sync-start')?.checked ? '1' : '0');
 p.set('bank', document.getElementById('dca-show-bank')?.checked ? '1' : '0');
 p.set('allin', document.getElementById('dca-show-allin')?.checked ? '1' : '0');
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
 const allInResults = window._lastAllInResults || [];
 const showAllIn = Boolean(window._lastShowAllIn);
 if (!results || results.length === 0) return;

 const lines = [
 `📊 KẾT QUẢ BACKTEST LỊCH SỬ THỰC TẾ — FSIP365.com`,
 `📅 Giai đoạn: ${formatVnDate(meta.appliedStartStr)} → ${formatVnDate(results[0].effectiveEnd)}`
 ];
 results.forEach((r, idx) => {
 const sign = r.netProfit >= 0 ? '+' : '';
 const maxSign = r.maxProfit >= 0 ? '+' : '';
 const xirrStr = r.xirrPct !== null ? `${sign}${r.xirrPct.toFixed(1).replace('.', ',')}%/năm` : 'N/A';
 const diffBank = r.finalValue - r.bankFinalValue;
 const bSign = diffBank >= 0 ? '+' : '';
 const ddSummaryTxt = Number(r.maxDrawdown.toFixed(2)) === 0
 ? '0,0% (chưa từng âm vốn)'
 : `${r.maxDrawdown.toFixed(1).replace('.', ',')}%`;
 let line = `• ${r.asset.code} (DCA): Vốn nạp ${fmt(r.totalInvested)} ➔ Giá trị cuối ${fmt(r.finalValue)} (${sign}${r.roiPct.toFixed(1).replace('.', ',')}%, XIRR ${xirrStr}) | Lợi nhuận cao nhất: ${maxSign}${fmt(r.maxProfit)} | So với tiết kiệm 6%: ${bSign}${fmt(diffBank)} | Âm vốn sâu nhất: ${ddSummaryTxt}`;
 if (showAllIn && allInResults[idx]) {
 const ai = allInResults[idx];
 const aiSign = ai.netProfit >= 0 ? '+' : '';
 line += ` | All-in 100% từ đầu: ${fmt(ai.finalValue)} (${aiSign}${ai.roiPct.toFixed(1).replace('.', ',')}%)`;
 }
 lines.push(line);
 });
 lines.push(`👉 Tự chạy thử miễn phí tại: https://fsip365.com/#gia-lap-dca`);
 copyTextToClipboard(lines.join('\n'), '📋 Đã copy tóm tắt kết quả! Bạn có thể dán ngay vào Zalo hoặc Facebook.');
 }

 function applyUrlParamsIfAny() {
 const params = new URLSearchParams(window.location.search);
 if (!params.has('assets')) return false;

 const rawAssets = (params.get('assets') || '').split(',').map(s => s.trim().toUpperCase()).filter(c => histData.assets[c]);
 if (rawAssets.length === 0) return false;

 isViewingSharedLink = true;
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
 if (params.has('allin') && document.getElementById('dca-show-allin')) document.getElementById('dca-show-allin').checked = params.get('allin') === '1';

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
 isViewingSharedLink = false;
 dcaSelectedCodes = [code];
 syncDefaultWeights();
 renderDcaSelectedChips();
 renderDcaAssetPool();
 setDcaMode('compare');
 document.getElementById('gia-lap-dca')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
 showFsipToast(`🧪 Đã nạp quỹ ${code} lên Phòng Backtest lịch sử!`);
 }

 function backtestComparedFunds() {
 const valid = selectedCodes.filter(c => histData.assets[c]).slice(0, 3);
 if (valid.length === 0) {
 showFsipToast('Các quỹ đang chọn chưa có chuỗi lịch sử dài hạn để Backtest.');
 return;
 }
 isViewingSharedLink = false;
 dcaSelectedCodes = valid;
 syncDefaultWeights();
 renderDcaSelectedChips();
 renderDcaAssetPool();
 setDcaMode('compare');
 document.getElementById('gia-lap-dca')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
 showFsipToast(`🧪 Đã chuyển nhóm ${valid.join(', ')} lên Backtest đối chiếu!`);
 }

 /* --- La bàn Phân bổ Danh mục (Trắc nghiệm 4 câu từng bước + Giải thích logic) --- */
 const COMPASS_QUESTIONS = [
 {
 id: 'q1',
 shortLabel: 'Thời gian',
 title: '1. Bạn dự định nắm giữ khoản tích sản này trong bao lâu?',
 options: [
 {
 label: 'Dưới 2 năm (cần dùng tiền sớm)',
 score: 1,
 reason: 'Thời gian nắm giữ dưới 2 năm khá ngắn, cần ưu tiên quỹ trái phiếu để giảm thiểu rủi ro thị trường điều chỉnh đúng thời điểm cần rút vốn.'
 },
 {
 label: 'Từ 2 – 5 năm (mục tiêu trung hạn)',
 score: 2,
 reason: 'Tầm nhìn 2–5 năm đủ cho một chu kỳ trung hạn, cho phép kết hợp tăng trưởng từ cổ phiếu đi kèm lớp đệm trái phiếu ổn định.'
 },
 {
 label: 'Trên 5 năm (tích sản dài hạn / hưu trí)',
 score: 3,
 reason: 'Thời gian nắm giữ trên 5 năm giúp hóa giải biến động ngắn hạn, phát huy tối đa sức mạnh lãi kép của quỹ cổ phiếu.'
 }
 ]
 },
 {
 id: 'q2',
 shortLabel: 'Tâm lý -20%',
 title: '2. Nếu thị trường giảm và tài khoản tạm lỗ 20%, bạn sẽ làm gì?',
 options: [
 {
 label: 'Lo lắng mất ngủ, muốn rút tiền ra ngay',
 score: 1,
 reason: 'Bạn ưu tiên sự an tâm và dễ áp lực khi tài khoản biến động mạnh, do đó danh mục cần tỷ trọng phòng thủ cao để giữ tâm lý vững vàng.'
 },
 {
 label: 'Hơi sốt ruột nhưng vẫn giữ nguyên kỷ luật',
 score: 2,
 reason: 'Bạn duy trì được kỷ luật đầu tư khi thị trường điều chỉnh, phù hợp với danh mục cân bằng có tái cân bằng định kỳ.'
 },
 {
 label: 'Bình tĩnh nạp thêm tiền để mua giá rẻ',
 score: 3,
 reason: 'Khả năng chịu biến động tốt và tận dụng nhịp giảm để gom thêm chứng chỉ quỹ giá chiết khấu giúp bạn tối ưu tỷ trọng cổ phiếu cao.'
 }
 ]
 },
 {
 id: 'q3',
 shortLabel: 'Quỹ dự phòng',
 title: '3. Quỹ dự phòng khẩn cấp của bạn đã sẵn sàng cho 3–6 tháng chi tiêu chưa?',
 options: [
 {
 label: 'Chưa có quỹ dự phòng riêng',
 score: 1,
 reason: 'Chưa có quỹ dự phòng khẩn cấp nên cần giữ tỷ trọng trái phiếu thanh khoản cao, tránh phải bán cắt lỗ cổ phiếu khi phát sinh chi tiêu đột xuất.'
 },
 {
 label: 'Đã có quỹ dự phòng cơ bản',
 score: 2,
 reason: 'Đã có quỹ dự phòng cơ bản giúp bạn yên tâm tích sản trung – dài hạn mà không bị áp lực rút vốn giữa chừng.'
 },
 {
 label: 'Thu nhập ổn định + dư quỹ dự phòng',
 score: 3,
 reason: 'Nền tảng quỹ dự phòng vững vàng cùng dòng tiền ổn định tạo bệ đỡ an toàn để danh mục tập trung tăng trưởng.'
 }
 ]
 },
 {
 id: 'q4',
 shortLabel: 'Mục tiêu',
 title: '4. Mục tiêu ưu tiên nhất của bạn khi đầu tư là gì?',
 options: [
 {
 label: 'Bảo toàn vốn, thắng lãi tiết kiệm nhẹ',
 score: 1,
 reason: 'Mục tiêu bảo toàn vốn và vượt lãi suất tiết kiệm nhẹ tương ứng với cấu trúc thận trọng, thiên về quỹ trái phiếu.'
 },
 {
 label: 'Cân bằng giữa tăng trưởng & độ êm ái',
 score: 2,
 reason: 'Mục tiêu hài hòa giữa tăng trưởng tài sản và độ êm ái phù hợp với tỷ trọng kết hợp công – thủ.'
 },
 {
 label: 'Tối đa hóa tăng trưởng tài sản dài hạn',
 score: 3,
 reason: 'Mục tiêu tối đa hóa tài sản dài hạn đòi hỏi tỷ trọng quỹ cổ phiếu chủ đạo làm động cơ tăng trưởng chính.'
 }
 ]
 }
 ];

    let compassAnswers = { q1: null, q2: null, q3: null, q4: null };
    let compassStepIndex = 0;
    let compassPlanMoney = { initial: 10000000, periodic: 3000000 };

    function updateCompassMoney(field, rawVal) {
      const num = Math.max(0, parseFloat(rawVal) || 0);
      compassPlanMoney[field] = num;
      saveUserPrefs(true);
      const hintEl = document.getElementById(field === 'initial' ? 'compass-initial-hint' : 'compass-periodic-hint');
      if (hintEl && typeof fmtMoneyCompact === 'function') {
        hintEl.innerText = num > 0 ? `(= ${fmtMoneyCompact(num)})` : '(= 0 đ)';
      }
    }

    function setCompassMoneyQuick(field, val) {
      compassPlanMoney[field] = val;
      const inputEl = document.getElementById(field === 'initial' ? 'compass-initial' : 'compass-periodic');
      if (inputEl) inputEl.value = val;
      updateCompassMoney(field, val);
    }
    

 function goCompassStep(idx) {
 compassStepIndex = Math.max(0, Math.min(COMPASS_QUESTIONS.length - 1, idx));
 renderCompassQuiz();
 }

 function resetCompassQuiz() {
 compassAnswers = { q1: null, q2: null, q3: null, q4: null };
 compassStepIndex = 0;
 compassForceResultView = false;
 saveUserPrefs(true);
 renderCompassQuiz();
 }

 function toggleCompassQuestionsView() {
 compassForceResultView = !compassForceResultView;
 renderCompassQuiz();
 }

 function selectCompassAnswer(qId, score) {
 compassAnswers[qId] = score;
 const currentIdx = COMPASS_QUESTIONS.findIndex(item => item.id === qId);
 if (currentIdx !== -1 && currentIdx < COMPASS_QUESTIONS.length - 1) {
 compassStepIndex = currentIdx + 1;
 } else {
 const allDoneNow = COMPASS_QUESTIONS.every(item => compassAnswers[item.id] !== null);
 if (allDoneNow) compassForceResultView = true;
 }
 saveUserPrefs(true);
 renderCompassQuiz();
 const allAnswered = COMPASS_QUESTIONS.every(item => compassAnswers[item.id] !== null);
 if (allAnswered && window.innerWidth <= 768) {
 setTimeout(() => {
 document.getElementById('compass-result-box')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
 }, 80);
 }
 }

 function getCompassRecommendation() {
 const q1 = compassAnswers.q1 || 0;
 const q2 = compassAnswers.q2 || 0;
 const q3 = compassAnswers.q3 || 0;
 const q4 = compassAnswers.q4 || 0;
 const total = q1 + q2 + q3 + q4;

 const reasons = COMPASS_QUESTIONS.map(q => {
 const chosenScore = compassAnswers[q.id];
 const opt = q.options.find(o => o.score === chosenScore);
 return opt ? `<strong>${q.shortLabel} (${chosenScore}/3đ):</strong> ${opt.reason}` : '';
 }).filter(Boolean);

 if (total <= 6) {
 return {
 total,
 tag: 'Nhóm Thận trọng • Ưu tiên êm ái',
 title: 'Gợi ý phân bổ: 30% Quỹ Cổ phiếu / 70% Quỹ Trái phiếu',
 desc: 'Khung điểm 4–6/12đ quy đổi sang tỷ trọng phòng thủ 30/70: ưu tiên giữ ổn định giá trị tài sản, hạn chế tối đa biên độ sụt giảm khi thị trường biến động.',
 reasons,
 stockW: 30,
 bondW: 70
 };
 }
 if (total <= 8) {
 return {
 total,
 tag: 'Nhóm Cân bằng • Công thủ toàn diện',
 title: 'Gợi ý phân bổ: 50% Quỹ Cổ phiếu / 50% Quỹ Trái phiếu',
 desc: 'Khung điểm 7–8/12đ quy đổi sang tỷ trọng cân bằng 50/50: vừa hưởng đà tăng trưởng của cổ phiếu, vừa có 50% trái phiếu giảm xóc và tái cân bằng mỗi năm.',
 reasons,
 stockW: 50,
 bondW: 50
 };
 }
 if (total <= 10) {
 return {
 total,
 tag: 'Nhóm Tăng trưởng Chủ động • Khuyên dùng',
 title: 'Gợi ý phân bổ: 70% Quỹ Cổ phiếu / 30% Quỹ Trái phiếu',
 desc: 'Khung điểm 9–10/12đ quy đổi sang tỷ trọng "ngủ ngon 70/30": tối ưu hiệu suất lãi kép dài hạn nhưng vẫn giữ 30% quỹ phòng thủ để tái cân bằng khi thị trường chiết khấu.',
 reasons,
 stockW: 70,
 bondW: 30
 };
 }
 return {
 total,
 tag: 'Nhóm Tăng trưởng Tối đa • Dài hạn',
 title: 'Gợi ý phân bổ: 85% Quỹ Cổ phiếu / 15% Quỹ Trái phiếu',
 desc: 'Khung điểm 11–12/12đ quy đổi sang tỷ trọng tăng trưởng cao 85/15: tận dụng tối đa sức bật của quỹ cổ phiếu trong dài hạn kết hợp 15% trái phiếu dự phòng tái cân bằng.',
 reasons,
 stockW: 85,
 bondW: 15
 };
 }

 function renderCompassQuiz() {
 if (!window._compassPrefsLoaded) {
   window._compassPrefsLoaded = true;
   loadUserPrefs();
 }
 const progressWrap = document.getElementById('compass-progress-wrap');
 const grid = document.getElementById('compass-questions-grid');
 const resBox = document.getElementById('compass-result-box');
 if (!grid || !resBox) return;

 const answeredCount = COMPASS_QUESTIONS.filter(q => compassAnswers[q.id] !== null).length;
 const pct = Math.round((answeredCount / COMPASS_QUESTIONS.length) * 100);
 const isAllAnswered = answeredCount === COMPASS_QUESTIONS.length;

 if (progressWrap) {
 if (isAllAnswered && compassForceResultView) {
 progressWrap.innerHTML = `
 <div class="compass-progress-wrap" style="background:#ecfdf5; border-color:#6ee7b7;">
 <div class="compass-progress-top" style="margin-bottom:0;">
 <span class="compass-progress-count" style="color:#065f46;">✅ Đã hoàn thành 4/4 câu hỏi La bàn phân bổ</span>
 <div class="compass-step-pills">
 <button type="button" class="compass-step-pill" onclick="toggleCompassQuestionsView()">✏️ Xem / sửa 4 câu trả lời</button>
 <button type="button" class="compass-step-pill active" style="background:#059669; border-color:#059669;" onclick="resetCompassQuiz()">🔄 Làm lại trắc nghiệm</button>
 </div>
 </div>
 </div>
 `;
 } else {
 const pillsHtml = COMPASS_QUESTIONS.map((q, idx) => {
 const isDone = compassAnswers[q.id] !== null;
 const isActive = idx === compassStepIndex;
 const cls = isActive ? 'active' : (isDone ? 'done' : '');
 return `<button type="button" class="compass-step-pill ${cls}" onclick="goCompassStep(${idx})">Câu ${idx + 1}${isDone ? ' ✓' : ''}</button>`;
 }).join('');

 progressWrap.innerHTML = `
 <div class="compass-progress-wrap">
 <div class="compass-progress-top">
 <span class="compass-progress-count">Tiến trình trắc nghiệm: Câu ${answeredCount}/4 (${pct}%)</span>
 <div class="compass-step-pills">
 ${pillsHtml}
 ${isAllAnswered ? `<button type="button" class="compass-step-pill done" onclick="toggleCompassQuestionsView()">Thu gọn câu hỏi ↑</button>` : ''}
 ${answeredCount > 0 ? `<button type="button" class="compass-step-pill" onclick="resetCompassQuiz()" title="Chọn lại từ câu 1">🔄 Làm lại</button>` : ''}
 </div>
 </div>
 <div class="compass-progress-track">
 <div class="compass-progress-fill" style="width:${pct}%;"></div>
 </div>
 </div>
 `;
 }
 }

 if (isAllAnswered && compassForceResultView) {
 grid.style.display = 'none';
 grid.innerHTML = '';
 } else {
 grid.style.display = 'grid';
 const q = COMPASS_QUESTIONS[compassStepIndex];
 const prevBtn = compassStepIndex > 0
 ? `<button type="button" class="quick-pill" onclick="goCompassStep(${compassStepIndex - 1})">← Quay lại Câu ${compassStepIndex}</button>`
 : `<span></span>`;
 const nextBtn = compassStepIndex < COMPASS_QUESTIONS.length - 1
 ? `<button type="button" class="quick-pill" onclick="goCompassStep(${compassStepIndex + 1})">Sang Câu ${compassStepIndex + 2} →</button>`
 : `<span style="font-size:0.8rem; color:var(--muted);">Đây là câu hỏi cuối (4/4)</span>`;

 grid.innerHTML = `
 <div class="compass-q">
 <div class="compass-q-title">${q.title}</div>
 <div class="compass-opts">
 ${q.options.map(opt => `
 <button type="button" class="compass-opt-btn ${compassAnswers[q.id] === opt.score ? 'selected' : ''}" onclick="selectCompassAnswer('${q.id}', ${opt.score})">
 ${compassAnswers[q.id] === opt.score ? '● ' : '○ '}${opt.label}
 </button>
 `).join('')}
 </div>
 <div class="compass-step-footer">
 ${prevBtn}
 ${nextBtn}
 </div>
 </div>
 `;
 }

 if (answeredCount < COMPASS_QUESTIONS.length) {
 const statusTag = answeredCount === 0 ? 'Chưa trả lời (0/4 câu)' : `Đang thực hiện: Câu ${answeredCount}/4`;
 resBox.innerHTML = `
 <div class="compass-res-info">
 <span class="compass-res-tag">${statusTag}</span>
 <div class="compass-res-title">Hoàn thành đủ 4 câu hỏi để nhận gợi ý tỷ trọng & giải thích chi tiết</div>
 <div class="compass-res-desc">Chọn đáp án ở câu hiện tại, hệ thống sẽ tự động chuyển sang câu tiếp theo và tính điểm khẩu vị rủi ro của bạn.</div>
 </div>
 `;
 return;
 }

      const rec = getCompassRecommendation();
      const initHintTxt = compassPlanMoney.initial > 0 ? `(= ${fmtMoneyCompact(compassPlanMoney.initial)})` : '(= 0 đ)';
      const perHintTxt = compassPlanMoney.periodic > 0 ? `(= ${fmtMoneyCompact(compassPlanMoney.periodic)})` : '(= 0 đ)';

      resBox.innerHTML = `
      <div class="compass-res-info">
        <span class="compass-res-tag">${rec.tag} • Tổng điểm: ${rec.total}/12 điểm</span>
        <div class="compass-res-title">${rec.title}</div>
        <div class="compass-res-desc">${rec.desc}</div>
        <div class="compass-reason-box">
          <div class="compass-reason-score">📌 Giải thích logic phân bổ từ 4 câu trả lời của bạn:</div>
          <ul class="compass-reason-list">
            ${rec.reasons.map(r => `<li>${r}</li>`).join('')}
          </ul>
        </div>
      </div>

      <div class="compass-money-box">
        <div class="compass-money-title">💰 Nhập số tiền dự kiến của bạn để chạy mô phỏng ngay:</div>
        <div class="compass-money-grid">
          <div class="form-group" style="margin-bottom:0;">
            <label>Vốn ban đầu (VNĐ) <span class="money-hint" id="compass-initial-hint">${initHintTxt}</span></label>
            <input type="number" id="compass-initial" value="${compassPlanMoney.initial}" step="1000000" oninput="updateCompassMoney('initial', this.value)">
            <div class="quick-pills">
              <button type="button" class="quick-pill" onclick="setCompassMoneyQuick('initial', 0)">0 đ</button>
              <button type="button" class="quick-pill" onclick="setCompassMoneyQuick('initial', 10000000)">10 Tr</button>
              <button type="button" class="quick-pill" onclick="setCompassMoneyQuick('initial', 50000000)">50 Tr</button>
              <button type="button" class="quick-pill" onclick="setCompassMoneyQuick('initial', 100000000)">100 Tr</button>
            </div>
          </div>
          <div class="form-group" style="margin-bottom:0;">
            <label>Số tiền tích sản mỗi tháng (VNĐ) <span class="money-hint" id="compass-periodic-hint">${perHintTxt}</span></label>
            <input type="number" id="compass-periodic" value="${compassPlanMoney.periodic}" step="500000" oninput="updateCompassMoney('periodic', this.value)">
            <div class="quick-pills">
              <button type="button" class="quick-pill" onclick="setCompassMoneyQuick('periodic', 1000000)">1 Tr</button>
              <button type="button" class="quick-pill" onclick="setCompassMoneyQuick('periodic', 3000000)">3 Tr</button>
              <button type="button" class="quick-pill" onclick="setCompassMoneyQuick('periodic', 5000000)">5 Tr</button>
              <button type="button" class="quick-pill" onclick="setCompassMoneyQuick('periodic', 10000000)">10 Tr</button>
            </div>
          </div>
        </div>
      </div>

      <div class="compass-action-row">
        <button type="button" class="btn btn-gold" onclick="applyCompassToBacktest(${rec.stockW}, ${rec.bondW})">
          🚀 Backtest với tỷ trọng ${rec.stockW}/${rec.bondW} & số tiền này →
        </button>
        <button type="button" class="btn btn-primary" onclick="applyCompassToSip(${rec.stockW})">
          📈 Tính Lãi kép dự phóng với mức tiền này
        </button>
      </div>
      `;
    }

    function applyCompassToBacktest(stockW, bondW) {
      const initInput = document.getElementById('compass-initial');
      const perInput = document.getElementById('compass-periodic');
      if (initInput) compassPlanMoney.initial = Math.max(0, parseFloat(initInput.value) || 0);
      if (perInput) compassPlanMoney.periodic = Math.max(0, parseFloat(perInput.value) || 0);

      const dcaInitEl = document.getElementById('dca-initial');
      const dcaPerEl = document.getElementById('dca-periodic');
      if (dcaInitEl) dcaInitEl.value = compassPlanMoney.initial;
      if (dcaPerEl) dcaPerEl.value = compassPlanMoney.periodic;

      const allKeys = Object.keys(histData.assets);
      const stockFund = ['VESAF', 'DCDS', 'VMEEF'].find(c => histData.assets[c]) || allKeys[0];
      const bondFund = allKeys.find(c => {
        const a = histData.assets[c];
        const st = (a.subType || '').toLowerCase();
        return c !== stockFund && st.includes('trái phiếu');
      }) || allKeys.find(c => c !== stockFund) || stockFund;

      isViewingSharedLink = false;
      dcaSelectedCodes = stockFund === bondFund ? [stockFund] : [stockFund, bondFund];
      dcaWeights = dcaSelectedCodes.length === 2
        ? { [stockFund]: stockW, [bondFund]: bondW }
        : { [stockFund]: 100 };
      dcaRebalanceFreq = '12m';
      const dcaStratEl = document.getElementById('dca-strategy');
      if (dcaStratEl) dcaStratEl.value = 'standard';
      renderStrategyExtra();
      setDcaTimeRange('3y', false);
      renderDcaSelectedChips();
      renderDcaAssetPool();
      setDcaMode('portfolio');
      const targetEl = document.getElementById('gia-lap-dca') || document.getElementById('dca-summary-wrap');
      targetEl?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      showFsipToast(`🧭 Đã chuyển ${stockFund} (${stockW}%) + ${bondFund} (${bondW}%) & số tiền sang Mô phỏng Backtest!`);
    }

    function applyCompassToSip(stockW) {
      const initInput = document.getElementById('compass-initial');
      const perInput = document.getElementById('compass-periodic');
      if (initInput) compassPlanMoney.initial = Math.max(0, parseFloat(initInput.value) || 0);
      if (perInput) compassPlanMoney.periodic = Math.max(0, parseFloat(perInput.value) || 0);

      const sipInit = document.getElementById('initial');
      const sipMonthly = document.getElementById('monthly');
      const sipRate = document.getElementById('rate');
      if (sipInit) sipInit.value = compassPlanMoney.initial;
      if (sipMonthly) sipMonthly.value = compassPlanMoney.periodic;
      if (sipRate) {
        sipRate.value = stockW <= 30 ? '7' : (stockW <= 50 ? '10' : '13');
        if (typeof toggleSipCustomRate === 'function') toggleSipCustomRate();
      }
      const sipTabBtn = document.querySelector('.tool-tab-btn[data-tab="sip"]');
      if (sipTabBtn && typeof switchToolTab === 'function') {
        switchToolTab('sip', sipTabBtn);
      }
      showFsipToast('📈 Đã nạp số tiền & tỷ suất tham chiếu sang tab Tích sản định kỳ!');
    }
    

  /* --- Mobile Sticky Mini-Bar cho khu vực Nhập liệu Backtest --- */
  let dcaMobileHasData = false;

  function syncMobileStickyVisibility() {
    const bar = document.getElementById('dca-mobile-sticky');
    if (!bar) return;
    if (!dcaMobileHasData || window.innerWidth > 768) {
      bar.classList.remove('visible');
      document.body.classList.remove('has-dca-sticky');
      return;
    }
    const sec = document.getElementById('gia-lap-dca');
    const summary = document.getElementById('dca-summary-wrap');
    if (!sec || !summary) return;

    const secRect = sec.getBoundingClientRect();
    const sumRect = summary.getBoundingClientRect();
    const inSection = secRect.top < window.innerHeight * 0.65 && secRect.bottom > 120;
    const beforeSummary = sumRect.top > window.innerHeight - 50;

    const shouldShow = inSection && beforeSummary;
    bar.classList.toggle('visible', shouldShow);
    document.body.classList.toggle('has-dca-sticky', shouldShow);
  }

  function updateMobileStickyBar(results) {
    const labelEl = document.getElementById('dca-ms-label');
    const valEl = document.getElementById('dca-ms-val');
    if (!results || results.length === 0) {
      dcaMobileHasData = false;
      syncMobileStickyVisibility();
      return;
    }
    dcaMobileHasData = true;
    const top = results.slice().sort((a, b) => b.finalValue - a.finalValue)[0];
    const sign = top.roiPct >= 0 ? '+' : '';
    if (labelEl) {
      labelEl.innerText = results.length > 1
        ? `Dẫn đầu: ${top.asset.code}`
        : `Giá trị cuối: ${top.asset.code}`;
    }
    if (valEl) {
      valEl.innerText = `${fmt(top.finalValue)} (${sign}${top.roiPct.toFixed(1).replace('.', ',')}%)`;
    }
    syncMobileStickyVisibility();
  }

  function setupMobileStickyObserver() {
    if (window._dcaStickyBound) return;
    window._dcaStickyBound = true;
    window.addEventListener('scroll', syncMobileStickyVisibility, { passive: true });
    window.addEventListener('resize', syncMobileStickyVisibility);
  }

