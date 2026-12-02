// Đăng nhập, lưu tiến độ xem và gọi các hàm server.
// - Có cấu hình Supabase: bắt buộc đăng nhập, mỗi lần đăng nhập (đúng hay sai) đều được ghi lại cho quản trị viên.
// - Chưa cấu hình: chỉ chạy được trên máy (localhost) ở chế độ thử, không có đăng nhập.
import { CONFIG } from './config.js';

const LS_PROGRESS = 'mhs.progress';

let sb = null;          // Supabase client
let user = null;        // { id, name, email }

export const isDemo = () => !(CONFIG.SUPABASE_URL && CONFIG.SUPABASE_KEY);
export const isLocal = () => ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);

function readLS(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}
function writeLS(key, val) {
  try { localStorage.setItem(key, JSON.stringify(val)); } catch { /* bộ nhớ đầy hoặc bị chặn */ }
}

const nameFrom = (u) => u?.user_metadata?.full_name || u?.user_metadata?.name || (u?.email || '').split('@')[0];
const toUser = (u) => (u ? { id: u.id, email: u.email, name: nameFrom(u) } : null);

export async function initAuth(onSignedOut) {
  if (isDemo()) {
    user = { id: 'me', name: 'Bạn', email: '' };
    return user;
  }
  const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
  sb = createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_KEY);
  const { data } = await sb.auth.getSession();
  user = toUser(data.session?.user);
  // Bị khóa, bị đăng xuất từ xa hoặc phiên hết hạn -> quay về màn hình đăng nhập
  sb.auth.onAuthStateChange((_evt, session) => {
    if (!session && user) { user = null; onSignedOut?.(); }
  });
  return user;
}

export const currentUser = () => user;

async function token() {
  if (!sb) return null;
  const { data } = await sb.auth.getSession();
  return data.session?.access_token || null;
}

// Mã phiên đăng nhập hiện tại (để trang Quản trị đánh dấu "thiết bị này")
export async function currentSessionId() {
  const t = await token();
  if (!t) return null;
  try {
    const p = JSON.parse(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return p.session_id || null;
  } catch { return null; }
}

// Gọi hàm server trong thư mục api/
export async function api(name, body) {
  const t = await token();
  const res = await fetch(`/api/${name}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(t ? { Authorization: `Bearer ${t}` } : {}) },
    body: JSON.stringify(body || {}),
  });
  let data = {};
  try { data = await res.json(); } catch { /* không phải JSON */ }
  if (!res.ok) throw new Error(data.error || `Lỗi máy chủ (${res.status})`);
  return data;
}

export async function checkAdmin() {
  if (isDemo()) return { admin: false, pending: 0 };
  try { const r = await api('admin', { action: 'me' }); return { admin: Boolean(r.admin), pending: r.pending || 0 }; } catch { return { admin: false, pending: 0 }; }
}

// Gửi yêu cầu đăng ký: tài khoản chỉ dùng được sau khi quản trị viên duyệt
export async function register(name, email, password, website) {
  email = String(email || '').trim();
  if (!email || !password) throw new Error('Bạn nhập email và mật khẩu nhé.');
  if (password.length < 8) throw new Error('Mật khẩu cần ít nhất 8 ký tự.');
  await api('register', { name, email, password, website });
}

export async function signIn(email, password) {
  if (isDemo()) return user;
  email = String(email || '').trim();
  if (!email || !password) throw new Error('Bạn nhập email và mật khẩu nhé.');
  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error) {
    api('log', { email, ok: false }).catch(() => {});
    if (/banned/i.test(error.message)) throw new Error('Tài khoản đang chờ duyệt hoặc đã bị khóa.');
    if (/invalid login|invalid credentials/i.test(error.message)) throw new Error('Sai email hoặc mật khẩu.');
    throw new Error(error.message);
  }
  user = toUser(data.user);
  api('log', { ok: true }).catch(() => {});
  return user;
}

export async function signOut() {
  if (isDemo()) return;
  user = null;
  await sb.auth.signOut({ scope: 'local' });
}

// Tiến độ: Map với khóa "filmId:tập" -> { film, ep, pos, dur, ver, at }
export async function loadProgress() {
  const map = new Map();
  if (!user) return map;
  if (isDemo()) {
    const all = readLS(LS_PROGRESS, {});
    for (const r of Object.values(all[user.id] || {})) map.set(`${r.film}:${r.ep}`, r);
    return map;
  }
  const { data, error } = await sb
    .from('watch_progress')
    .select('film_id, episode, position, duration, version, updated_at');
  if (error) { console.warn('Không tải được tiến độ xem:', error.message); return map; }
  for (const r of data) {
    map.set(`${r.film_id}:${r.episode}`, {
      film: r.film_id, ep: r.episode, pos: r.position, dur: r.duration, ver: r.version, at: Date.parse(r.updated_at),
    });
  }
  return map;
}

export async function saveProgress(rec) {
  if (!user) return;
  if (isDemo()) {
    const all = readLS(LS_PROGRESS, {});
    all[user.id] = all[user.id] || {};
    all[user.id][`${rec.film}:${rec.ep}`] = rec;
    writeLS(LS_PROGRESS, all);
    return;
  }
  const { error } = await sb.from('watch_progress').upsert({
    user_id: user.id,
    film_id: rec.film,
    episode: rec.ep,
    position: rec.pos,
    duration: rec.dur,
    version: rec.ver,
    updated_at: new Date(rec.at).toISOString(),
  }, { onConflict: 'user_id,film_id,episode' });
  if (error) console.warn('Không lưu được tiến độ xem:', error.message);
}
