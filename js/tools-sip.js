/* FSIP365 - Bo 4 Cong cu Lai kep, Tich san & Xuat anh PNG Watermark */

let goalChartInstance = null;
let dipChartInstance = null;

const toolSnapshots = {
  sip: null,
  goal: null,
  compare: null,
  dip: null,
  retire: null
};

const syncFlags = {
  cmpMonthlyTouched: false,
  cmpYearsTouched: false
};

function updateMoneyHint(hintId, val) {
  const el = document.getElementById(hintId);
  if (!el) return;
  const num = Number(val) || 0;
  if (num <= 0) {
    el.innerText = '(= 0 đ)';
    return;
  }
  if (typeof fmtMoneyCompact === 'function') {
    el.innerText = `(= ${fmtMoneyCompact(num)})`;
  } else {
    el.innerText = `(= ${fmt(num)})`;
  }
}

function switchToolTab(tabName, btn) {
  document.querySelectorAll('.tool-tab-btn').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.tool-pane').forEach(p => p.classList.remove('active'));
  if (btn) {
    btn.classList.add('active');
  } else {
    const autoBtn = document.querySelector(`.tool-tab-btn[data-tab="${tabName}"]`);
    if (autoBtn) autoBtn.classList.add('active');
  }
  const targetPane = document.getElementById('pane-' + tabName);
  if (targetPane) targetPane.classList.add('active');

  if (tabName === 'compass' && typeof renderCompassQuiz === 'function') renderCompassQuiz();
  if (tabName === 'sip') calcSIP();
  if (tabName === 'goal') calcGoal();
  if (tabName === 'compare') calcCompareChannels();
  if (tabName === 'dip') calcDip();
  if (tabName === 'retire' && typeof calcRetirement === 'function') calcRetirement();
}

function onSipInput(field) {
  const monthlyVal = parseFloat(document.getElementById('monthly')?.value) || 0;
  const yearsVal = parseInt(document.getElementById('years')?.value, 10) || 10;

  if (field === 'monthly' && !syncFlags.cmpMonthlyTouched) {
    const cmpM = document.getElementById('cmp-monthly');
    if (cmpM) cmpM.value = monthlyVal;
  }
  if (field === 'years' && !syncFlags.cmpYearsTouched) {
    const cmpY = document.getElementById('cmp-years');
    if (cmpY) cmpY.value = yearsVal;
  }
  calcSIP();
}

function onCompareInput(field) {
  if (field === 'monthly') syncFlags.cmpMonthlyTouched = true;
  if (field === 'years') syncFlags.cmpYearsTouched = true;
  calcCompareChannels();
}

function toggleSipCustomRate() {
  const rateSel = document.getElementById('rate');
  const wrap = document.getElementById('sip-custom-rate-wrap');
  if (!rateSel || !wrap) return;
  wrap.style.display = rateSel.value === 'custom' ? 'block' : 'none';
}

function getSipAnnualRate() {
  const rateSel = document.getElementById('rate');
  if (!rateSel) return 13;
  if (rateSel.value === 'custom') {
    return Math.max(0, parseFloat(document.getElementById('sip-custom-rate')?.value) || 0);
  }
  return parseFloat(rateSel.value) || 0;
}

/* --- Cầu nối đẩy thông số sang Mục 1 (Mô phỏng Backtest lịch sử) --- */
function pushParamsToBacktest(initialAmt, monthlyAmt, toastMsg) {
  const dcaInit = document.getElementById('dca-initial');
  const dcaPer = document.getElementById('dca-periodic');
  if (dcaInit) dcaInit.value = Math.max(0, Math.round(initialAmt));
  if (dcaPer) dcaPer.value = Math.max(0, Math.round(monthlyAmt));
  if (typeof runDcaSimulation === 'function') runDcaSimulation();
  const sec = document.getElementById('gia-lap-dca');
  if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
  if (typeof showFsipToast === 'function') showFsipToast(toastMsg);
}

function bridgeSipToBacktest() {
  const P = parseFloat(document.getElementById('initial')?.value) || 0;
  const PMT = parseFloat(document.getElementById('monthly')?.value) || 0;
  const stepUpVal = Math.max(0, parseFloat(document.getElementById('sip-stepup')?.value) || 0);
  if (stepUpVal > 0) {
    const dcaStrat = document.getElementById('dca-strategy');
    if (dcaStrat) dcaStrat.value = 'step_up';
    if (typeof renderStrategyExtra === 'function') renderStrategyExtra();
    const dcaStepEl = document.getElementById('dca-stepup-pct');
    if (dcaStepEl) dcaStepEl.value = String(stepUpVal);
  }
  const msg = stepUpVal > 0
    ? `🧪 Đã chuyển mức vốn, tiền góp & Step-up +${stepUpVal}%/năm sang Mô phỏng Backtest lịch sử!`
    : '🧪 Đã chuyển mức vốn & tiền góp sang Mô phỏng Backtest lịch sử!';
  pushParamsToBacktest(P, PMT, msg);
}

