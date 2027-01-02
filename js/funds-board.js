/* FSIP365 - Bang Du lieu, Ho so Quy, So sanh Phi & Trung lap Danh muc */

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

function getFundByCode(code) {
  return liveData.funds.find(f => f.code === code) || null;
}

function populateExtraFilters() {
  const companySel = document.getElementById('company-filter');
  const riskSel = document.getElementById('risk-filter');

  if (companySel) {
    const prev = companySel.value || 'ALL';
    const companies = Array.from(new Set(liveData.funds.map(f => f.company).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'vi'));
    companySel.innerHTML = `<option value="ALL">Tất cả công ty QLQ (${companies.length})</option>` +
      companies.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
    if (companies.includes(prev)) companySel.value = prev;
  }

  if (riskSel) {
    const prevR = riskSel.value || 'ALL';
    const risks = Array.from(new Set(liveData.funds.map(f => f.riskLevel).filter(Boolean)));
    riskSel.innerHTML = `<option value="ALL">Mọi mức rủi ro</option>` +
      risks.map(r => `<option value="${escapeHtml(r)}">${escapeHtml(r)}</option>`).join('');
    riskSel.style.display = risks.length > 0 ? '' : 'none';
    if (risks.includes(prevR)) riskSel.value = prevR;
  }
}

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
  populateExtraFilters();
  const statusEl = document.getElementById('data-status');
  if (statusEl) {
    statusEl.innerText =
      `Nguồn dữ liệu: Fmarket • Tổng cộng ${liveData.funds.length} quỹ mở • Tick chọn 2–3 quỹ để đối chiếu phí & trùng lặp danh mục • Cập nhật lúc: ${liveData.updated_at}`;
  }
}

function setType(type, btn) {
  currentType = type;
  showAllMobileFunds = false;
  document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  renderFunds();
}

