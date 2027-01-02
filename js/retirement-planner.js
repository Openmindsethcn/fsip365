/* FSIP365 - Cong cu thu 6: Ke hoach Tu do Tai chinh & Nghi huu 4% */

let retireChartInstance = null;

function retireReadNum(id, fallback) {
  const el = document.getElementById(id);
  if (!el) return fallback;
  const raw = String(el.value).trim();
  if (raw === '') return fallback;
  const num = parseFloat(raw);
  return Number.isFinite(num) ? num : fallback;
}

function retireClamp(val, min, max) {
  return Math.min(Math.max(val, min), max);
}

function retireFmt(val) {
  const n = Math.round(Number(val) || 0);
  if (typeof fmt === 'function') return fmt(n);
  return n.toLocaleString('vi-VN') + ' đ';
}

function retireFmtCompact(val) {
  const num = Number(val) || 0;
  const abs = Math.abs(num);
  const sign = num < 0 ? '-' : '';
  if (abs >= 1e9) {
    return `${sign}${(abs / 1e9).toFixed(2).replace('.', ',')} tỷ`;
  }
  if (abs >= 1e6) {
    return `${sign}${(abs / 1e6).toFixed(1).replace('.', ',')} triệu`;
  }
  if (typeof fmtMoneyCompact === 'function') return fmtMoneyCompact(num);
  return retireFmt(num);
}

function getRetireRiskProfile(ratePct) {
  if (ratePct <= 9) {
    return {
      label: 'Thận trọng / Trái phiếu',
      shortLabel: 'Thận trọng',
      cls: 'risk-low'
    };
  }
  if (ratePct <= 13) {
    return {
      label: 'Khả thi / Cổ phiếu dài hạn',
      shortLabel: 'Khả thi',
      cls: 'risk-mid'
    };
  }
  return {
    label: 'Lạc quan / Rủi ro cao',
    shortLabel: 'Lạc quan',
    cls: 'risk-high'
  };
}

function toggleRetireAdvanced() {
  const panel = document.getElementById('retire-adv-panel');
  const btn = document.getElementById('retire-btn-adv');
  if (!panel || !btn) return;
  const isOpen = panel.classList.toggle('open');
  btn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
  btn.innerHTML = isOpen
    ? '⚙️ Ẩn tùy chọn nâng cao ↑'
    : '⚙️ Tùy chọn nâng cao (Lạm phát, Tăng mức góp, Thuế & Tỷ lệ rút) ↓';
}

function toggleRetireTable() {
  const wrap = document.getElementById('retire-table-wrap');
  const btn = document.getElementById('retire-btn-table');
  if (!wrap || !btn) return;
  const isOpen = wrap.classList.toggle('open');
  btn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
  btn.innerHTML = isOpen
    ? '📋 Ẩn bảng chi tiết dòng tiền từng năm ↑'
    : '📋 Xem chi tiết dòng tiền từng năm ↓';
}

function setRetireInflation(val) {
  const el = document.getElementById('retire-inflation');
  if (!el) return;
  el.value = val;
  calcRetirement();
}

function setRetireQuick(id, val) {
  const el = document.getElementById(id);
  if (!el) return;
  el.value = val;
  calcRetirement();
}

function updateRetireQuickActiveStates(infPct) {
  const realBtn = document.getElementById('retire-inf-zero-btn');
  const defBtn = document.getElementById('retire-inf-def-btn');
  if (realBtn) realBtn.classList.toggle('active-pill', Math.abs(infPct) < 0.001);
  if (defBtn) defBtn.classList.toggle('active-pill', Math.abs(infPct - 3.5) < 0.001);
}