function bridgeGoalToBacktest() {
  const P = parseFloat(document.getElementById('goal-initial')?.value) || 0;
  const reqM = toolSnapshots.goal ? toolSnapshots.goal.requiredMonthly : 3000000;
  pushParamsToBacktest(P, reqM, '🧪 Đã chuyển mức góp mục tiêu sang Mô phỏng Backtest lịch sử!');
}

function bridgeCompareToBacktest() {
  const P = parseFloat(document.getElementById('cmp-initial')?.value) || 0;
  const PMT = parseFloat(document.getElementById('cmp-monthly')?.value) || 0;
  const showBankChk = document.getElementById('dca-show-bank');
  if (showBankChk) showBankChk.checked = true;
  pushParamsToBacktest(P, PMT, '🧪 Đã chuyển số tiền sang Mô phỏng để đối chiếu Quỹ mở với Tiết kiệm thực tế!');
}

function bridgeDipToSmartDca() {
  const rawLoss = parseFloat(document.getElementById('dip-loss')?.value);
  const targetDip = Math.min(Math.max(Number.isFinite(rawLoss) ? Math.round(rawLoss) : 15, 1), 80);
  if (typeof applyStressTest === 'function') {
    applyStressTest('smartdip');
  }
  const dipSel = document.getElementById('dca-dip-threshold');
  if (dipSel) {
    const targetStr = String(targetDip);
    const hasOpt = Array.from(dipSel.options).some(opt => opt.value === targetStr);
    if (!hasOpt) {
      const opt = document.createElement('option');
      opt.value = targetStr;
      opt.text = `-${targetStr}% từ đỉnh`;
      dipSel.appendChild(opt);
    }
    dipSel.value = targetStr;
    if (typeof runDcaSimulation === 'function') runDcaSimulation();
  }
  const sec = document.getElementById('gia-lap-dca');
  if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
  if (typeof showFsipToast === 'function') {
    showFsipToast(`🧪 Đã mở Smart DCA Bắt đáy ở ngưỡng -${targetDip}% trên dữ liệu lịch sử thực tế!`);
  }
}

