// Các hàm nhỏ dùng chung

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

// Bỏ dấu tiếng Việt để tìm kiếm: "Lâu đài" -> "lau dai"
export const fold = (s) =>
  String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd');

export const fmtTime = (sec) => {
  if (!isFinite(sec) || sec < 0) sec = 0;
  sec = Math.floor(sec);
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  const mm = String(m).padStart(h ? 2 : 1, '0'), ss = String(s).padStart(2, '0');
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
};

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export const mediaUrl = (base, path) => {
  if (!path) return '';
  if (/^https?:\/\//.test(path)) return path;
  return base.replace(/\/?$/, '/') + path.replace(/^\//, '');
};

export function throttle(fn, ms) {
  let last = 0;
  return (...a) => {
    const now = Date.now();
    if (now - last >= ms) { last = now; fn(...a); }
  };
}

// "Chrome trên Windows", "Safari trên iPhone"...
export function device(ua) {
  ua = String(ua || '');
  if (!ua) return 'Không rõ thiết bị';
  const b = /Edg\//.test(ua) ? 'Edge' : /coc_coc_browser/i.test(ua) ? 'Cốc Cốc' : /OPR\/|Opera/.test(ua) ? 'Opera'
    : /Firefox\//.test(ua) ? 'Firefox' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Chrome\/|CriOS/.test(ua) ? 'Chrome'
    : /Safari\//.test(ua) ? 'Safari' : /curl|python|node|axios|wget|bot/i.test(ua) ? 'Công cụ tự động' : 'Trình duyệt khác';
  const o = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows'
    : /Mac OS X|Macintosh/.test(ua) ? 'macOS' : /CrOS/.test(ua) ? 'ChromeOS' : /Linux/.test(ua) ? 'Linux' : '';
  return o ? `${b} trên ${o}` : b;
}

export const fmtDateTime = (iso) =>
  iso ? new Date(iso).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' }) : '—';

export function ago(iso) {
  if (!iso) return 'chưa bao giờ';
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
  if (s < 60) return 'vừa xong';
  if (s < 3600) return `${Math.floor(s / 60)} phút trước`;
  if (s < 86400) return `${Math.floor(s / 3600)} giờ trước`;
  if (s < 86400 * 30) return `${Math.floor(s / 86400)} ngày trước`;
  return fmtDateTime(iso);
}

let regionNames;
export function place(country, city) {
  if (!country && !city) return 'Không rõ';
  let c = country || '';
  try { regionNames = regionNames || new Intl.DisplayNames(['vi'], { type: 'region' }); c = country ? regionNames.of(country) : ''; } catch { /* giữ mã nước */ }
  return [city, c].filter(Boolean).join(', ');
}
