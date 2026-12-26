/* FSIP365 - Bang Du lieu & Doi chieu Quy mo */

/* ================= 3. FUNDS DATA & COMPARISON ================= */
 const fallbackFunds = [
 { code: 'VESAF', name: 'Quỹ Đầu tư Cổ phiếu Tiếp cận Thị trường VinaCapital', company: 'VinaCapital', type: 'Cổ phiếu', nav: 31450, m6: 9.2, y1: 18.4, y3: 52.1, inception: 214.5 },
 { code: 'DCDS', name: 'Quỹ Đầu tư Chứng khoán Năng động DC', company: 'Dragon Capital', type: 'Cổ phiếu', nav: 84200, m6: 10.5, y1: 21.2, y3: 48.6, inception: 742.0 },
 { code: 'VMEEF', name: 'Quỹ Đầu tư Cổ phiếu Kinh tế Hiện đại VinaCapital', company: 'VinaCapital', type: 'Cổ phiếu', nav: 16200, m6: 11.4, y1: 24.8, y3: null, inception: 62.0 }
 ];

 const liveData = (window.FMARKET_DATA && Array.isArray(window.FMARKET_DATA.funds))
 ? window.FMARKET_DATA
 : { updated_at: 'Dữ liệu mẫu', total: fallbackFunds.length, funds: fallbackFunds };

 let currentType = 'ALL';
 let selectedCodes = [];
 let showAllMobileFunds = false;
 const MOBILE_INITIAL_LIMIT = 10;

 function updateFilterCounts() {
 const btns = document.querySelectorAll('.filter-btn');
 btns.forEach(btn => {
 const t = btn.getAttribute('data-type');
 const count = t === 'ALL'
 ? liveData.funds.length
 : liveData.funds.filter(f => f.type === t).length;
 const label = t === 'ALL' ? 'Tất cả' : 'Quỹ ' + t;
 btn.innerText = `${label} (${count})`;
 });
 document.getElementById('data-status').innerText =
 `Nguồn dữ liệu: Fmarket • Tổng cộng ${liveData.funds.length} quỹ mở • Tick chọn 2–3 quỹ bất kỳ để đối chiếu trực tiếp • Cập nhật lúc: ${liveData.updated_at}`;
 }

 function setType(type, btn) {
 currentType = type;
 showAllMobileFunds = false;
 document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
 btn.classList.add('active');
 renderFunds();
 }

 function toggleMobileFunds() {
 showAllMobileFunds = !showAllMobileFunds;
 renderFunds();
 if (!showAllMobileFunds) {
 document.getElementById('bang-quy').scrollIntoView({ behavior: 'smooth', block: 'start' });
 }
 }

 function fmtPct(val, isBest = false) {
 if (val === null || val === undefined || isNaN(val)) return '<span style="color:#94a3b8;">—</span>';
 const num = Number(val);
 const sign = num > 0 ? '+' : '';
 const cls = num >= 0 ? 'pos' : 'neg';
 const badge = isBest ? '<span class="best-badge">Cao nhất</span>' : '';
 return `<span class="${cls}">${sign}${num.toFixed(2).replace('.', ',')}%</span>${badge}`;
 }

 function fmtNav(val) {
 if (!val) return '—';
 return Number(val).toLocaleString('vi-VN', { maximumFractionDigits: 2 }) + ' đ';
 }

 function getTagClass(type) {
 if (type === 'Cổ phiếu') return 'tag tag-stock';
 if (type === 'Trái phiếu') return 'tag tag-bond';
 if (type === 'Cân bằng') return 'tag tag-balanced';
 return 'tag';
 }

 function toggleCompare(code) {
 const idx = selectedCodes.indexOf(code);
 if (idx > -1) {
 selectedCodes.splice(idx, 1);
 } else {
 if (selectedCodes.length >= 3) return;
 selectedCodes.push(code);
 }
 renderComparison();
 renderFunds();
 }

 function clearCompare() {
 selectedCodes = [];
 renderComparison();
 renderFunds();
 }

 function selectPreset() {
 const preferred = ['VESAF', 'DCDS', 'VMEEF'];
 const found = preferred.filter(c => liveData.funds.some(f => f.code === c));
 selectedCodes = found.length >= 2
 ? found
 : liveData.funds.slice(0, 3).map(f => f.code);
 renderComparison();
 renderFunds();
 document.getElementById('compare-panel').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
 }

 function getBestCode(funds, key) {
 let bestCode = null;
 let maxVal = -Infinity;
 funds.forEach(f => {
 const v = Number(f[key]);
 if (f[key] !== null && f[key] !== undefined && !isNaN(v) && v > maxVal) {
 maxVal = v;
 bestCode = f.code;
 }
 });
 return maxVal > 0 ? bestCode : null;
 }

 function renderComparison() {
 const panel = document.getElementById('compare-panel');
 const selectedFunds = selectedCodes
 .map(code => liveData.funds.find(f => f.code === code))
 .filter(Boolean);

 if (selectedFunds.length === 0) {
 panel.classList.remove('visible');
 panel.innerHTML = '';
 return;
 }

 panel.classList.add('visible');

 const chipsHtml = selectedFunds.map(f => `
 <span class="chip">
 ${f.code}
 <button title="Bỏ chọn ${f.code}" onclick="toggleCompare('${f.code}')">×</button>
 </span>
 `).join('');

 if (selectedFunds.length === 1) {
 panel.innerHTML = `
 <div class="compare-top" style="margin-bottom:0;">
 <div class="compare-actions">
 <span class="compare-title">Đã chọn 1/3 quỹ:</span>
 ${chipsHtml}
 <span class="compare-note">— Hãy tick chọn thêm <strong>1 đến 2 quỹ nữa</strong> trên danh sách bên dưới để mở bảng đối chiếu trực tiếp.</span>
 </div>
 <button class="btn-clear" onclick="clearCompare()">Bỏ chọn</button>
 </div>
 `;
 return;
 }

 const bestM6 = getBestCode(selectedFunds, 'm6');
 const bestY1 = getBestCode(selectedFunds, 'y1');
 const bestY3 = getBestCode(selectedFunds, 'y3');
 const bestInc = getBestCode(selectedFunds, 'inception');

 const colHeaders = selectedFunds.map(f => `
 <th>
 <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
 <span style="font-size:1.05rem;">${f.code}</span>
 <button class="btn-clear" style="padding:2px 8px;" onclick="toggleCompare('${f.code}')">Bỏ</button>
 </div>
 </th>
 `).join('');

 panel.innerHTML = `
 <div class="compare-top">
 <div class="compare-actions">
 <span class="compare-title">⚖️ Bảng Đối chiếu Trực tiếp (${selectedFunds.length}/3 Quỹ mở)</span>
 ${chipsHtml}
 </div>
 <div style="display:flex; gap:8px; flex-wrap:wrap;">
 <button class="btn-share-action primary-share" style="padding:5px 12px; font-size:0.82rem;" onclick="backtestComparedFunds()">🧪 Backtest nhóm quỹ này ↑</button>
 <button class="btn-clear" onclick="clearCompare()">Xóa tất cả</button>
 </div>
 </div>
 <div class="compare-table-wrap">
 <table class="compare-table">
 <thead>
 <tr>
 <th style="width:190px;">Chỉ tiêu so sánh</th>
 ${colHeaders}
 </tr>
 </thead>
 <tbody>
 <tr>
 <td class="metric-label">Tên đầy đủ quỹ</td>
 ${selectedFunds.map(f => `<td style="font-size:0.84rem; color:#475569;"><span class="m-col-head">${f.code}</span><div class="m-col-val">${f.name || '—'}</div></td>`).join('')}
 </tr>
 <tr>
 <td class="metric-label">Công ty Quản lý Quỹ</td>
 ${selectedFunds.map(f => `<td><span class="m-col-head">${f.code}</span><div class="m-col-val"><strong>${f.company || '—'}</strong></div></td>`).join('')}
 </tr>
 <tr>
 <td class="metric-label">Phân loại quỹ</td>
 ${selectedFunds.map(f => `<td><span class="m-col-head">${f.code}</span><div class="m-col-val"><span class="${getTagClass(f.type)}">${f.type}</span></div></td>`).join('')}
 </tr>
 <tr>
 <td class="metric-label">Giá NAV hiện tại</td>
 ${selectedFunds.map(f => `<td><span class="m-col-head">${f.code}</span><div class="m-col-val"><strong>${fmtNav(f.nav)}</strong><span class="fund-name">${f.navDate || ''}</span></div></td>`).join('')}
 </tr>
 <tr>
 <td class="metric-label">Lợi nhuận 6 tháng</td>
 ${selectedFunds.map(f => `<td><span class="m-col-head">${f.code}</span><div class="m-col-val">${fmtPct(f.m6, f.code === bestM6)}</div></td>`).join('')}
 </tr>
 <tr>
 <td class="metric-label">Lợi nhuận 1 năm</td>
 ${selectedFunds.map(f => `<td><span class="m-col-head">${f.code}</span><div class="m-col-val">${fmtPct(f.y1, f.code === bestY1)}</div></td>`).join('')}
 </tr>
 <tr>
 <td class="metric-label">Lợi nhuận 3 năm</td>
 ${selectedFunds.map(f => `<td><span class="m-col-head">${f.code}</span><div class="m-col-val">${fmtPct(f.y3, f.code === bestY3)}</div></td>`).join('')}
 </tr>
 <tr>
 <td class="metric-label">Từ khi thành lập</td>
 ${selectedFunds.map(f => `<td><span class="m-col-head">${f.code}</span><div class="m-col-val">${fmtPct(f.inception, f.code === bestInc)}</div></td>`).join('')}
 </tr>
 ${(() => {
   const getHoldingsSummary = (f) => {
     const raw = f.topHoldings || f.holdings || f.assetAllocation || f.allocation;
     if (!raw) return null;
     if (typeof raw === 'string') return raw;
     if (Array.isArray(raw)) {
       return raw.slice(0, 5).map(item => {
         if (typeof item === 'string') return item;
         const c = item.code || item.symbol || item.name || '';
         const p = item.pct !== undefined ? item.pct : (item.weight !== undefined ? item.weight : item.ratio);
         return p !== undefined ? `${c} (${p}%)` : c;
       }).filter(Boolean).join(', ');
     }
     if (typeof raw === 'object') {
       return Object.entries(raw).map(([k, v]) => `${k}: ${v}%`).join(' • ');
     }
     return null;
   };
   const hasAnyHoldings = selectedFunds.some(f => Boolean(getHoldingsSummary(f)));
   if (!hasAnyHoldings) return '';
   return `<tr>
     <td class="metric-label">Danh mục / Tỷ trọng nổi bật</td>
     ${selectedFunds.map(f => `<td style="font-size:0.83rem; color:#334155;"><span class="m-col-head">${f.code}</span><div class="m-col-val">${getHoldingsSummary(f) || '—'}</div></td>`).join('')}
   </tr>`;
 })()}
 </tbody>
 </table>
 </div>
 `;
 }

 function renderFunds() {
 const keyword = (document.getElementById('search-input').value || '').trim().toLowerCase();
 const sortBy = document.getElementById('sort-select').value;

 let list = liveData.funds.filter(f => {
 const matchType = currentType === 'ALL' || f.type === currentType;
 const matchKey = !keyword ||
 (f.code && f.code.toLowerCase().includes(keyword)) ||
 (f.name && f.name.toLowerCase().includes(keyword)) ||
 (f.company && f.company.toLowerCase().includes(keyword));
 return matchType && matchKey;
 });

 const getSortVal = (item) => {
   const raw = item[sortBy];
   return (raw !== null && raw !== undefined && raw !== '' && !isNaN(Number(raw))) ? Number(raw) : -9999;
 };
 list.sort((a, b) => getSortVal(b) - getSortVal(a));

 const isMobile = window.innerWidth <= 768;
 const moreWrap = document.getElementById('mobile-more-wrap');
 const moreBtn = document.getElementById('btn-more-funds');
 let visibleList = list;

 if (isMobile && !keyword && list.length > MOBILE_INITIAL_LIMIT) {
 moreWrap.classList.add('has-more');
 if (!showAllMobileFunds) {
 visibleList = list.slice(0, MOBILE_INITIAL_LIMIT);
 moreBtn.innerText = `Xem thêm ${list.length - MOBILE_INITIAL_LIMIT} quỹ mở khác ↓`;
 } else {
 moreBtn.innerText = `Thu gọn danh sách (về ${MOBILE_INITIAL_LIMIT} quỹ đầu) ↑`;
 }
 } else {
 moreWrap.classList.remove('has-more');
 }

 const maxReached = selectedCodes.length >= 3;
 const tbody = document.getElementById('fund-tbody');
 tbody.innerHTML = visibleList.map(f => {
 const isChecked = selectedCodes.includes(f.code);
 const disabledAttr = (!isChecked && maxReached) ? 'disabled' : '';
 const hasHist = Boolean(histData.assets && histData.assets[f.code]);
 const btBtnHtml = hasHist
 ? `<button type="button" class="btn-mini-bt" onclick="backtestSingleFund('${f.code}')" title="Chạy giả lập DCA lịch sử cho quỹ ${f.code}">🧪 Backtest</button>`
 : '';
 return `
 <tr class="${isChecked ? 'selected-row' : ''}">
 <td class="chk-cell">
 <input
 type="checkbox"
 class="fund-chk"
 ${isChecked ? 'checked' : ''}
 ${disabledAttr}
 onchange="toggleCompare('${f.code}')"
 title="Chọn để so sánh quỹ ${f.code}"
 />
 </td>
 <td>
 <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
 <strong>${f.code}</strong>
 ${btBtnHtml}
 </div>
 <span class="fund-name">${f.name || ''}</span>
 </td>
 <td>${f.company || '—'}</td>
 <td><span class="${getTagClass(f.type)}">${f.type}</span></td>
 <td><strong>${fmtNav(f.nav)}</strong><span class="fund-name">${f.navDate || ''}</span></td>
 <td data-label="6 tháng">${fmtPct(f.m6)}</td>
 <td data-label="1 năm">${fmtPct(f.y1)}</td>
 <td data-label="3 năm">${fmtPct(f.y3)}</td>
 </tr>
 `;
 }).join('');
 }