/* ================= TOOL 1: TÍCH SẢN ĐỊNH KỲ & LÃI KÉP ================= */
function renderSipChart(labels, totalSeries, principalSeries, realSeries) {
  if (typeof Chart === 'undefined') return;
  if (!document.getElementById('pane-sip')?.classList.contains('active')) return;
  const canvas = document.getElementById('sipChart');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  if (sipChartInstance) {
    sipChartInstance.data.labels = labels;
    sipChartInstance.data.datasets[0].data = totalSeries;
    sipChartInstance.data.datasets[1].data = realSeries;
    sipChartInstance.data.datasets[2].data = principalSeries;
    sipChartInstance.update();
    return;
  }

  sipChartInstance = new Chart(ctx, {
    type: 'line',
    data: {
      labels: labels,
      datasets: [
        {
          label: 'Tổng giá trị danh mục',
          data: totalSeries,
          borderColor: '#059669',
          backgroundColor: 'rgba(5, 150, 105, 0.12)',
          borderWidth: 2.5,
          fill: true,
          tension: 0.25,
          pointRadius: 3,
          pointHoverRadius: 5
        },
        {
          label: 'Sức mua thực tế (trừ lạm phát)',
          data: realSeries,
          borderColor: '#d97706',
          backgroundColor: 'transparent',
          borderWidth: 2,
          borderDash: [6, 4],
          fill: false,
          tension: 0.25,
          pointRadius: 2,
          pointHoverRadius: 5
        },
        {
          label: 'Vốn gốc tự bỏ ra',
          data: principalSeries,
          borderColor: '#64748b',
          backgroundColor: 'rgba(100, 116, 139, 0.10)',
          borderWidth: 2,
          fill: true,
          tension: 0.1,
          pointRadius: 2,
          pointHoverRadius: 5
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
          ticks: { font: { family: "'Be Vietnam Pro', sans-serif", size: 11 } }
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
}

function calcSIP() {
  const P = Math.max(0, parseFloat(document.getElementById('initial')?.value) || 0);
  const basePMT = Math.max(0, parseFloat(document.getElementById('monthly')?.value) || 0);
  const stepUpPct = Math.max(0, parseFloat(document.getElementById('sip-stepup')?.value) || 0);
  const rawYears = parseInt(document.getElementById('years')?.value, 10);
  const years = Math.min(Math.max(Number.isFinite(rawYears) ? rawYears : 1, 0), 40);
  const annualPct = getSipAnnualRate();
  const annualRate = annualPct / 100;
  const inf = Math.max(0, parseFloat(document.getElementById('inflation')?.value) || 0) / 100;

  updateMoneyHint('hint-initial', P);
  updateMoneyHint('hint-monthly', basePMT);

  const r = Math.pow(1 + annualRate, 1 / 12) - 1;
  const labels = ['Bắt đầu'];
  const totalSeries = [Math.round(P)];
  const principalSeries = [Math.round(P)];
  const realSeries = [Math.round(P)];

  let curVal = P;
  let curPrin = P;

  for (let y = 1; y <= years; y++) {
    const yearPMT = basePMT * Math.pow(1 + stepUpPct / 100, y - 1);
    for (let m = 0; m < 12; m++) {
      curVal = (curVal + yearPMT) * (1 + r);
      curPrin += yearPMT;
    }
    const real = curVal / Math.pow(1 + inf, y);
    labels.push('Năm ' + y);
    totalSeries.push(Math.round(curVal));
    principalSeries.push(Math.round(curPrin));
    realSeries.push(Math.round(real));
  }

  const finalTotal = totalSeries[totalSeries.length - 1];
  const finalPrincipal = principalSeries[principalSeries.length - 1];
  const finalProfit = finalTotal - finalPrincipal;
  const finalReal = realSeries[realSeries.length - 1];
  const multiple = finalPrincipal > 0 ? (finalTotal / finalPrincipal) : 1;

  const resTotalEl = document.getElementById('res-total');
  const resPrinEl = document.getElementById('res-principal');
  const resProfEl = document.getElementById('res-profit');
  const resRealEl = document.getElementById('res-real');
  if (resTotalEl) resTotalEl.innerText = fmt(finalTotal);
  if (resPrinEl) resPrinEl.innerText = fmt(finalPrincipal);
  if (resProfEl) resProfEl.innerText = '+' + fmt(finalProfit);
  if (resRealEl) resRealEl.innerText = fmt(finalReal);

  const multEl = document.getElementById('res-multiple');
  if (multEl) {
    multEl.innerText = `Hệ số nhân tài sản: Gấp ${multiple.toFixed(2).replace('.', ',')} lần vốn tự bỏ`;
  }

  toolSnapshots.sip = {
    title: 'BIỂU ĐỒ GIẢ LẬP TÍCH SẢN ĐỊNH KỲ & LÃI KÉP',
    subTitle: `Vốn đầu: ${fmt(P)}  •  Góp tháng đầu: ${fmt(basePMT)} (Step-up +${stepUpPct}%/năm)  •  Thời gian: ${years} năm  •  Kỳ vọng: ${annualPct}%/năm`,
    fileName: `fsip365-laikep-tich-san-${years}nam.png`,
    kpis: [
      { color: '#059669', text: `Tổng tài sản ước tính sau ${years} năm: ${fmt(finalTotal)} (Gấp ${multiple.toFixed(2).replace('.', ',')} lần vốn tự bỏ)` },
      { color: '#64748b', text: `Tổng vốn gốc tự bỏ: ${fmt(finalPrincipal)}  |  Lợi nhuận Lãi kép tạo ra: +${fmt(finalProfit)}` },
      { color: '#d97706', text: `Giá trị quy đổi theo sức mua hiện tại (trừ lạm phát ${(inf * 100).toFixed(1).replace('.', ',')}%/năm): ${fmt(finalReal)}` }
    ]
  };

  renderSipChart(labels, totalSeries, principalSeries, realSeries);
}

/* ================= TOOL 2: THIẾT LẬP MỤC TIÊU TỰ DO TÀI CHÍNH ================= */
function toggleGoalInflation() {
  const chk = document.getElementById('goal-adjust-inf');
  const wrap = document.getElementById('goal-inf-wrap');
  if (!chk || !wrap) return;
  wrap.style.display = chk.checked ? 'block' : 'none';
}

function renderGoalChart(labels, principalSeries, profitSeries, targetLineSeries) {
  if (typeof Chart === 'undefined') return;
  if (!document.getElementById('pane-goal')?.classList.contains('active')) return;
  const canvas = document.getElementById('goalChart');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  if (goalChartInstance) {
    goalChartInstance.data.labels = labels;
    goalChartInstance.data.datasets[0].data = principalSeries;
    goalChartInstance.data.datasets[1].data = profitSeries;
    goalChartInstance.data.datasets[2].data = targetLineSeries;
    goalChartInstance.update();
    return;
  }

  goalChartInstance = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: labels,
      datasets: [
        {
          label: 'Vốn tự bỏ tích lũy',
          data: principalSeries,
          backgroundColor: 'rgba(100, 116, 139, 0.78)',
          borderRadius: 4,
          stack: 'wealth',
          order: 2
        },
        {
          label: 'Lợi nhuận Lãi kép gánh hộ',
          data: profitSeries,
          backgroundColor: 'rgba(5, 150, 105, 0.85)',
          borderRadius: 4,
          stack: 'wealth',
          order: 2
        },
        {
          type: 'line',
          label: 'Mục tiêu cần đạt',
          data: targetLineSeries,
          borderColor: '#d97706',
          backgroundColor: 'transparent',
          borderWidth: 2.2,
          borderDash: [6, 4],
          pointRadius: 0,
          fill: false,
          order: 1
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
            padding: 14
          }
        },
        tooltip: {
          backgroundColor: '#0f172a',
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
          stacked: true,
          grid: { display: false },
          ticks: { font: { family: "'Be Vietnam Pro', sans-serif", size: 11 } }
        },
        y: {
          stacked: true,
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
}

function calcGoal() {
  const baseTarget = Math.max(0, parseFloat(document.getElementById('goal-target')?.value) || 0);
  const P = Math.max(0, parseFloat(document.getElementById('goal-initial')?.value) || 0);
  const rawYears = parseInt(document.getElementById('goal-years')?.value, 10);
  const years = Math.min(Math.max(Number.isFinite(rawYears) ? rawYears : 1, 0), 40);
  const annualPct = parseFloat(document.getElementById('goal-rate')?.value) || 0;
  const annualRate = annualPct / 100;
  const adjustInf = Boolean(document.getElementById('goal-adjust-inf')?.checked);
  const infRate = adjustInf ? (Math.max(0, parseFloat(document.getElementById('goal-inflation')?.value) || 0) / 100) : 0;

  updateMoneyHint('hint-goal-target', baseTarget);
  updateMoneyHint('hint-goal-initial', P);

  const effectiveTarget = adjustInf ? baseTarget * Math.pow(1 + infRate, years) : baseTarget;
  const m = years * 12;
  const r = Math.pow(1 + annualRate, 1 / 12) - 1;
  const fvInitial = P * Math.pow(1 + r, m);

  let requiredMonthly = 0;
  if (m > 0 && effectiveTarget > fvInitial) {
    // Quy ước góp đầu tháng (đồng nhất với calcSIP & calcRetirement)
    const factorM = r > 0 ? ((Math.pow(1 + r, m) - 1) / r) * (1 + r) : m;
    requiredMonthly = (effectiveTarget - fvInitial) / factorM;
  }

  const totalPrincipal = P + requiredMonthly * m;
  const finalProjected = (m > 0 && requiredMonthly === 0) ? fvInitial : (m === 0 ? P : effectiveTarget);
  const profitHelp = Math.max(0, finalProjected - totalPrincipal);
  const profitSharePct = finalProjected > 0 ? ((profitHelp / finalProjected) * 100).toFixed(1).replace('.', ',') : '0';

  const goalMonthlyEl = document.getElementById('goal-res-monthly');
  const goalPrinEl = document.getElementById('goal-res-principal');
  const goalProfEl = document.getElementById('goal-res-profit');
  if (goalMonthlyEl) goalMonthlyEl.innerText = fmt(requiredMonthly) + ' / tháng';
  if (goalPrinEl) goalPrinEl.innerText = fmt(totalPrincipal);
  if (goalProfEl) goalProfEl.innerText = '+' + fmt(profitHelp);

  const nomWrap = document.getElementById('goal-res-nominal-wrap');
  if (nomWrap) {
    if (adjustInf && infRate > 0) {
      nomWrap.style.display = 'block';
      nomWrap.innerText = `Sức mua ${fmtShort(baseTarget)} hôm nay tương đương mục tiêu danh nghĩa ${fmt(effectiveTarget)} sau ${years} năm.`;
    } else {
      nomWrap.style.display = 'none';
    }
  }

  const goalNoteEl = document.getElementById('goal-res-note');
  if (goalNoteEl) {
    if (years === 0) {
      goalNoteEl.innerHTML = P >= effectiveTarget
        ? `Với <strong>0 năm</strong> tích lũy, vốn ban đầu <strong>${fmt(P)}</strong> đã đạt mục tiêu <strong>${fmt(effectiveTarget)}</strong>.`
        : `Thời gian đang đặt <strong>0 năm</strong> (lợi nhuận = 0 đ). Hãy nhập số năm ≥ 1 để tính mức góp hàng tháng.`;
    } else if (requiredMonthly === 0) {
      goalNoteEl.innerHTML = `Vốn ban đầu <strong>${fmt(P)}</strong> tự sinh lời kép đạt <strong>${fmt(fvInitial)}</strong> (vượt mục tiêu <strong>${fmt(effectiveTarget)}</strong>) sau ${years} năm, với phần lãi sinh ra <strong>+${fmt(profitHelp)}</strong>!`;
    } else {
      goalNoteEl.innerHTML = `Lãi kép đóng góp tới <strong>${profitSharePct}%</strong> tổng tài sản mục tiêu, giúp bạn chỉ cần tự bỏ ra <strong>${fmt(totalPrincipal)}</strong>.`;
    }
  }

  const labels = [];
  const principalSeries = [];
  const profitSeries = [];
  const targetLineSeries = [];

  if (years === 0) {
    labels.push('Bắt đầu');
    principalSeries.push(Math.round(P));
    profitSeries.push(0);
    targetLineSeries.push(Math.round(effectiveTarget));
  } else {
    for (let y = 1; y <= years; y++) {
      const monthsElapsed = y * 12;
      const factorY = r > 0 ? ((Math.pow(1 + r, monthsElapsed) - 1) / r) * (1 + r) : monthsElapsed;
      const totalAtY = P * Math.pow(1 + r, monthsElapsed) + requiredMonthly * factorY;
      const prinAtY = P + requiredMonthly * monthsElapsed;
      const profAtY = Math.max(0, totalAtY - prinAtY);

      labels.push('Năm ' + y);
      principalSeries.push(Math.round(prinAtY));
      profitSeries.push(Math.round(profAtY));
      targetLineSeries.push(Math.round(effectiveTarget));
    }
  }

  toolSnapshots.goal = {
    requiredMonthly,
    title: 'BIỂU ĐỒ LỘ TRÌNH THIẾT LẬP MỤC TIÊU TÀI CHÍNH',
    subTitle: `Mục tiêu: ${fmt(effectiveTarget)}  •  Vốn đầu: ${fmt(P)}  •  Thời gian: ${years} năm  •  Kỳ vọng: ${annualPct}%/năm`,
    fileName: `fsip365-muc-tieu-${years}nam.png`,
    kpis: [
      { color: '#d97706', text: `Số tiền cần tích sản đều mỗi tháng: ${fmt(requiredMonthly)} / tháng trong ${years} năm` },
      { color: '#64748b', text: `Tài sản cuối kỳ: ${fmt(finalProjected)}  |  Vốn gốc tự bỏ: ${fmt(totalPrincipal)}  |  Lãi kép sinh ra: +${fmt(profitHelp)} (${profitSharePct}%)` }
    ]
  };

  renderGoalChart(labels, principalSeries, profitSeries, targetLineSeries);
}

/* ================= TOOL 3: SO SÁNH QUỸ MỞ VS TIẾT KIỆM NGÂN HÀNG ================= */
function renderCompareChart(labels, fundSeries, bankSeries, principalSeries) {
  if (typeof Chart === 'undefined') return;
  if (!document.getElementById('pane-compare')?.classList.contains('active')) return;
  const canvas = document.getElementById('compareChart');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  if (compareChartInstance) {
    compareChartInstance.data.labels = labels;
    compareChartInstance.data.datasets[0].data = fundSeries;
    compareChartInstance.data.datasets[1].data = bankSeries;
    compareChartInstance.data.datasets[2].data = principalSeries;
    compareChartInstance.update();
    return;
  }

  compareChartInstance = new Chart(ctx, {
    type: 'line',
    data: {
      labels: labels,
      datasets: [
        {
          label: 'Tích sản Quỹ mở',
          data: fundSeries,
          borderColor: '#059669',
          backgroundColor: 'rgba(5, 150, 105, 0.12)',
          borderWidth: 2.5,
          fill: true,
          tension: 0.25,
          pointRadius: 3
        },
        {
          label: 'Tiết kiệm Ngân hàng',
          data: bankSeries,
          borderColor: '#2563eb',
          backgroundColor: 'rgba(37, 99, 235, 0.08)',
          borderWidth: 2.2,
          fill: true,
          tension: 0.25,
          pointRadius: 2.5
        },
        {
          label: 'Vốn gốc góp vào',
          data: principalSeries,
          borderColor: '#64748b',
          backgroundColor: 'transparent',
          borderWidth: 1.8,
          borderDash: [5, 4],
          fill: false,
          tension: 0.1,
          pointRadius: 2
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
          ticks: { font: { family: "'Be Vietnam Pro', sans-serif", size: 11 } }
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
}

function calcCompareChannels() {
  const P = Math.max(0, parseFloat(document.getElementById('cmp-initial')?.value) || 0);
  const PMT = Math.max(0, parseFloat(document.getElementById('cmp-monthly')?.value) || 0);
  const rawYears = parseInt(document.getElementById('cmp-years')?.value, 10);
  const years = Math.min(Math.max(Number.isFinite(rawYears) ? rawYears : 1, 0), 35);
  const bankPct = Math.max(0, parseFloat(document.getElementById('cmp-bank-rate')?.value) || 0);
  const fundPct = Math.max(0, parseFloat(document.getElementById('cmp-fund-rate')?.value) || 0);

  updateMoneyHint('hint-cmp-initial', P);
  updateMoneyHint('hint-cmp-monthly', PMT);

  const rBank = Math.pow(1 + bankPct / 100, 1 / 12) - 1;
  const rFund = Math.pow(1 + fundPct / 100, 1 / 12) - 1;

  const labels = ['Bắt đầu'];
  const fundSeries = [Math.round(P)];
  const bankSeries = [Math.round(P)];
  const principalSeries = [Math.round(P)];
  let breakoutYear = null;

  for (let y = 1; y <= years; y++) {
    const m = y * 12;
    const factorFund = rFund > 0 ? ((Math.pow(1 + rFund, m) - 1) / rFund) * (1 + rFund) : m;
    const factorBank = rBank > 0 ? ((Math.pow(1 + rBank, m) - 1) / rBank) * (1 + rBank) : m;
    const vFund = P * Math.pow(1 + rFund, m) + PMT * factorFund;
    const vBank = P * Math.pow(1 + rBank, m) + PMT * factorBank;
    const prin = P + PMT * m;

    const profitFund = vFund - prin;
    const profitBank = vBank - prin;
    if (breakoutYear === null && profitBank > 0 && profitFund >= profitBank * 2) {
      breakoutYear = y;
    }

    labels.push('Năm ' + y);
    fundSeries.push(Math.round(vFund));
    bankSeries.push(Math.round(vBank));
    principalSeries.push(Math.round(prin));
  }

  const finalFund = fundSeries[fundSeries.length - 1];
  const finalBank = bankSeries[bankSeries.length - 1];
  const diff = finalFund - finalBank;

  const cmpFundEl = document.getElementById('cmp-res-fund');
  const cmpBankEl = document.getElementById('cmp-res-bank');
  const cmpDiffEl = document.getElementById('cmp-res-diff');
  const cmpNoteEl = document.getElementById('cmp-res-note');
  if (cmpFundEl) cmpFundEl.innerText = fmt(finalFund);
  if (cmpBankEl) cmpBankEl.innerText = fmt(finalBank);
  if (cmpDiffEl) cmpDiffEl.innerText = (diff >= 0 ? '+' : '') + fmt(diff);

  const breakoutTxt = breakoutYear
    ? ` Từ <strong>năm thứ ${breakoutYear}</strong>, tiền lãi của Quỹ mở đã gấp đôi tiền lãi Tiết kiệm và bứt tốc mạnh mẽ.`
    : '';
  if (cmpNoteEl) {
    cmpNoteEl.innerHTML =
      `Sau <strong>${years} năm</strong> cùng mức góp <strong>${fmt(PMT)}/tháng</strong>, danh mục Quỹ mở tạo ra phần chênh lệch <strong>${fmt(Math.abs(diff))}</strong> so với Sổ tiết kiệm.${breakoutTxt}`;
  }

  toolSnapshots.compare = {
    title: 'BIỂU ĐỒ ĐỐI CHIẾU QUỸ MỞ VS. TIẾT KIỆM NGÂN HÀNG',
    subTitle: `Vốn đầu: ${fmt(P)}  •  Góp tháng: ${fmt(PMT)}  •  Thời gian: ${years} năm  •  Quỹ mở ${fundPct}%/năm vs Tiết kiệm ${bankPct}%/năm`,
    fileName: `fsip365-so-sanh-quy-tiet-kiem-${years}nam.png`,
    kpis: [
      { color: '#059669', text: `Tích sản Quỹ mở (${fundPct}%/năm): ${fmt(finalFund)}` },
      { color: '#2563eb', text: `Sổ Tiết kiệm Ngân hàng (${bankPct}%/năm): ${fmt(finalBank)}  |  Chênh lệch: ${(diff >= 0 ? '+' : '') + fmt(diff)}` }
    ]
  };

  renderCompareChart(labels, fundSeries, bankSeries, principalSeries);
}

/* ================= TOOL 4: TRUNG BÌNH GIÁ & KHẢ NĂNG VỀ BỜ ================= */
function calcReverseDipAmount() {
  const invested = Math.max(0, parseFloat(document.getElementById('dip-invested')?.value) || 0);
  const lossPct = Math.min(Math.max(parseFloat(document.getElementById('dip-loss')?.value) || 0, 1), 95);
  const targetRecPct = Math.max(1, parseFloat(document.getElementById('dip-target-rebound')?.value) || 10);

  const L = lossPct / 100;
  const R = targetRecPct / 100;
  const rawNeed = invested * ((L / R) - (1 - L));
  const neededAdd = Math.max(0, Math.round(rawNeed / 100000) * 100000);

  const addInput = document.getElementById('dip-add');
  if (addInput) addInput.value = neededAdd;

  const hintEl = document.getElementById('dip-reverse-hint');
  if (hintEl) {
    if (neededAdd === 0) {
      hintEl.innerHTML = `Danh mục hiện chỉ cần hồi dưới <strong>+${targetRecPct}%</strong> là đã về bờ nên chưa cần nạp thêm.`;
    } else {
      hintEl.innerHTML = `Cần nạp thêm tối thiểu <strong>${fmt(neededAdd)}</strong> để rút ngắn mức hồi phục về bờ xuống còn <strong>+${targetRecPct}%</strong>.`;
    }
  }
  calcDip();
}

function renderDipChart(invested, currentVal, totalInvested, totalCurrentVal, valAtOldPeak) {
  if (typeof Chart === 'undefined') return;
  if (!document.getElementById('pane-dip')?.classList.contains('active')) return;
  const canvas = document.getElementById('dipChart');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  const labels = [
    '1. Trước khi nạp thêm',
    '2. Sau trung bình giá',
    '3. Khi hồi về đỉnh cũ'
  ];
  const costData = [Math.round(invested), Math.round(totalInvested), Math.round(totalInvested)];
  const valData = [Math.round(currentVal), Math.round(totalCurrentVal), Math.round(valAtOldPeak)];

  if (dipChartInstance) {
    dipChartInstance.data.datasets[0].data = costData;
    dipChartInstance.data.datasets[1].data = valData;
    dipChartInstance.update();
    return;
  }

  dipChartInstance = new Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [
        {
          label: 'Tổng vốn đã bỏ ra',
          data: costData,
          backgroundColor: 'rgba(100, 116, 139, 0.80)',
          borderRadius: 6
        },
        {
          label: 'Giá trị danh mục thực tế',
          data: valData,
          backgroundColor: ['#dc2626', '#d97706', '#059669'],
          borderRadius: 6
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
            padding: 14
          }
        },
        tooltip: {
          backgroundColor: '#0f172a',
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
          ticks: { font: { family: "'Be Vietnam Pro', sans-serif", size: 12, weight: '600' } }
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
}

function calcDip() {
  const invested = Math.max(0, parseFloat(document.getElementById('dip-invested')?.value) || 0);
  const lossPct = Math.min(Math.max(parseFloat(document.getElementById('dip-loss')?.value) || 0, 0), 95);
  const add = Math.max(0, parseFloat(document.getElementById('dip-add')?.value) || 0);

  updateMoneyHint('hint-dip-invested', invested);
  updateMoneyHint('hint-dip-add', add);

  const lossRatio = lossPct / 100;
  const currentVal = invested * (1 - lossRatio);
  const totalInvested = invested + add;
  const totalCurrentVal = currentVal + add;

  const newLossPct = totalInvested > 0 ? ((totalInvested - totalCurrentVal) / totalInvested) * 100 : 0;
  const recoveryWithoutDip = lossRatio < 1 ? (lossRatio / (1 - lossRatio)) * 100 : 0;
  const recoveryWithDip = totalCurrentVal > 0 ? ((totalInvested - totalCurrentVal) / totalCurrentVal) * 100 : 0;

  const reboundMultiplier = lossRatio < 1 ? (1 / (1 - lossRatio)) : 1;
  const valAtOldPeak = totalCurrentVal * reboundMultiplier;
  const profitAtOldPeak = valAtOldPeak - totalInvested;

  const dipLossEl = document.getElementById('dip-res-newloss');
  const dipBreakEl = document.getElementById('dip-res-breakeven');
  const dipProfEl = document.getElementById('dip-res-profit');
  const dipNoteEl = document.getElementById('dip-res-note');
  if (dipLossEl) dipLossEl.innerText = `-${newLossPct.toFixed(2).replace('.', ',')}%`;
  if (dipBreakEl) dipBreakEl.innerText = `+${recoveryWithDip.toFixed(2).replace('.', ',')}%`;
  if (dipProfEl) dipProfEl.innerText = `+${fmt(profitAtOldPeak)}`;
  if (dipNoteEl) {
    dipNoteEl.innerHTML =
      `Nếu đứng im không mua thêm, quỹ cần hồi <strong>+${recoveryWithoutDip.toFixed(2).replace('.', ',')}%</strong> mới hòa vốn. Nhờ nạp thêm tiền lúc thị trường chiết khấu, điểm hòa vốn rút xuống chỉ còn <strong>+${recoveryWithDip.toFixed(2).replace('.', ',')}%</strong>!`;
  }

  toolSnapshots.dip = {
    title: 'BIỂU ĐỒ TRUNG BÌNH GIÁ & KHẢ NĂNG VỀ BỜ KHI GIẢM ĐIỂM',
    subTitle: `Vốn cũ: ${fmt(invested)} (tạm lỗ -${lossPct}%)  •  Nạp thêm chiết khấu: +${fmt(add)}`,
    fileName: `fsip365-ve-bo-trung-binh-gia.png`,
    kpis: [
      { color: '#d97706', text: `Tỷ lệ tạm lỗ sau trung bình giá: -${newLossPct.toFixed(2).replace('.', ',')}%  |  Mức cần hồi phục để về bờ: +${recoveryWithDip.toFixed(2).replace('.', ',')}% (so với +${recoveryWithoutDip.toFixed(2).replace('.', ',')}% nếu đứng im)` },
      { color: '#059669', text: `Nếu thị trường hồi về đúng đỉnh cũ: Tài sản đạt ${fmt(valAtOldPeak)} (Lãi ròng +${fmt(profitAtOldPeak)})` }
    ]
  };

  renderDipChart(invested, currentVal, totalInvested, totalCurrentVal, valAtOldPeak);
}

/* ================= XUẤT ẢNH PNG BIỂU ĐỒ KÈM WATERMARK CHUẨN FSIP365 ================= */
function exportToolChartPng(toolKind) {
  if (typeof Chart === 'undefined') {
    if (typeof showFsipToast === 'function') showFsipToast('Thư viện biểu đồ chưa sẵn sàng, vui lòng thử lại.');
    return;
  }

  const chartMap = {
    sip: sipChartInstance,
    goal: goalChartInstance,
    compare: compareChartInstance,
    dip: dipChartInstance,
    retire: typeof retireChartInstance !== 'undefined' ? retireChartInstance : null
  };

  const sourceChart = chartMap[toolKind];
  const snap = toolSnapshots[toolKind];
  if (!sourceChart || !snap) {
    if (typeof showFsipToast === 'function') showFsipToast('Chưa có dữ liệu biểu đồ để xuất ảnh.');
    return;
  }

  const W = 1360;
  const kpiList = snap.kpis || [];
  const kpiLineHeight = 22;
  const subLineHeight = 22;

  const exportCanvas = document.createElement('canvas');
  exportCanvas.width = W;
  const measureCtx = exportCanvas.getContext('2d');
  const wrapFn = typeof wrapCanvasLines === 'function' ? wrapCanvasLines : ((c, t) => [String(t || '')]);

  measureCtx.font = "700 26px 'Be Vietnam Pro', sans-serif";
  const titleLines = wrapFn(measureCtx, snap.title, W - 300);
  const titleBlockH = titleLines.length * 32;

  measureCtx.font = "500 15.5px 'Be Vietnam Pro', sans-serif";
  const subLines = wrapFn(measureCtx, snap.subTitle, W - 300);
  const subBlockH = subLines.length * subLineHeight;

  const headerBottomY = Math.max(88, 56 + titleBlockH - 26 + 8 + subBlockH);
  const chartTopY = headerBottomY + 14;
  const chartW = 1272;
  const chartH = 530;

  measureCtx.font = "600 14px 'Be Vietnam Pro', sans-serif";
  const wrappedKpis = kpiList.map(item => ({
    color: item.color || '#059669',
    lines: wrapFn(measureCtx, item.text, W - 140)
  }));
  const totalKpiLines = wrappedKpis.reduce((sum, item) => sum + item.lines.length, 0);
  const footerTopY = chartTopY + chartH + 16;
  const footerBoxH = 50 + totalKpiLines * kpiLineHeight + Math.max(0, wrappedKpis.length - 1) * 4;
  const H = footerTopY + footerBoxH + 30;

  exportCanvas.height = H;
  const ctx = exportCanvas.getContext('2d');

  // Nền trắng & dải viền thương hiệu trên cùng
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, W, 10);
  ctx.fillStyle = '#d97706';
  ctx.fillRect(0, 10, W, 4);

  // Tiêu đề & phụ đề kịch bản (tự xuống dòng tránh đè badge)
  ctx.fillStyle = '#0f172a';
  ctx.font = "700 26px 'Be Vietnam Pro', sans-serif";
  titleLines.forEach((line, idx) => {
    ctx.fillText(line, 44, 56 + idx * 32);
  });

  ctx.fillStyle = '#475569';
  ctx.font = "500 15.5px 'Be Vietnam Pro', sans-serif";
  const subStartY = 56 + (titleLines.length - 1) * 32 + 30;
  subLines.forEach((line, idx) => {
    ctx.fillText(line, 44, subStartY + idx * subLineHeight);
  });

  // Huy hiệu góc phải FSIP365.com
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

  // Render lại biểu đồ ở độ phân giải chuẩn PC + Watermark giữa biểu đồ
  const tmpCanvas = document.createElement('canvas');
  tmpCanvas.width = chartW;
  tmpCanvas.height = chartH;
  const tmpCtx = tmpCanvas.getContext('2d');

  const clonedDatasets = sourceChart.data.datasets.map(ds => ({
    ...ds,
    data: Array.isArray(ds.data) ? ds.data.slice() : ds.data,
    backgroundColor: Array.isArray(ds.backgroundColor) ? ds.backgroundColor.slice() : ds.backgroundColor
  }));

  const centerWatermarkPlugin = {
    id: 'fsipToolCenterWatermark',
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
      const subWidth = c.measureText('Open Mindset • Công cụ Lãi kép & Tích sản').width;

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
      c.fillText('Open Mindset • Công cụ Lãi kép & Tích sản', 0, subOffsetY);
      c.restore();
    }
  };

  const isGoalStacked = toolKind === 'goal';
  const tmpChart = new Chart(tmpCtx, {
    type: sourceChart.config.type || 'line',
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
          stacked: isGoalStacked,
          grid: { display: false },
          ticks: { font: { family: "'Be Vietnam Pro', sans-serif", size: 12 } }
        },
        y: {
          stacked: isGoalStacked,
          beginAtZero: true,
          grid: { color: '#e2e8f0' },
          ticks: {
            font: { family: "'Be Vietnam Pro', sans-serif", size: 12 },
            callback: function(value) { return fmtShort(value); }
          }
        }
      }
    },
    plugins: [centerWatermarkPlugin]
  });

  ctx.drawImage(tmpCanvas, 44, chartTopY);
  tmpChart.destroy();

  // Khung tóm tắt KPI & Nguồn phía dưới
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
    ctx.font = "600 14px 'Be Vietnam Pro', sans-serif";
    item.lines.forEach(line => {
      ctx.fillText(line, 76, curY);
      curY += kpiLineHeight;
    });
    curY += 4;
  });

  const sourceY = curY + 4;
  ctx.fillStyle = '#64748b';
  ctx.font = "500 13px 'Be Vietnam Pro', sans-serif";
  ctx.fillText('Nguồn công cụ: https://fsip365.com — Dự án Giáo dục Tài chính Cá nhân Open Mindset', 60, sourceY);

  exportCanvas.toBlob(blob => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = snap.fileName || 'fsip365-laikep-bieudo.png';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    if (typeof showFsipToast === 'function') {
      showFsipToast(`📸 Đã tải ảnh ${snap.fileName} (có watermark fsip365.com)!`);
    }
  }, 'image/png');
}


/* ================= COPY TÓM TẮT KẾT QUẢ RA TEXT (ZALO / FACEBOOK) ================= */
function copyToolSummaryText(toolKind) {
  const snap = toolSnapshots[toolKind];
  if (!snap) {
    if (typeof showFsipToast === 'function') showFsipToast('Chưa có dữ liệu kết quả để sao chép.');
    return;
  }
  const lines = [
    `📊 ${snap.title} — FSIP365.com`,
    `⚙️ ${snap.subTitle}`
  ];
  (snap.kpis || []).forEach(k => {
    lines.push(`• ${k.text}`);
  });
  lines.push(`👉 Tự tính toán miễn phí tại: https://fsip365.com/#cong-cu`);
  if (typeof copyTextToClipboard === 'function') {
    copyTextToClipboard(lines.join('\n'), '📋 Đã copy tóm tắt kết quả! Bạn có thể dán ngay vào Zalo hoặc Facebook.');
  }
}