function toggleMobileFunds() {
  showAllMobileFunds = !showAllMobileFunds;
  renderFunds();
  if (!showAllMobileFunds) {
    document.getElementById('bang-quy')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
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

function fmtAumShort(fund) {
  if (fund.aumStr) return fund.aumStr;
  if (fund.aum && !isNaN(fund.aum)) {
    const ty = Number(fund.aum) / 1e9;
    return ty >= 1 ? `${ty.toFixed(1).replace('.', ',')} tỷ` : `${Math.round(Number(fund.aum) / 1e6)} tr`;
  }
  return '';
}

function fmtMgmtFee(val) {
  if (val === null || val === undefined || val === '' || isNaN(val)) return '—';
  return `${Number(val).toFixed(2).replace('.', ',')}%/năm`;
}

function formatTierRangeLabel(tier, isMoney) {
  const unitLabel = isMoney ? 'tr' : (tier.unit === 'DAY' ? ' ngày' : 'T');
  const fmtBound = (v) => {
    if (v === null || v === undefined) return '';
    if (isMoney) return Math.round(Number(v) / 1e6) + 'tr';
    return Number(v) + unitLabel;
  };
  const hasMin = tier.min !== null && tier.min !== undefined && Number(tier.min) > 0;
  const hasMax = tier.max !== null && tier.max !== undefined;
  if (!hasMin && hasMax) return `<${fmtBound(tier.max)}`;
  if (hasMin && hasMax) return `${fmtBound(tier.min)}–${fmtBound(tier.max)}`;
  if (hasMin && !hasMax) return `≥${fmtBound(tier.min)}`;
  return 'Mọi mức';
}

function formatFeeScheduleHtml(tiers, fallbackText = '—') {
  if (!Array.isArray(tiers) || tiers.length === 0) return `<span style="color:#94a3b8;">${fallbackText}</span>`;
  const allZero = tiers.every(t => Number(t.fee) === 0);
  if (allZero) return `<span class="pos">0% (Miễn phí)</span>`;
  const isMoney = tiers[0].unit === 'MONEY';
  return `<div class="fee-tier-list">${tiers.map(t => {
    const range = formatTierRangeLabel(t, isMoney);
    const feeStr = Number(t.fee) === 0 ? '0%' : `${Number(t.fee).toFixed(2).replace(/\.?0+$/, '').replace('.', ',')}%`;
    return `<span class="fee-tier-pill">${range}: <strong>${feeStr}</strong></span>`;
  }).join('')}</div>`;
}

function getTagClass(type) {
  if (type === 'Cổ phiếu') return 'tag tag-stock';
  if (type === 'Trái phiếu') return 'tag tag-bond';
  if (type === 'Cân bằng') return 'tag tag-balanced';
  return 'tag';
}

/* --- Ý 5: Mini Sparkline 1 năm từ window.HISTORY_DATA --- */
function renderSparklineSvg(code) {
  const hAssets = window.HISTORY_DATA && window.HISTORY_DATA.assets;
  const asset = hAssets && hAssets[code];
  if (!asset || !Array.isArray(asset.series) || asset.series.length < 5) return '';

  const series = asset.series;
  const lastDateStr = series[series.length - 1][0];
  const [ly, lm, ld] = lastDateStr.split('-').map(Number);
  const cutoff = new Date(ly - 1, lm - 1, ld);
  const cy = cutoff.getFullYear();
  const cm = String(cutoff.getMonth() + 1).padStart(2, '0');
  const cd = String(cutoff.getDate()).padStart(2, '0');
  const cutoffStr = `${cy}-${cm}-${cd}`;

  let sub = series.filter(pt => pt[0] >= cutoffStr);
  if (sub.length < 4) sub = series.slice(-26);

  const maxPts = 26;
  if (sub.length > maxPts) {
    const sampled = [];
    const step = (sub.length - 1) / (maxPts - 1);
    for (let i = 0; i < maxPts; i++) {
      sampled.push(sub[Math.round(i * step)]);
    }
    sub = sampled;
  }

  const vals = sub.map(p => Number(p[1]));
  const minV = Math.min(...vals);
  const maxV = Math.max(...vals);
  const span = maxV - minV || 1;
  const w = 78;
  const h = 24;
  const pad = 2;

  const pts = vals.map((v, i) => {
    const x = pad + (i / (vals.length - 1)) * (w - pad * 2);
    const y = h - pad - ((v - minV) / span) * (h - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');

  const firstV = vals[0];
  const lastV = vals[vals.length - 1];
  const stroke = lastV > firstV * 1.002 ? '#059669' : (lastV < firstV * 0.998 ? '#dc2626' : '#64748b');

  return `<svg class="fund-sparkline" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><polyline fill="none" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" points="${pts}"/></svg>`;
}

/* --- Ý 4: Phân tích độ trùng lặp danh mục (dùng chung cho Bảng so sánh & Backtest) --- */
function computePortfolioOverlapData(codes) {
  const fundsWithHoldings = codes
    .map(c => getFundByCode(c))
    .filter(f => f && Array.isArray(f.topHoldings) && f.topHoldings.length > 0);

  if (fundsWithHoldings.length < 2) return null;

  const codeMap = {};
  fundsWithHoldings.forEach(f => {
    f.topHoldings.forEach(h => {
      if (!h.code) return;
      if (!codeMap[h.code]) codeMap[h.code] = [];
      codeMap[h.code].push({
        fundCode: f.code,
        pct: Number(h.pct) || 0,
        industry: h.industry || ''
      });
    });
  });

  const sharedHoldings = Object.entries(codeMap)
    .filter(([, arr]) => arr.length >= 2)
    .map(([stockCode, arr]) => ({
      stockCode,
      industry: arr.find(x => x.industry)?.industry || '',
      entries: arr,
      minPct: Math.min(...arr.map(x => x.pct)),
      avgPct: arr.reduce((s, x) => s + x.pct, 0) / fundsWithHoldings.length
    }))
    .sort((a, b) => b.entries.length - a.entries.length || b.minPct - a.minPct);

  let overlapPct = 0;
  if (fundsWithHoldings.length === 2) {
    sharedHoldings.forEach(item => { overlapPct += item.minPct; });
  } else {
    let pairSum = 0;
    let pairCount = 0;
    for (let i = 0; i < fundsWithHoldings.length; i++) {
      for (let j = i + 1; j < fundsWithHoldings.length; j++) {
        const f1 = fundsWithHoldings[i];
        const f2 = fundsWithHoldings[j];
        const m2 = {};
        f2.topHoldings.forEach(h => { m2[h.code] = Number(h.pct) || 0; });
        let pOverlap = 0;
        f1.topHoldings.forEach(h => {
          if (m2[h.code]) pOverlap += Math.min(Number(h.pct) || 0, m2[h.code]);
        });
        pairSum += pOverlap;
        pairCount++;
      }
    }
    overlapPct = pairCount > 0 ? (pairSum / pairCount) : 0;
  }

  const indMap = {};
  const fundsWithInd = fundsWithHoldings.filter(f => Array.isArray(f.industries) && f.industries.length > 0);
  if (fundsWithInd.length >= 2) {
    fundsWithInd.forEach(f => {
      f.industries.forEach(ind => {
        if (!indMap[ind.name]) indMap[ind.name] = [];
        indMap[ind.name].push({ fundCode: f.code, pct: Number(ind.pct) || 0 });
      });
    });
  }
  const sharedIndustries = Object.entries(indMap)
    .filter(([, arr]) => arr.length >= 2)
    .map(([name, arr]) => ({
      name,
      avgPct: arr.reduce((s, x) => s + x.pct, 0) / fundsWithInd.length,
      minPct: Math.min(...arr.map(x => x.pct))
    }))
    .sort((a, b) => b.avgPct - a.avgPct)
    .slice(0, 3);

  return {
    fundCount: fundsWithHoldings.length,
    fundCodes: fundsWithHoldings.map(f => f.code),
    overlapPct: Number(overlapPct.toFixed(1)),
    sharedHoldings,
    sharedIndustries
  };
}

function renderPortfolioOverlapHtml(codes, titlePrefix = '🧬 Soi độ trùng lặp danh mục') {
  const data = computePortfolioOverlapData(codes);
  if (!data) return '';

  const level = data.overlapPct >= 25 ? 'high' : (data.overlapPct >= 10 ? 'mid' : 'low');
  const levelLabel = level === 'high'
    ? 'Trùng lặp cao — Rủi ro tập trung'
    : (level === 'mid' ? 'Trùng lặp vừa phải' : 'Độ phân tán tốt');

  const pillsHtml = data.sharedHoldings.length > 0
    ? data.sharedHoldings.slice(0, 8).map(item => {
        const detail = item.entries.map(e => `${e.fundCode}: ${e.pct.toFixed(1).replace('.', ',')}%`).join(' • ');
        return `<span class="overlap-pill" title="${escapeHtml(detail)}"><strong>${escapeHtml(item.stockCode)}</strong> (${detail})</span>`;
      }).join('')
    : '<span style="font-size:0.83rem; color:#475569;">Top 10 danh mục của các quỹ không trùng mã nào với nhau.</span>';

  const indHtml = data.sharedIndustries.length > 0
    ? `<div class="overlap-ind-row">Ngành tập trung chung: ${data.sharedIndustries.map(i => `<strong>${escapeHtml(i.name)}</strong> (~${i.avgPct.toFixed(1).replace('.', ',')}%)`).join(' • ')}</div>`
    : '';

  const advice = level === 'high'
    ? `Top 10 danh mục của <strong>${data.fundCodes.join(', ')}</strong> trùng nhau khoảng <strong>${data.overlapPct.toFixed(1).replace('.', ',')}%</strong>. Mua cả nhóm này chưa chắc giúp đa dạng hóa tốt hơn mà có thể đang dồn vốn vào cùng một rổ cổ phiếu.`
    : (level === 'mid'
      ? `Các quỹ trùng nhau khoảng <strong>${data.overlapPct.toFixed(1).replace('.', ',')}%</strong> ở một số mã đầu ngành — mức phổ biến với quỹ cổ phiếu Việt Nam.`
      : `Mức trùng lặp Top 10 giữa các quỹ chỉ khoảng <strong>${data.overlapPct.toFixed(1).replace('.', ',')}%</strong> — giúp danh mục phân tán rủi ro khá tốt.`);

  return `
    <div class="overlap-card level-${level}">
      <div class="overlap-head">
        <span class="overlap-title">${titlePrefix} (${data.fundCodes.join(' • ')})</span>
        <span class="overlap-badge ${level}">${levelLabel}: ${data.overlapPct.toFixed(1).replace('.', ',')}%</span>
      </div>
      <div class="overlap-pills">${pillsHtml}</div>
      ${indHtml}
      <div class="overlap-note">${advice}</div>
    </div>
  `;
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
  document.getElementById('compare-panel')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function getBestCode(funds, key, lowerIsBetter = false) {
  let bestCode = null;
  let bestVal = lowerIsBetter ? Infinity : -Infinity;
  funds.forEach(f => {
    const raw = f[key];
    if (raw === null || raw === undefined || raw === '' || isNaN(Number(raw))) return;
    const v = Number(raw);
    if (lowerIsBetter ? v < bestVal : v > bestVal) {
      bestVal = v;
      bestCode = f.code;
    }
  });
  if (bestCode === null) return null;
  return lowerIsBetter ? bestCode : (bestVal > 0 ? bestCode : null);
}

function renderComparison() {
  const panel = document.getElementById('compare-panel');
  if (!panel) return;
  const selectedFunds = selectedCodes
    .map(code => liveData.funds.find(f => f.code === code))
    .filter(Boolean);

  if (selectedFunds.length === 0) {
    panel.classList.remove('visible');
    panel.innerHTML = '';
    return;
  }

  panel.classList.add('visible');

  const chipsHtml = selectedFunds.map(f => {
    const safeCode = escapeHtml(f.code);
    return `
    <span class="chip">
      ${safeCode}
      <button title="Bỏ chọn ${safeCode}" onclick="toggleCompare('${safeCode}')">×</button>
    </span>
  `;
  }).join('');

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
  const bestYtd = getBestCode(selectedFunds, 'ytd');
  const bestY1 = getBestCode(selectedFunds, 'y1');
  const bestY3 = getBestCode(selectedFunds, 'y3');
  const bestY5 = getBestCode(selectedFunds, 'y5');
  const bestInc = getBestCode(selectedFunds, 'inception');
  const bestMgmt = getBestCode(selectedFunds, 'managementFee', true);
  const bestAum = getBestCode(selectedFunds, 'aum');

  const colHeaders = selectedFunds.map(f => {
    const safeCode = escapeHtml(f.code);
    return `
    <th>
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
        <button type="button" class="fund-code-link" onclick="openFundDetailModal('${safeCode}')">${safeCode}</button>
        <button class="btn-clear" style="padding:2px 8px;" onclick="toggleCompare('${safeCode}')">Bỏ</button>
      </div>
    </th>
  `;
  }).join('');

  const optionalRows = [];
  if (selectedFunds.some(f => f.aum || f.aumStr)) {
    optionalRows.push(`
      <tr>
        <td class="metric-label">Quy mô quỹ (AUM)</td>
        ${selectedFunds.map(f => {
          const badge = f.code === bestAum ? '<span class="best-badge">Lớn nhất</span>' : '';
          return `<td><span class="m-col-head">${escapeHtml(f.code)}</span><div class="m-col-val"><strong>${escapeHtml(fmtAumShort(f)) || '—'}</strong>${badge}</div></td>`;
        }).join('')}
      </tr>
    `);
  }
  if (selectedFunds.some(f => f.inceptionDate)) {
    optionalRows.push(`
      <tr>
        <td class="metric-label">Ngày thành lập</td>
        ${selectedFunds.map(f => `<td><span class="m-col-head">${escapeHtml(f.code)}</span><div class="m-col-val">${escapeHtml(f.inceptionDate) || '—'}</div></td>`).join('')}
      </tr>
    `);
  }
  if (selectedFunds.some(f => f.riskLevel)) {
    optionalRows.push(`
      <tr>
        <td class="metric-label">Mức độ rủi ro</td>
        ${selectedFunds.map(f => `<td><span class="m-col-head">${escapeHtml(f.code)}</span><div class="m-col-val">${escapeHtml(f.riskLevel) || '—'}</div></td>`).join('')}
      </tr>
    `);
  }
  if (selectedFunds.some(f => f.managementFee !== null && f.managementFee !== undefined)) {
    optionalRows.push(`
      <tr>
        <td class="metric-label">Phí quản lý (%/năm)</td>
        ${selectedFunds.map(f => {
          const badge = f.code === bestMgmt ? '<span class="best-badge">Thấp nhất</span>' : '';
          return `<td><span class="m-col-head">${f.code}</span><div class="m-col-val"><strong>${fmtMgmtFee(f.managementFee)}</strong>${badge}</div></td>`;
        }).join('')}
      </tr>
    `);
  }
  if (selectedFunds.some(f => Array.isArray(f.buyFees) && f.buyFees.length > 0)) {
    optionalRows.push(`
      <tr>
        <td class="metric-label">Phí mua (Fmarket)</td>
        ${selectedFunds.map(f => `<td><span class="m-col-head">${f.code}</span><div class="m-col-val">${formatFeeScheduleHtml(f.buyFees)}</div></td>`).join('')}
      </tr>
    `);
  }
  if (selectedFunds.some(f => Array.isArray(f.sellFees) && f.sellFees.length > 0)) {
    optionalRows.push(`
      <tr>
        <td class="metric-label">Phí bán (theo thời gian giữ)</td>
        ${selectedFunds.map(f => `<td><span class="m-col-head">${f.code}</span><div class="m-col-val">${formatFeeScheduleHtml(f.sellFees)}</div></td>`).join('')}
      </tr>
    `);
  }

  const getHoldingsSummary = (f) => {
    const raw = f.topHoldings || f.holdings;
    if (Array.isArray(raw) && raw.length > 0) {
      return raw.slice(0, 5).map(item => {
        if (typeof item === 'string') return item;
        const c = item.code || item.symbol || item.name || '';
        const p = item.pct !== undefined && item.pct !== null ? item.pct : (item.weight !== undefined ? item.weight : item.ratio);
        return p !== undefined && p !== null ? `${c} (${p}%)` : c;
      }).filter(Boolean).join(', ');
    }
    return null;
  };
  const getAllocSummary = (f) => {
    const raw = f.assetAllocation || f.allocation;
    if (Array.isArray(raw) && raw.length > 0) {
      return raw.map(a => `${a.name || a.code}: ${a.pct}%`).join(' • ');
    }
    return null;
  };

  const allocRow = selectedFunds.some(f => Boolean(getAllocSummary(f)))
    ? `<tr>
        <td class="metric-label">Tỷ trọng tài sản</td>
        ${selectedFunds.map(f => `<td style="font-size:0.83rem; color:#334155;"><span class="m-col-head">${escapeHtml(f.code)}</span><div class="m-col-val">${escapeHtml(getAllocSummary(f)) || '—'}</div></td>`).join('')}
      </tr>`
    : '';

  const holdingsRow = selectedFunds.some(f => Boolean(getHoldingsSummary(f)))
    ? `<tr>
        <td class="metric-label">Top 5 danh mục nắm giữ</td>
        ${selectedFunds.map(f => `<td style="font-size:0.83rem; color:#334155;"><span class="m-col-head">${escapeHtml(f.code)}</span><div class="m-col-val">${escapeHtml(getHoldingsSummary(f)) || '—'}</div></td>`).join('')}
      </tr>`
    : '';

  const ytdRow = selectedFunds.some(f => f.ytd !== null && f.ytd !== undefined)
    ? `<tr>
        <td class="metric-label">Từ đầu năm (YTD)</td>
        ${selectedFunds.map(f => `<td><span class="m-col-head">${f.code}</span><div class="m-col-val">${fmtPct(f.ytd, f.code === bestYtd)}</div></td>`).join('')}
      </tr>`
    : '';

  const y5Row = selectedFunds.some(f => f.y5 !== null && f.y5 !== undefined)
    ? `<tr>
        <td class="metric-label">Lợi nhuận 5 năm</td>
        ${selectedFunds.map(f => `<td><span class="m-col-head">${f.code}</span><div class="m-col-val">${fmtPct(f.y5, f.code === bestY5)}</div></td>`).join('')}
      </tr>`
    : '';

  const overlapHtml = renderPortfolioOverlapHtml(selectedCodes, '🧬 Kiểm tra trùng lặp danh mục');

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
            <th style="width:205px;">Chỉ tiêu so sánh</th>
            ${colHeaders}
          </tr>
        </thead>
        <tbody>
          <tr>
            <td class="metric-label">Tên đầy đủ quỹ</td>
            ${selectedFunds.map(f => `<td style="font-size:0.84rem; color:#475569;"><span class="m-col-head">${escapeHtml(f.code)}</span><div class="m-col-val">${escapeHtml(f.name) || '—'}</div></td>`).join('')}
          </tr>
          <tr>
            <td class="metric-label">Công ty Quản lý Quỹ</td>
            ${selectedFunds.map(f => `<td><span class="m-col-head">${escapeHtml(f.code)}</span><div class="m-col-val"><strong>${escapeHtml(f.company) || '—'}</strong></div></td>`).join('')}
          </tr>
          <tr>
            <td class="metric-label">Phân loại quỹ</td>
            ${selectedFunds.map(f => `<td><span class="m-col-head">${escapeHtml(f.code)}</span><div class="m-col-val"><span class="${getTagClass(f.type)}">${escapeHtml(f.type)}</span></div></td>`).join('')}
          </tr>
          <tr>
            <td class="metric-label">Giá NAV hiện tại</td>
            ${selectedFunds.map(f => `<td><span class="m-col-head">${escapeHtml(f.code)}</span><div class="m-col-val"><strong>${fmtNav(f.nav)}</strong><span class="fund-name">${escapeHtml(f.navDate || '')}</span></div></td>`).join('')}
          </tr>
          ${optionalRows.join('')}
          ${ytdRow}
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
            ${selectedFunds.map(f => `<td><span class="m-col-head">${f.code}</span><div class="m-col-val">${fmtPct(f.y3, f.code === bestY3)}${f.y3Ann !== null && f.y3Ann !== undefined ? `<span class="sub-note">(TB ${Number(f.y3Ann).toFixed(2).replace('.', ',')}%/năm)</span>` : ''}</div></td>`).join('')}
          </tr>
          ${y5Row}
          <tr>
            <td class="metric-label">Từ khi thành lập</td>
            ${selectedFunds.map(f => `<td><span class="m-col-head">${f.code}</span><div class="m-col-val">${fmtPct(f.inception, f.code === bestInc)}</div></td>`).join('')}
          </tr>
          ${allocRow}
          ${holdingsRow}
        </tbody>
      </table>
    </div>
    ${overlapHtml}
  `;
}

/* --- Ý 2: Modal Hồ sơ chi tiết quỹ --- */
function buildDonutSvg(allocList) {
  if (!Array.isArray(allocList) || allocList.length === 0) return '';
  const defaultColors = ['#2563eb', '#059669', '#d97706', '#64748b'];
  const r = 42;
  const c = 2 * Math.PI * r;
  let offset = 0;

  const circles = allocList.map((item, idx) => {
    const pct = Math.max(0, Number(item.pct) || 0);
    const dash = (pct / 100) * c;
    const color = item.color || defaultColors[idx % defaultColors.length];
    const seg = `<circle cx="56" cy="56" r="${r}" fill="transparent" stroke="${color}" stroke-width="18" stroke-dasharray="${dash.toFixed(2)} ${c.toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 56 56)"/>`;
    offset += dash;
    return seg;
  }).join('');

  const legend = allocList.map((item, idx) => {
    const color = item.color || defaultColors[idx % defaultColors.length];
    return `<div class="donut-legend-item"><span class="donut-dot" style="background:${color};"></span><span>${escapeHtml(item.name || item.code)}: <strong>${Number(item.pct).toFixed(2).replace('.', ',')}%</strong></span></div>`;
  }).join('');

  return `
    <div class="fund-donut-wrap">
      <svg width="112" height="112" viewBox="0 0 112 112">${circles}</svg>
      <div class="fund-donut-legend">${legend}</div>
    </div>
  `;
}

function openFundDetailModal(code) {
  const f = getFundByCode(code);
  const modal = document.getElementById('fund-detail-modal');
  const titleEl = document.getElementById('fund-modal-title');
  const badgeEl = document.getElementById('fund-modal-badge');
  const bodyEl = document.getElementById('fund-modal-body');
  if (!f || !modal || !bodyEl) return;

  if (badgeEl) badgeEl.innerText = `${f.type}${f.riskLevel ? ' • Rủi ro: ' + f.riskLevel : ''}`;
  if (titleEl) titleEl.innerText = `${f.code} — ${f.name || ''}`;

  const aumTxt = fmtAumShort(f) || 'Chưa công bố';
  const buyMinTxt = f.buyMin ? fmtNav(f.buyMin) : 'Theo quy định quỹ';
  const tradingTxt = Array.isArray(f.tradingDays) && f.tradingDays.length > 0 ? f.tradingDays.join(', ') : 'Đang cập nhật';
  const isCompared = selectedCodes.includes(f.code);
  const hasHist = Boolean(window.HISTORY_DATA && window.HISTORY_DATA.assets && window.HISTORY_DATA.assets[f.code]);

  const perfItems = [
    ['1 tháng', f.m1],
    ['3 tháng', f.m3],
    ['6 tháng', f.m6],
    ['Từ đầu năm (YTD)', f.ytd],
    ['1 năm', f.y1],
    ['3 năm', f.y3],
    ['5 năm', f.y5],
    ['Từ thành lập', f.inception]
  ].filter(([, val]) => val !== null && val !== undefined);

  const perfHtml = perfItems.map(([lbl, val]) => `
    <div class="fm-perf-box">
      <span class="fm-perf-lbl">${lbl}</span>
      <span class="fm-perf-val">${fmtPct(val)}</span>
    </div>
  `).join('');

  const allocHtml = Array.isArray(f.assetAllocation) && f.assetAllocation.length > 0
    ? `<div class="fm-section"><h4>🍰 Cơ cấu phân bổ tài sản</h4>${buildDonutSvg(f.assetAllocation)}</div>`
    : '';

  const holdingsHtml = Array.isArray(f.topHoldings) && f.topHoldings.length > 0
    ? `<div class="fm-section">
        <h4>🏆 Top ${f.topHoldings.length} cổ phiếu / tài sản nắm giữ lớn nhất</h4>
        <div class="fm-holdings-grid">
          ${f.topHoldings.map((h, i) => `
            <div class="fm-holding-row">
              <span><strong>${i + 1}. ${escapeHtml(h.code)}</strong> <small style="color:#64748b;">${escapeHtml(h.industry)}</small></span>
              <strong>${h.pct !== null && h.pct !== undefined ? Number(h.pct).toFixed(2).replace('.', ',') + '%' : '—'}</strong>
            </div>
          `).join('')}
        </div>
      </div>`
    : '';

  const industriesHtml = Array.isArray(f.industries) && f.industries.length > 0
    ? `<div class="fm-section">
        <h4>🏭 Phân bổ theo ngành</h4>
        <div class="fm-ind-list">
          ${f.industries.slice(0, 8).map(ind => `
            <div class="fm-ind-item">
              <div class="fm-ind-top"><span>${escapeHtml(ind.name)}</span><strong>${Number(ind.pct).toFixed(2).replace('.', ',')}%</strong></div>
              <div class="fm-ind-bar"><div style="width:${Math.min(100, Number(ind.pct) || 0)}%;"></div></div>
            </div>
          `).join('')}
        </div>
      </div>`
    : '';

  const validDocs = Array.isArray(f.documents)
    ? f.documents
        .map(doc => ({ ...doc, safeUrl: safeHttpUrl(doc && doc.url) }))
        .filter(doc => Boolean(doc.safeUrl))
    : [];

  const docsHtml = validDocs.length > 0
    ? `<div class="fm-section">
        <h4>📄 Tài liệu pháp lý quỹ</h4>
        <div class="fm-docs-row">
          ${validDocs.map(doc => `<a href="${escapeHtml(doc.safeUrl)}" target="_blank" rel="noopener noreferrer" class="fm-doc-link">📎 ${escapeHtml(doc.name)}${doc.applyAt ? ` (${escapeHtml(doc.applyAt)})` : ''}</a>`).join('')}
        </div>
      </div>`
    : '';

  const safeWebsite = safeHttpUrl(f.website);
  const safeCode = escapeHtml(f.code);

  bodyEl.innerHTML = `
    <div class="fm-actions-top">
      ${hasHist ? `<button type="button" class="btn-share-action primary-share" onclick="closeFundDetailModal(); backtestSingleFund('${safeCode}')">🧪 Backtest lịch sử ${safeCode}</button>` : ''}
      <button type="button" class="btn-share-action" onclick="toggleCompare('${safeCode}'); openFundDetailModal('${safeCode}')">${isCompared ? '✓ Đang trong bảng so sánh (Bỏ chọn)' : '⚖️ Thêm vào bảng so sánh'}</button>
      ${safeWebsite ? `<a href="${escapeHtml(safeWebsite)}" target="_blank" rel="noopener noreferrer" class="btn-share-action">🌐 Trang chủ quỹ ↗</a>` : ''}
    </div>

    <div class="fm-kpi-grid">
      <div class="fm-kpi"><span class="fm-kpi-lbl">Giá NAV (${escapeHtml(f.navDate || 'mới nhất')})</span><strong>${fmtNav(f.nav)}</strong></div>
      <div class="fm-kpi"><span class="fm-kpi-lbl">Quy mô quỹ (AUM)</span><strong>${escapeHtml(aumTxt)}</strong></div>
      <div class="fm-kpi"><span class="fm-kpi-lbl">Phí quản lý / năm</span><strong>${fmtMgmtFee(f.managementFee)}</strong></div>
      <div class="fm-kpi"><span class="fm-kpi-lbl">Ngày thành lập</span><strong>${escapeHtml(f.inceptionDate || '—')}</strong></div>
    </div>

    <div class="fm-section">
      <h4>🏛️ Pháp lý "Kiềng 3 chân" & Vận hành</h4>
      <div class="fm-legal-grid">
        <div><span>Công ty QLQ:</span> <strong>${escapeHtml(f.companyFull || f.company || '—')}</strong></div>
        <div><span>Ngân hàng giám sát:</span> <strong>${escapeHtml(f.supervisoryBank || 'Đang cập nhật')}</strong></div>
        <div><span>Lưu ký tập trung:</span> <strong>${escapeHtml(f.depository || 'VSD')}</strong></div>
        <div><span>Mua tối thiểu:</span> <strong>${buyMinTxt}</strong></div>
        <div><span>Ngày khớp lệnh:</span> <strong>${escapeHtml(tradingTxt)}</strong></div>
        <div><span>Chốt sổ lệnh:</span> <strong>${f.closedOrderAt ? escapeHtml(f.closedOrderAt) : '—'}${f.completeDays ? ` (Hoàn tất T+${f.completeDays})` : ''}</strong></div>
      </div>
    </div>

    <div class="fm-section">
      <h4>💰 Biểu phí giao dịch trên Fmarket</h4>
      <div class="fm-fee-grid">
        <div class="fm-fee-box"><span>Phí mua:</span> ${formatFeeScheduleHtml(f.buyFees, 'Đang cập nhật')}</div>
        <div class="fm-fee-box"><span>Phí bán (theo thời gian giữ):</span> ${formatFeeScheduleHtml(f.sellFees, 'Đang cập nhật')}</div>
      </div>
    </div>

    <div class="fm-section">
      <h4>📈 Hiệu suất tăng trưởng NAV</h4>
      <div class="fm-perf-grid">${perfHtml}</div>
    </div>

    ${allocHtml}
    ${holdingsHtml}
    ${industriesHtml}
    ${f.description ? `<div class="fm-section"><h4>📝 Chiến lược đầu tư</h4><p class="fm-desc">${escapeHtml(f.description)}</p></div>` : ''}
    ${docsHtml}
  `;

  modal.classList.add('open');
  document.body.style.overflow = 'hidden';
}

function closeFundDetailModal() {
  const modal = document.getElementById('fund-detail-modal');
  if (modal) modal.classList.remove('open');
  document.body.style.overflow = '';
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeFundDetailModal();
});

function renderFunds() {
  const keyword = (document.getElementById('search-input')?.value || '').trim().toLowerCase();
  const companyFilter = document.getElementById('company-filter')?.value || 'ALL';
  const riskFilter = document.getElementById('risk-filter')?.value || 'ALL';
  const sortBy = document.getElementById('sort-select')?.value || 'y1';

  let list = liveData.funds.filter(f => {
    const matchType = currentType === 'ALL' || f.type === currentType;
    const matchComp = companyFilter === 'ALL' || f.company === companyFilter;
    const matchRisk = riskFilter === 'ALL' || f.riskLevel === riskFilter;
    const matchKey = !keyword ||
      (f.code && f.code.toLowerCase().includes(keyword)) ||
      (f.name && f.name.toLowerCase().includes(keyword)) ||
      (f.company && f.company.toLowerCase().includes(keyword));
    return matchType && matchComp && matchRisk && matchKey;
  });

  const isAscSort = sortBy === 'managementFee';
  const getSortVal = (item) => {
    const raw = item[sortBy];
    if (raw !== null && raw !== undefined && raw !== '' && !isNaN(Number(raw))) return Number(raw);
    return isAscSort ? 999999 : -999999;
  };
  list.sort((a, b) => isAscSort ? (getSortVal(a) - getSortVal(b)) : (getSortVal(b) - getSortVal(a)));

  // Cột thứ 4 tự động hiển thị đúng khung thời gian đang sắp xếp nếu người dùng chọn y5/ytd/m3/m1
  const dynamicColMap = {
    y5: { key: 'y5', label: '5 năm' },
    ytd: { key: 'ytd', label: 'YTD' },
    m3: { key: 'm3', label: '3 tháng' },
    m1: { key: 'm1', label: '1 tháng' }
  };
  const col4 = dynamicColMap[sortBy] || { key: 'inception', label: 'Từ thành lập' };
  const thCol4 = document.getElementById('th-col-4');
  if (thCol4) thCol4.innerText = col4.label;

  const isMobile = window.innerWidth <= 768;
  const moreWrap = document.getElementById('mobile-more-wrap');
  const moreBtn = document.getElementById('btn-more-funds');
  let visibleList = list;

  if (isMobile && !keyword && companyFilter === 'ALL' && riskFilter === 'ALL' && list.length > MOBILE_INITIAL_LIMIT) {
    moreWrap?.classList.add('has-more');
    if (!showAllMobileFunds) {
      visibleList = list.slice(0, MOBILE_INITIAL_LIMIT);
      if (moreBtn) moreBtn.innerText = `Xem thêm ${list.length - MOBILE_INITIAL_LIMIT} quỹ mở khác ↓`;
    } else {
      if (moreBtn) moreBtn.innerText = `Thu gọn danh sách (về ${MOBILE_INITIAL_LIMIT} quỹ đầu) ↑`;
    }
  } else {
    moreWrap?.classList.remove('has-more');
  }

  const maxReached = selectedCodes.length >= 3;
  const tbody = document.getElementById('fund-tbody');
  if (!tbody) return;

  if (visibleList.length === 0) {
    tbody.innerHTML = `<tr><td colspan="10" style="text-align:center; padding:24px; color:#64748b;">Không tìm thấy quỹ nào phù hợp bộ lọc hiện tại.</td></tr>`;
    return;
  }

  tbody.innerHTML = visibleList.map(f => {
    const isChecked = selectedCodes.includes(f.code);
    const disabledAttr = (!isChecked && maxReached) ? 'disabled' : '';
    const safeCode = escapeHtml(f.code);
    const hasHist = Boolean(window.HISTORY_DATA && window.HISTORY_DATA.assets && window.HISTORY_DATA.assets[f.code]);
    const btBtnHtml = hasHist
      ? `<button type="button" class="btn-mini-bt" onclick="backtestSingleFund('${safeCode}')" title="Chạy giả lập DCA lịch sử cho quỹ ${safeCode}">🧪 Backtest</button>`
      : '';
    const detailBtnHtml = `<button type="button" class="btn-mini-detail" onclick="openFundDetailModal('${safeCode}')" title="Xem hồ sơ AUM, biểu phí & Top 10 danh mục ${safeCode}">🔍 Hồ sơ</button>`;
    const sparkHtml = renderSparklineSvg(f.code);
    const aumTxt = fmtAumShort(f);
    const aumBadge = aumTxt ? `<span class="fund-aum-note">AUM: ${escapeHtml(aumTxt)}</span>` : '';
    const riskNote = f.riskLevel ? `<span class="fund-name">${escapeHtml(f.riskLevel)}</span>` : '';

    return `
      <tr class="${isChecked ? 'selected-row' : ''}">
        <td class="chk-cell">
          <input
            type="checkbox"
            class="fund-chk"
            ${isChecked ? 'checked' : ''}
            ${disabledAttr}
            onchange="toggleCompare('${safeCode}')"
            title="Chọn để so sánh quỹ ${safeCode}"
          />
        </td>
        <td>
          <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
            <button type="button" class="fund-code-link" onclick="openFundDetailModal('${safeCode}')">${safeCode}</button>
            ${sparkHtml}
          </div>
          <div style="display:flex; align-items:center; gap:5px; flex-wrap:wrap; margin-top:4px;">
            ${detailBtnHtml}
            ${btBtnHtml}
          </div>
          <span class="fund-name">${escapeHtml(f.name || '')}</span>
        </td>
        <td>
          <div>${escapeHtml(f.company || '—')}</div>
          ${aumBadge}
        </td>
        <td>
          <span class="${getTagClass(f.type)}">${escapeHtml(f.type)}</span>
          ${riskNote}
        </td>
        <td><strong>${fmtNav(f.nav)}</strong><span class="fund-name">${escapeHtml(f.navDate || '')}</span></td>
        <td data-label="Phí QL">${fmtMgmtFee(f.managementFee)}</td>
        <td data-label="6 tháng">${fmtPct(f.m6)}</td>
        <td data-label="1 năm">${fmtPct(f.y1)}</td>
        <td data-label="3 năm">${fmtPct(f.y3)}</td>
        <td data-label="${col4.label}">${fmtPct(f[col4.key])}</td>
      </tr>
    `;
  }).join('');
}
