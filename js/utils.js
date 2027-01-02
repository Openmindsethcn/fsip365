/* FSIP365 - Tien ich dung chung & Dieu huong Mobile */

/* ================= 0. MOBILE STICKY NAV SCROLL-SPY ================= */
 const mobileNavBar = document.getElementById('mobile-nav-bar');
 const mobilePills = Array.from(document.querySelectorAll('.m-nav-pill'));
 const trackedSections = mobilePills
 .map(pill => document.getElementById(pill.getAttribute('data-target')))
 .filter(Boolean);

 function setActiveMobilePill(targetId) {
 mobilePills.forEach(pill => {
 const isMatch = pill.getAttribute('data-target') === targetId;
 pill.classList.toggle('active', isMatch);
 if (isMatch && mobileNavBar && window.innerWidth <= 768) {
 const scrollTarget = pill.offsetLeft - (mobileNavBar.clientWidth / 2) + (pill.clientWidth / 2);
 mobileNavBar.scrollTo({ left: Math.max(0, scrollTarget), behavior: 'smooth' });
 }
 });
 }

 mobilePills.forEach(pill => {
 pill.addEventListener('click', () => {
 setActiveMobilePill(pill.getAttribute('data-target'));
 });
 });

 const siteHeader = document.getElementById('site-header');
 let scrollTicking = false;
 window.addEventListener('scroll', () => {
 if (scrollTicking) return;
 scrollTicking = true;
 requestAnimationFrame(() => {
 const isMobile = window.innerWidth <= 768;
 if (siteHeader) {
 siteHeader.classList.toggle('is-scrolled', isMobile && window.scrollY > 56);
 }
 const headerH = siteHeader ? siteHeader.offsetHeight : (isMobile ? 48 : 64);
 const scrollPos = window.scrollY + headerH + 24;
 let currentId = trackedSections[0] ? trackedSections[0].id : '';
 for (const sec of trackedSections) {
 if (sec.offsetTop <= scrollPos) {
 currentId = sec.id;
 }
 }
 if (trackedSections.length > 0 && (window.innerHeight + window.scrollY) >= (document.documentElement.scrollHeight - 24)) {
 currentId = trackedSections[trackedSections.length - 1].id;
 }
 if (currentId) {
 setActiveMobilePill(currentId);
 }
 scrollTicking = false;
 });
 }, { passive: true });

/* ================= 1. SUITE OF 4 FINANCIAL TOOLS ================= */
 let sipChartInstance = null;
 let compareChartInstance = null;

 function fmt(n) {
 return Math.round(n).toLocaleString('vi-VN') + ' đ';
 }

 function fmtShort(val) {
 if (val >= 1e9) return (val / 1e9).toFixed(1).replace('.', ',') + ' tỷ';
 if (val >= 1e6) return Math.round(val / 1e6) + ' tr';
 return Math.round(val).toLocaleString('vi-VN');
 }

 function setVal(id, val, fn) {
 const el = document.getElementById(id);
 if (el) {
 el.value = val;
 if (typeof fn === 'function') fn();
 }
 }

 function escapeHtml(str) {
 return String(str || '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');
 }

 function safeHttpUrl(url) {
 const raw = String(url || '').trim();
 if (!raw) return '';
 try {
  const parsed = new URL(raw, window.location.origin);
  if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
   return parsed.href;
  }
 } catch (e) {}
 return '';
 }

 function wrapCanvasLines(ctx, text, maxWidth) {
 const str = String(text || '');
 if (!str) return [''];
 const words = str.split(/\s+/);
 const lines = [];
 let current = '';

 for (let i = 0; i < words.length; i++) {
  const word = words[i];
  const candidate = current ? `${current} ${word}` : word;
  if (ctx.measureText(candidate).width <= maxWidth) {
   current = candidate;
  } else {
   if (current) lines.push(current);
   if (ctx.measureText(word).width <= maxWidth) {
    current = word;
   } else {
    let chunk = '';
    for (let c = 0; c < word.length; c++) {
     const nextChunk = chunk + word[c];
     if (ctx.measureText(nextChunk).width > maxWidth && chunk) {
      lines.push(chunk);
      chunk = word[c];
     } else {
      chunk = nextChunk;
     }
    }
    current = chunk;
   }
  }
 }
 if (current) lines.push(current);
 return lines.length ? lines : [''];
 }

/* ================= 5. TOAST, SHARE URL, FUND->BACKTEST BRIDGE & PORTFOLIO COMPASS ================= */
 let toastTimer = null;
 function showFsipToast(msg) {
 const el = document.getElementById('fsip-toast');
 if (!el) return;
 el.innerText = msg;
 el.classList.add('show');
 clearTimeout(toastTimer);
 toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
 }

 function copyTextToClipboard(text, successMsg) {
 if (navigator.clipboard && navigator.clipboard.writeText) {
 navigator.clipboard.writeText(text).then(() => showFsipToast(successMsg)).catch(() => {
 fallbackCopyText(text, successMsg);
 });
 } else {
 fallbackCopyText(text, successMsg);
 }
 }

 function fallbackCopyText(text, successMsg) {
 const ta = document.createElement('textarea');
 ta.value = text;
 ta.style.position = 'fixed';
 ta.style.opacity = '0';
 document.body.appendChild(ta);
 ta.select();
 try {
 document.execCommand('copy');
 showFsipToast(successMsg);
 } catch (e) {
 showFsipToast('Không thể tự động sao chép, vui lòng thử lại.');
 }
 document.body.removeChild(ta);
 }


/* ================= 6. SITE VIEW COUNTER (CLOUDFLARE WORKERS) ================= */
const COUNTER_API_URL = 'https://fsip365-counter.hkdopenmindset.workers.dev';

async function initSiteViewCounter() {
 const countEl = document.getElementById('site-view-count');
 if (!countEl) return;

 try {
 const res = await fetch(COUNTER_API_URL, {
 method: 'POST',
 headers: { 'Content-Type': 'application/json' },
 cache: 'no-store'
 });
 if (!res.ok) throw new Error('HTTP ' + res.status);
 const data = await res.json();
 if (data && typeof data.views === 'number') {
 countEl.innerText = data.views.toLocaleString('vi-VN');
 } else {
 countEl.innerText = '—';
 }
 } catch (e) {
 countEl.innerText = '—';
 }
}

initSiteViewCounter();