/* --- Plugin vẽ mốc tuổi nghỉ hưu dọc trên biểu đồ vòng đời 2 giai đoạn --- */
const retirePhaseMarkerPlugin = {
  id: 'retirePhaseMarker',
  afterDatasetsDraw(chart) {
    const markerIndex = chart.$retireMarkerIndex;
    if (typeof markerIndex !== 'number' || markerIndex < 0) return;
    const xScale = chart.scales && chart.scales.x;
    const { chartArea, ctx } = chart;
    if (!xScale || !chartArea || markerIndex >= chart.data.labels.length) return;

    const x = xScale.getPixelForValue(markerIndex);
    if (!Number.isFinite(x)) return;

    ctx.save();
    ctx.beginPath();
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.moveTo(x, chartArea.top);
    ctx.lineTo(x, chartArea.bottom);
    ctx.stroke();
    ctx.setLineDash([]);

    const label = chart.$retireMarkerLabel || 'Nghỉ hưu';
    ctx.font = "700 11px 'Be Vietnam Pro', sans-serif";
    const textW = ctx.measureText(label).width;
    const padX = 7;
    const boxW = textW + padX * 2;
    const boxH = 20;
    let boxX = x - boxW / 2;
    if (boxX < chartArea.left + 2) boxX = chartArea.left + 2;
    if (boxX + boxW > chartArea.right - 2) boxX = chartArea.right - boxW - 2;
    const boxY = chartArea.top + 6;

    ctx.fillStyle = '#0f172a';
    if (ctx.roundRect) {
      ctx.beginPath();
      ctx.roundRect(boxX, boxY, boxW, boxH, 6);
      ctx.fill();
    } else {
      ctx.fillRect(boxX, boxY, boxW, boxH);
    }

    ctx.fillStyle = '#fde68a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, boxX + boxW / 2, boxY + boxH / 2 + 0.5);
    ctx.restore();
  }
};

function renderRetireChart(labels, accSeries, retSeries, realSeries, principalSeries, retireIndex, retireAge) {
  if (typeof Chart === 'undefined') return;
  if (!document.getElementById('pane-retire')?.classList.contains('active')) return;
  const canvas = document.getElementById('retireChart');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  if (retireChartInstance) {
    retireChartInstance.data.labels = labels;
    retireChartInstance.data.datasets[0].data = accSeries;
    retireChartInstance.data.datasets[1].data = retSeries;
    retireChartInstance.data.datasets[2].data = realSeries;
    retireChartInstance.data.datasets[3].data = principalSeries;
    retireChartInstance.$retireMarkerIndex = retireIndex;
    retireChartInstance.$retireMarkerLabel = `Nghỉ hưu (${retireAge}t)`;
    retireChartInstance.update('none');
    return;
  }

  retireChartInstance = new Chart(ctx, {
    type: 'line',
    data: {
      labels: labels,
      datasets: [
        {
          label: 'Tài sản tích lũy (danh nghĩa)',
          data: accSeries,
          borderColor: '#059669',
          backgroundColor: 'rgba(5, 150, 105, 0.12)',
          borderWidth: 2.6,
          fill: true,
          tension: 0.22,
          pointRadius: 2,
          pointHoverRadius: 5,
          spanGaps: false
        },
        {
          label: 'Tài sản giai đoạn hưu trí (danh nghĩa)',
          data: retSeries,
          borderColor: '#2563eb',
          backgroundColor: 'rgba(37, 99, 235, 0.10)',
          borderWidth: 2.6,
          fill: true,
          tension: 0.22,
          pointRadius: 2,
          pointHoverRadius: 5,
          spanGaps: false
        },
        {
          label: 'Sức mua tương đương hôm nay',
          data: realSeries,
          borderColor: '#d97706',
          backgroundColor: 'transparent',
          borderWidth: 2,
          borderDash: [6, 4],
          fill: false,
          tension: 0.22,
          pointRadius: 0,
          pointHoverRadius: 4
        },
        {
          label: 'Vốn gốc tự đóng',
          data: principalSeries,
          borderColor: '#64748b',
          backgroundColor: 'transparent',
          borderWidth: 1.8,
          borderDash: [3, 3],
          fill: false,
          tension: 0.12,
          pointRadius: 0,
          pointHoverRadius: 4,
          spanGaps: false
        }
      ]
    },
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
            padding: 12
          }
        },
        tooltip: {
          backgroundColor: '#0f172a',
          titleFont: { family: "'Be Vietnam Pro', sans-serif", size: 13 },
          bodyFont: { family: "'Be Vietnam Pro', sans-serif", size: 12 },
          padding: 12,
          filter: function(item) {
            return item.parsed && item.parsed.y !== null && item.parsed.y !== undefined;
          },
          callbacks: {
            label: function(context) {
              return ' ' + context.dataset.label + ': ' + retireFmt(context.parsed.y);
            }
          }
        }
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: {
            font: { family: "'Be Vietnam Pro', sans-serif", size: 11 },
            maxTicksLimit: 12
          }
        },
        y: {
          beginAtZero: true,
          grid: { color: '#f1f5f9' },
          ticks: {
            font: { family: "'Be Vietnam Pro', sans-serif", size: 11 },
            callback: function(value) {
              return typeof fmtShort === 'function' ? fmtShort(value) : retireFmtCompact(value);
            }
          }
        }
      }
    },
    plugins: [retirePhaseMarkerPlugin]
  });

  retireChartInstance.$retireMarkerIndex = retireIndex;
  retireChartInstance.$retireMarkerLabel = `Nghỉ hưu (${retireAge}t)`;
  retireChartInstance.update('none');
}

