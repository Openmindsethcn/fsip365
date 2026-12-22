/* FSIP365 - Bo 4 Cong cu Lai kep & Tich san */

function switchToolTab(tabName, btn) {
 document.querySelectorAll('.tool-tab-btn').forEach(b => b.classList.remove('active'));
 document.querySelectorAll('.tool-pane').forEach(p => p.classList.remove('active'));
 btn.classList.add('active');
 const targetPane = document.getElementById('pane-' + tabName);
 if (targetPane) targetPane.classList.add('active');

 if (tabName === 'sip') calcSIP();
 if (tabName === 'goal') calcGoal();
 if (tabName === 'compare') calcCompareChannels();
 if (tabName === 'dip') calcDip();
 }

 /* --- Tool 1: SIP & Compounding --- */
 function renderSipChart(labels, totalSeries, principalSeries, realSeries) {
 if (typeof Chart === 'undefined') return;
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
 const P = parseFloat(document.getElementById('initial').value) || 0;
 const PMT = parseFloat(document.getElementById('monthly').value) || 0;
 const years = Math.min(Math.max(parseInt(document.getElementById('years').value, 10) || 1, 1), 40);
 const annualRate = (parseFloat(document.getElementById('rate').value) || 0) / 100;
 const inf = (parseFloat(document.getElementById('inflation').value) || 0) / 100;

 const r = Math.pow(1 + annualRate, 1/12) - 1;

 const labels = ['Bắt đầu'];
 const totalSeries = [Math.round(P)];
 const principalSeries = [Math.round(P)];
 const realSeries = [Math.round(P)];

 for (let y = 1; y <= years; y++) {
 const m = y * 12;
 let val = P * Math.pow(1 + r, m);
 if (r > 0) {
 val += PMT * ((Math.pow(1 + r, m) - 1) / r);
 } else {
 val += PMT * m;
 }
 const prin = P + PMT * m;
 const real = val / Math.pow(1 + inf, y);

 labels.push('Năm ' + y);
 totalSeries.push(Math.round(val));
 principalSeries.push(Math.round(prin));
 realSeries.push(Math.round(real));
 }

 const finalTotal = totalSeries[totalSeries.length - 1];
 const finalPrincipal = principalSeries[principalSeries.length - 1];
 const finalProfit = finalTotal - finalPrincipal;
 const finalReal = realSeries[realSeries.length - 1];

 document.getElementById('res-total').innerText = fmt(finalTotal);
 document.getElementById('res-principal').innerText = fmt(finalPrincipal);
 document.getElementById('res-profit').innerText = '+' + fmt(finalProfit);
 document.getElementById('res-real').innerText = fmt(finalReal);

 renderSipChart(labels, totalSeries, principalSeries, realSeries);
 }

 /* --- Tool 2: Goal-based Reverse SIP --- */
 function calcGoal() {
 const target = parseFloat(document.getElementById('goal-target').value) || 0;
 const P = parseFloat(document.getElementById('goal-initial').value) || 0;
 const years = Math.min(Math.max(parseInt(document.getElementById('goal-years').value, 10) || 1, 1), 40);
 const annualRate = (parseFloat(document.getElementById('goal-rate').value) || 0) / 100;

 const m = years * 12;
 const r = Math.pow(1 + annualRate, 1/12) - 1;
 const fvInitial = P * Math.pow(1 + r, m);

 let requiredMonthly = 0;
 if (target > fvInitial) {
 if (r > 0) {
 requiredMonthly = (target - fvInitial) / ((Math.pow(1 + r, m) - 1) / r);
 } else {
 requiredMonthly = (target - fvInitial) / m;
 }
 }

 const totalPrincipal = P + requiredMonthly * m;
 const profitHelp = Math.max(0, target - totalPrincipal);
 const profitSharePct = target > 0 ? ((profitHelp / target) * 100).toFixed(1).replace('.', ',') : '0';

 document.getElementById('goal-res-monthly').innerText = fmt(requiredMonthly) + ' / tháng';
 document.getElementById('goal-res-principal').innerText = fmt(totalPrincipal);
 document.getElementById('goal-res-profit').innerText = '+' + fmt(profitHelp);
 document.getElementById('goal-res-note').innerHTML =
 requiredMonthly === 0
 ? `Vốn ban đầu <strong>${fmt(P)}</strong> tự sinh lời kép đã đủ chạm mục tiêu <strong>${fmt(target)}</strong> sau ${years} năm!`
 : `Lãi kép đóng góp tới <strong>${profitSharePct}%</strong> tổng tài sản mục tiêu, giúp bạn chỉ cần tự bỏ ra <strong>${fmt(totalPrincipal)}</strong>.`;
 }

 /* --- Tool 3: Fund vs Bank Savings Comparison --- */
 function renderCompareChart(labels, fundSeries, bankSeries, principalSeries) {
 if (typeof Chart === 'undefined') return;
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
 const PMT = parseFloat(document.getElementById('cmp-monthly').value) || 0;
 const years = Math.min(Math.max(parseInt(document.getElementById('cmp-years').value, 10) || 1, 1), 35);
 const bankAnnual = (parseFloat(document.getElementById('cmp-bank-rate').value) || 0) / 100;
 const fundAnnual = (parseFloat(document.getElementById('cmp-fund-rate').value) || 0) / 100;

 const rBank = Math.pow(1 + bankAnnual, 1/12) - 1;
 const rFund = Math.pow(1 + fundAnnual, 1/12) - 1;

 const labels = ['Bắt đầu'];
 const fundSeries = [0];
 const bankSeries = [0];
 const principalSeries = [0];

 for (let y = 1; y <= years; y++) {
 const m = y * 12;
 const vFund = rFund > 0 ? PMT * ((Math.pow(1 + rFund, m) - 1) / rFund) : PMT * m;
 const vBank = rBank > 0 ? PMT * ((Math.pow(1 + rBank, m) - 1) / rBank) : PMT * m;
 const prin = PMT * m;

 labels.push('Năm ' + y);
 fundSeries.push(Math.round(vFund));
 bankSeries.push(Math.round(vBank));
 principalSeries.push(Math.round(prin));
 }

 const finalFund = fundSeries[fundSeries.length - 1];
 const finalBank = bankSeries[bankSeries.length - 1];
 const diff = finalFund - finalBank;

 document.getElementById('cmp-res-fund').innerText = fmt(finalFund);
 document.getElementById('cmp-res-bank').innerText = fmt(finalBank);
 document.getElementById('cmp-res-diff').innerText = (diff >= 0 ? '+' : '') + fmt(diff);
 document.getElementById('cmp-res-note').innerHTML =
 `Sau <strong>${years} năm</strong> cùng góp <strong>${fmt(PMT)}/tháng</strong>, danh mục Quỹ mở tạo ra phần chênh lệch <strong>${fmt(Math.abs(diff))}</strong> so với Sổ tiết kiệm.`;

 renderCompareChart(labels, fundSeries, bankSeries, principalSeries);
 }

 /* --- Tool 4: Buy the Dip / DCA Recovery --- */
 function calcDip() {
 const invested = parseFloat(document.getElementById('dip-invested').value) || 0;
 const lossPct = Math.min(Math.max(parseFloat(document.getElementById('dip-loss').value) || 0, 0), 95);
 const add = parseFloat(document.getElementById('dip-add').value) || 0;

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

 document.getElementById('dip-res-newloss').innerText = `-${newLossPct.toFixed(2).replace('.', ',')}%`;
 document.getElementById('dip-res-breakeven').innerText = `+${recoveryWithDip.toFixed(2).replace('.', ',')}%`;
 document.getElementById('dip-res-profit').innerText = `+${fmt(profitAtOldPeak)}`;
 document.getElementById('dip-res-note').innerHTML =
 `Nếu đứng im không mua thêm, quỹ cần hồi <strong>+${recoveryWithoutDip.toFixed(2).replace('.', ',')}%</strong> mới hòa vốn. Nhờ nạp thêm tiền lúc thị trường chiết khấu, điểm hòa vốn rút xuống chỉ còn <strong>+${recoveryWithDip.toFixed(2).replace('.', ',')}%</strong>!`;
 }