function renderRetireTable(rows) {
  const tbody = document.getElementById('retire-table-body');
  if (!tbody) return;

  if (!rows.length) {
    tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; color:var(--muted); padding:16px;">Chưa có dữ liệu dòng tiền để hiển thị.</td></tr>';
    return;
  }

  const html = rows.map(row => {
    const isAcc = row.phase === 'acc';
    const isRetireStart = row.isRetireMilestone;
    const rowCls = isRetireStart ? ' class="retire-milestone-row"' : (isAcc ? '' : ' class="retire-withdraw-row"');
    const phaseTag = isAcc
      ? '<span class="retire-phase-tag phase-acc">Tích lũy</span>'
      : '<span class="retire-phase-tag phase-ret">Hưu trí</span>';
    const flowStr = isAcc
      ? `<span class="pos">+${retireFmt(row.flow)}</span>`
      : `<span class="neg">-${retireFmt(row.flow)}</span>${row.tax > 0 ? `<small class="retire-tax-note">Gồm thuế 0,1%: ${retireFmt(row.tax)}</small>` : ''}`;
    const interestCls = row.interest >= 0 ? 'pos' : 'neg';
    const interestSign = row.interest >= 0 ? '+' : '';
    const depletedStyle = (!isAcc && row.endNominal <= 0) ? ' style="color:var(--red); font-weight:700;"' : '';

    return `<tr${rowCls}>
      <td><strong>${row.age} tuổi</strong> ${phaseTag}</td>
      <td>${retireFmt(row.startBal)}</td>
      <td>${flowStr}</td>
      <td class="${interestCls}">${interestSign}${retireFmt(row.interest)}</td>
      <td${depletedStyle}><strong>${retireFmt(row.endNominal)}</strong></td>
      <td style="color:#475569;">${retireFmt(row.endReal)}</td>
    </tr>`;
  }).join('');

  tbody.innerHTML = html;
}

function calcRetirement() {
  // Đọc & chuẩn hóa dữ liệu đầu vào
  const rawAgeNow = Math.round(retireReadNum('retire-age-now', 30));
  const rawAgeRetire = Math.round(retireReadNum('retire-age-target', 60));
  const rawLifeExp = Math.round(retireReadNum('retire-life-exp', 85));

  const ageNow = retireClamp(rawAgeNow, 15, 95);
  const ageRetire = retireClamp(rawAgeRetire, 16, 100);
  const lifeExp = retireClamp(rawLifeExp, 20, 110);

  const initial = Math.max(0, retireReadNum('retire-initial', 100000000));
  const expenseMonthly = Math.max(0, retireReadNum('retire-expense', 15000000));
  const rateAccPct = retireClamp(retireReadNum('retire-rate-acc', 11), 7, 18);

  const infPct = retireClamp(retireReadNum('retire-inflation', 3.5), 0, 20);
  const stepUpPct = retireClamp(retireReadNum('retire-stepup', 0), 0, 25);
  const ratePostPct = retireClamp(retireReadNum('retire-rate-post', 7), 0, 25);
  const swrPct = retireClamp(retireReadNum('retire-swr', 4), 3, 6);
  const taxRate = 0.001; // Thuế TNCN bán chứng chỉ quỹ 0,1%

  // Cập nhật gợi ý tiền & thanh trượt ngay lập tức
  if (typeof updateMoneyHint === 'function') {
    updateMoneyHint('hint-retire-initial', initial);
    updateMoneyHint('hint-retire-expense', expenseMonthly);
  }
  updateRetireQuickActiveStates(infPct);

  const rateValEl = document.getElementById('retire-rate-acc-val');
  if (rateValEl) {
    rateValEl.innerText = `${rateAccPct.toFixed(1).replace('.', ',')}%/năm`;
  }

  const riskProfile = getRetireRiskProfile(rateAccPct);
  const riskBadgeEl = document.getElementById('retire-risk-badge');
  if (riskBadgeEl) {
    riskBadgeEl.className = `retire-risk-badge ${riskProfile.cls}`;
    riskBadgeEl.innerText = riskProfile.label;
  }

  // Cảnh báo nhập liệu tuổi nếu không hợp lệ
  const warnBox = document.getElementById('retire-warning');
  const warnings = [];
  if (ageRetire <= ageNow) {
    warnings.push('Tuổi dự kiến nghỉ hưu nên lớn hơn tuổi hiện tại để lập lộ trình tích lũy hàng tháng.');
  }
  if (lifeExp <= ageRetire) {
    warnings.push('Tuổi thọ dự kiến cần lớn hơn tuổi nghỉ hưu để mô phỏng giai đoạn rút tiền.');
  }
  if (warnBox) {
    if (warnings.length) {
      warnBox.style.display = 'block';
      warnBox.innerHTML = '⚠️ ' + warnings.join(' ');
    } else {
      warnBox.style.display = 'none';
      warnBox.innerHTML = '';
    }
  }

  const effectiveRetire = Math.max(ageNow, ageRetire);
  const yearsAcc = Math.max(0, effectiveRetire - ageNow);
  const yearsRet = Math.max(0, lifeExp - effectiveRetire);

  const inf = infPct / 100;
  const stepUp = stepUpPct / 100;
  const swr = swrPct / 100;
  const rAcc = Math.pow(1 + rateAccPct / 100, 1 / 12) - 1;
  const rPost = Math.pow(1 + ratePostPct / 100, 1 / 12) - 1;

  // Quy tắc 4% (hoặc SWR tùy chỉnh)
  const annualExpenseNow = expenseMonthly * 12;
  const targetReal = swr > 0 ? annualExpenseNow / swr : 0;
  const targetNominal = targetReal * Math.pow(1 + inf, yearsAcc);
  const multiplierText = (1 / swr).toFixed(1).replace(/\.0$/, '').replace('.', ',');

  // Tính ngược số tiền cần đóng đều hàng tháng (SIP) — đồng nhất đầu tháng như calcSIP()
  const totalAccMonths = yearsAcc * 12;
  const fvInitial = initial * Math.pow(1 + rAcc, totalAccMonths);

  let pmtFirstYear = 0;
  let isCoastFire = false;
  let shortfallNow = 0;

  if (targetNominal > 0 && fvInitial >= targetNominal) {
    isCoastFire = true;
    pmtFirstYear = 0;
  } else if (targetNominal > fvInitial) {
    if (yearsAcc === 0) {
      shortfallNow = targetNominal - initial;
      pmtFirstYear = 0;
    } else {
      let unitFV = 0;
      for (let y = 1; y <= yearsAcc; y++) {
        const factor = Math.pow(1 + stepUp, y - 1);
        for (let m = 0; m < 12; m++) {
          unitFV = (unitFV + factor) * (1 + rAcc);
        }
      }
      pmtFirstYear = unitFV > 0 ? (targetNominal - fvInitial) / unitFV : 0;
    }
  }

  // Mô phỏng vòng đời 2 giai đoạn theo từng năm
  const labels = [`${ageNow} tuổi`];
  const accSeries = [Math.round(initial)];
  const retSeries = [yearsAcc === 0 ? Math.round(initial) : null];
  const realSeries = [Math.round(initial)];
  const principalSeries = [Math.round(initial)];
  const rows = [];

  let bal = initial;
  let cumPrincipal = initial;

  // Giai đoạn 1: Tích lũy
  for (let y = 1; y <= yearsAcc; y++) {
    const startBal = bal;
    const yearPMT = pmtFirstYear * Math.pow(1 + stepUp, y - 1);
    let contribYear = 0;

    for (let m = 0; m < 12; m++) {
      bal = (bal + yearPMT) * (1 + rAcc);
      contribYear += yearPMT;
      cumPrincipal += yearPMT;
    }

    const interestYear = bal - startBal - contribYear;
    const endReal = bal / Math.pow(1 + inf, y);
    const age = ageNow + y;

    rows.push({
      age,
      phase: 'acc',
      isRetireMilestone: y === yearsAcc,
      startBal,
      flow: contribYear,
      tax: 0,
      interest: interestYear,
      endNominal: bal,
      endReal
    });

    labels.push(`${age} tuổi`);
    accSeries.push(Math.round(bal));
    retSeries.push(y === yearsAcc ? Math.round(bal) : null);
    realSeries.push(Math.round(endReal));
    principalSeries.push(Math.round(cumPrincipal));
  }

  const balanceAtRetire = bal;
  const totalPrincipal = cumPrincipal;
  const totalProfit = Math.max(0, balanceAtRetire - totalPrincipal);

  // Giai đoạn 2: Rút tiền hưu trí (tính cả lạm phát & thuế TNCN bán CCQ 0,1%)
  let depleteAgeExact = null;
  let totalTaxPaid = 0;

  for (let y = 1; y <= yearsRet; y++) {
    const tFromNow = yearsAcc + y;
    const age = effectiveRetire + y;
    const startBal = bal;

    // Chi tiêu năm đầu nghỉ hưu khớp đúng SWR × targetNominal
    const annualNetNeed = annualExpenseNow * Math.pow(1 + inf, yearsAcc + y - 1);
    const annualGrossWithdraw = annualNetNeed / (1 - taxRate);
    const monthlyGross = annualGrossWithdraw / 12;

    let withdrawYear = 0;
    let taxYear = 0;

    for (let m = 1; m <= 12; m++) {
      if (bal <= 0) {
        bal = 0;
        break;
      }
      if (bal <= monthlyGross) {
        withdrawYear += bal;
        taxYear += bal * taxRate;
        bal = 0;
        if (depleteAgeExact === null) {
          depleteAgeExact = effectiveRetire + y - 1 + (m / 12);
        }
      } else {
        bal -= monthlyGross;
        withdrawYear += monthlyGross;
        taxYear += monthlyGross * taxRate;
        bal *= (1 + rPost);
      }
    }

    totalTaxPaid += taxYear;

    const interestYear = bal - startBal + withdrawYear;
    const endReal = bal / Math.pow(1 + inf, tFromNow);

    rows.push({
      age,
      phase: 'ret',
      isRetireMilestone: false,
      startBal,
      flow: withdrawYear,
      tax: taxYear,
      interest: interestYear,
      endNominal: bal,
      endReal
    });

    labels.push(`${age} tuổi`);
    accSeries.push(null);
    retSeries.push(Math.round(bal));
    realSeries.push(Math.round(endReal));
    principalSeries.push(null);
  }

  const finalBalanceNom = bal;
  const finalBalanceReal = yearsRet > 0 ? bal / Math.pow(1 + inf, yearsAcc + yearsRet) : bal / Math.pow(1 + inf, yearsAcc);

  // ================= CẬP NHẬT 4 THẺ KPI CHÍNH =================
  // KPI 1: Số tiền cần đóng mỗi tháng
  const kpiSipEl = document.getElementById('retire-kpi-sip');
  const kpiSipNoteEl = document.getElementById('retire-kpi-sip-note');
  const coastBannerEl = document.getElementById('retire-coast-banner');

  if (kpiSipEl) {
    if (isCoastFire) {
      kpiSipEl.innerText = '0 đ / tháng';
    } else if (yearsAcc === 0 && shortfallNow > 0) {
      kpiSipEl.innerText = `Thiếu ${retireFmtCompact(shortfallNow)}`;
    } else {
      kpiSipEl.innerText = `${retireFmt(pmtFirstYear)} / tháng`;
    }
  }

  if (kpiSipNoteEl) {
    if (isCoastFire) {
      kpiSipNoteEl.innerHTML = `Vốn ${retireFmtCompact(initial)} tự sinh lời ${rateAccPct.toFixed(1).replace('.', ',')}%/năm dự kiến đạt <strong>${retireFmtCompact(fvInitial)}</strong> ở tuổi ${effectiveRetire}.`;
    } else if (yearsAcc === 0 && shortfallNow > 0) {
      kpiSipNoteEl.innerText = `Cần bổ sung thêm vốn ngay hoặc tăng tuổi dự kiến nghỉ hưu.`;
    } else if (stepUpPct > 0) {
      const lastYearPmt = pmtFirstYear * Math.pow(1 + stepUp, Math.max(0, yearsAcc - 1));
      kpiSipNoteEl.innerHTML = `Mức đóng <strong>năm đầu tiên</strong> (tăng +${stepUpPct}%/năm; năm cuối ~${retireFmtCompact(lastYearPmt)}/tháng).`;
    } else {
      kpiSipNoteEl.innerHTML = `Đóng đều trong <strong>${yearsAcc} năm</strong> (${totalAccMonths} tháng) với kỳ vọng ${rateAccPct.toFixed(1).replace('.', ',')}%/năm.`;
    }
  }

  if (coastBannerEl) {
    if (isCoastFire && yearsAcc > 0) {
      coastBannerEl.style.display = 'block';
      coastBannerEl.innerHTML = `🎉 <strong>Chúc mừng! Bạn đã đạt ngưỡng Đủ vốn sớm (Coast FIRE)!</strong> Với <strong>${retireFmt(initial)}</strong> đang có và lợi nhuận kỳ vọng <strong>${rateAccPct.toFixed(1).replace('.', ',')}%/năm</strong>, tài sản có thể tự tăng trưởng lên <strong>${retireFmt(fvInitial)}</strong> ở tuổi ${effectiveRetire} (vượt mục tiêu ${retireFmt(targetNominal)}) mà không cần góp thêm hàng tháng.`;
    } else if (isCoastFire && yearsAcc === 0) {
      coastBannerEl.style.display = 'block';
      coastBannerEl.innerHTML = `🎉 <strong>Bạn đã sẵn sàng nghỉ hưu ngay!</strong> Vốn hiện có <strong>${retireFmt(initial)}</strong> đã đạt hoặc vượt mục tiêu <strong>${retireFmt(targetNominal)}</strong>.`;
    } else {
      coastBannerEl.style.display = 'none';
      coastBannerEl.innerHTML = '';
    }
  }

  // KPI 2: Quỹ hưu trí mục tiêu
  const kpiTargetNomEl = document.getElementById('retire-kpi-target-nom');
  const kpiTargetRealEl = document.getElementById('retire-kpi-target-real');
  const kpiTargetMetaEl = document.getElementById('retire-kpi-target-meta');

  if (kpiTargetNomEl) kpiTargetNomEl.innerText = retireFmt(targetNominal);
  if (kpiTargetRealEl) kpiTargetRealEl.innerText = `Sức mua hôm nay: ${retireFmt(targetReal)}`;
  if (kpiTargetMetaEl) {
    kpiTargetMetaEl.innerText = `Gấp ${multiplierText}× chi tiêu năm (quy tắc rút ${swrPct.toFixed(1).replace('.', ',')}%/năm, lạm phát ${infPct.toFixed(1).replace('.', ',')}%/năm)`;
  }

  // KPI 3: Đánh giá độ bền vững của quỹ
  const sustainCard = document.getElementById('retire-sustain-card');
  const sustainValEl = document.getElementById('retire-kpi-sustain');
  const sustainNoteEl = document.getElementById('retire-kpi-sustain-note');

  let sustainSummaryText = '';
  if (expenseMonthly <= 0) {
    if (sustainCard) sustainCard.className = 'retire-kpi-card';
    if (sustainValEl) sustainValEl.innerText = 'Không phát sinh rút tiền';
    if (sustainNoteEl) {
      sustainNoteEl.innerText = 'Chi tiêu hàng tháng đang đặt ở mức 0 đ nên quỹ không bị rút ra trong giai đoạn hưu trí.';
    }
    sustainSummaryText = 'Không phát sinh rút tiền (chi tiêu hàng tháng = 0 đ)';
  } else if (yearsRet <= 0) {
    if (sustainCard) sustainCard.className = 'retire-kpi-card';
    if (sustainValEl) sustainValEl.innerText = 'Chưa đủ dữ liệu';
    if (sustainNoteEl) sustainNoteEl.innerText = 'Hãy đặt tuổi thọ dự kiến lớn hơn tuổi nghỉ hưu.';
    sustainSummaryText = 'Chưa đủ khoảng thời gian mô phỏng rút tiền.';
  } else if (depleteAgeExact === null && finalBalanceNom > 0) {
    if (sustainCard) sustainCard.className = 'retire-kpi-card is-sustainable';
    if (sustainValEl) sustainValEl.innerText = 'Bền vững trọn đời';
    const remRealTxt = infPct > 0 ? ` (sức mua nay ~${retireFmtCompact(finalBalanceReal)})` : '';
    if (sustainNoteEl) {
      sustainNoteEl.innerHTML = `Còn dư <strong>${retireFmtCompact(finalBalanceNom)}</strong> ở tuổi ${lifeExp}${remRealTxt}. Tổng thuế TNCN 0,1% ước tính: ${retireFmtCompact(totalTaxPaid)}.`;
    }
    sustainSummaryText = `Bền vững trọn đời — còn dư ${retireFmtCompact(finalBalanceNom)} ở tuổi ${lifeExp}`;
  } else {
    const depAge = depleteAgeExact !== null ? Math.floor(depleteAgeExact) : lifeExp;
    const depAgeLabel = depleteAgeExact !== null && Math.abs(depleteAgeExact - depAge) >= 0.08
      ? `~${depleteAgeExact.toFixed(1).replace('.', ',')}`
      : `${depAge}`;
    if (sustainCard) sustainCard.className = 'retire-kpi-card is-warning';
    if (sustainValEl) sustainValEl.innerText = `Dự kiến cạn ở tuổi ${depAgeLabel}`;
    const tips = [];
    if (swrPct > 3.5) tips.push(`giảm tỷ lệ rút về ${Math.max(3, swrPct - 0.5).toFixed(1).replace('.', ',')}%`);
    tips.push(`nâng lợi nhuận sau nghỉ hưu lên ${Math.min(12, ratePostPct + 1).toFixed(1).replace('.', ',')}%/năm`);
    tips.push(`hoặc lùi tuổi nghỉ hưu thêm 2–3 năm`);
    if (sustainNoteEl) {
      sustainNoteEl.innerHTML = `Quỹ hụt trước tuổi ${lifeExp}. Gợi ý: ${tips.join(', ')}.`;
    }
    sustainSummaryText = `Cảnh báo: quỹ dự kiến cạn ở tuổi ${depAgeLabel} (trước tuổi ${lifeExp})`;
  }

  // KPI 4: Cơ cấu nguồn tiền tại tuổi nghỉ hưu
  const prinPct = balanceAtRetire > 0 ? (totalPrincipal / balanceAtRetire) * 100 : 100;
  const profPct = balanceAtRetire > 0 ? Math.max(0, 100 - prinPct) : 0;

  const kpiPrinEl = document.getElementById('retire-kpi-principal');
  const kpiProfEl = document.getElementById('retire-kpi-profit');
  const mixPrinBar = document.getElementById('retire-mix-prin');
  const mixProfBar = document.getElementById('retire-mix-prof');
  const mixCaptionEl = document.getElementById('retire-mix-caption');

  if (kpiPrinEl) kpiPrinEl.innerText = retireFmtCompact(totalPrincipal);
  if (kpiProfEl) kpiProfEl.innerText = `+${retireFmtCompact(totalProfit)}`;
  if (mixPrinBar) mixPrinBar.style.width = `${prinPct.toFixed(1)}%`;
  if (mixProfBar) mixProfBar.style.width = `${profPct.toFixed(1)}%`;
  if (mixCaptionEl) {
    mixCaptionEl.innerText = `Vốn tự đóng ${prinPct.toFixed(0)}% • Lãi kép ${profPct.toFixed(0)}% (tính đến tuổi ${effectiveRetire})`;
  }

  // Cập nhật chú thích phụ đề biểu đồ
  const chartSubNote = document.getElementById('retire-chart-subnote');
  if (chartSubNote) {
    chartSubNote.innerText = `Tích lũy (${ageNow}→${effectiveRetire}t, ${rateAccPct.toFixed(1).replace('.', ',')}%/năm) • Rút hưu (${effectiveRetire}→${lifeExp}t, ${ratePostPct.toFixed(1).replace('.', ',')}%/năm, thuế bán CCQ 0,1%)`;
  }

  // Vẽ biểu đồ & cập nhật bảng dòng tiền
  renderRetireChart(labels, accSeries, retSeries, realSeries, principalSeries, yearsAcc, effectiveRetire);
  renderRetireTable(rows);

  // Đồng bộ snapshot để dùng chung copyToolSummaryText('retire') và exportToolChartPng('retire')
  if (typeof toolSnapshots !== 'undefined') {
    const sustainColor = (expenseMonthly <= 0 || yearsRet <= 0)
      ? '#64748b'
      : (depleteAgeExact === null && finalBalanceNom > 0 ? '#2563eb' : '#dc2626');
    toolSnapshots.retire = {
      title: 'KẾ HOẠCH HƯU TRÍ 4% & TỰ DO TÀI CHÍNH',
      subTitle: `${ageNow}→${effectiveRetire} tuổi (hưởng hưu đến ${lifeExp}t)  •  Vốn: ${retireFmtCompact(initial)}  •  Chi tiêu: ${retireFmtCompact(expenseMonthly)}/tháng  •  Kỳ vọng: ${rateAccPct.toFixed(1).replace('.', ',')}%/năm`,
      fileName: `fsip365-huu-tri-4pct-${ageNow}-${effectiveRetire}tuoi.png`,
      kpis: [
        {
          color: '#059669',
          text: isCoastFire
            ? `Mức đóng hàng tháng: 0 đ/tháng (Đạt ngưỡng Coast FIRE — vốn tự tăng trưởng đủ mục tiêu)`
            : `Cần đóng mỗi tháng${stepUpPct > 0 ? ' (năm đầu)' : ''}: ${retireFmt(pmtFirstYear)}/tháng trong ${yearsAcc} năm (${riskProfile.label})`
        },
        {
          color: '#d97706',
          text: `Quỹ mục tiêu tuổi ${effectiveRetire}: ${retireFmt(targetNominal)} (sức mua hôm nay: ${retireFmt(targetReal)})`
        },
        {
          color: sustainColor,
          text: `Độ bền vững đến tuổi ${lifeExp}: ${sustainSummaryText} (đã tính lạm phát ${infPct.toFixed(1).replace('.', ',')}% & thuế 0,1%)`
        },
        {
          color: '#64748b',
          text: `Cơ cấu tại tuổi ${effectiveRetire}: Vốn tự đóng ${retireFmtCompact(totalPrincipal)} (${prinPct.toFixed(0)}%) | Lãi kép +${retireFmtCompact(totalProfit)} (${profPct.toFixed(0)}%)`
        }
      ]
    };
  }
}
