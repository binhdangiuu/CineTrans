// Phần dùng chung cho các hàm server. File bắt đầu bằng "_" nên Vercel không biến nó thành một đường dẫn API.
// Biến môi trường cần có (đặt trong Vercel -> Settings -> Environment Variables):
//   SUPABASE_URL          https://xxxx.supabase.co
//   SUPABASE_SECRET_KEY   khóa secret (sb_secret_...) hoặc service_role. CHỈ để ở server, không bao giờ đưa vào code trình duyệt.
//   ADMIN_EMAILS          email của quản trị viên, nhiều email thì cách nhau bằng dấu phẩy

const base = () => (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const key = () => process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';

export const configured = () => Boolean(base() && key());

export const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

// Gọi Supabase bằng khóa secret (bỏ qua RLS) — chỉ dùng sau khi đã kiểm tra quyền.
export async function sb(path, { method = 'GET', body, headers = {} } = {}) {
  const k = key();
  const res = await fetch(base() + path, {
    method,
    headers: { apikey: k, Authorization: `Bearer ${k}`, 'Content-Type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) {
    const msg = (data && (data.msg || data.message || data.error_description || data.error)) || `Supabase trả lỗi ${res.status}`;
    const err = new Error(msg);
    err.status = res.status;
    throw err;
  }
  return data;
}

// Xác thực người gọi bằng access token của họ (Supabase tự kiểm tra chữ ký và hạn dùng).
export async function userFromRequest(request) {
  const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
  if (!token) return null;
  const res = await fetch(base() + '/auth/v1/user', { headers: { apikey: key(), Authorization: `Bearer ${token}` } });
  if (!res.ok) return null;
  return res.json();
}

export function isAdmin(user) {
  if (!user) return false;
  const list = (process.env.ADMIN_EMAILS || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  return list.includes(String(user.email || '').toLowerCase()) || user.app_metadata?.role === 'admin';
}

// IP, nơi truy cập (Vercel tự gắn các header địa lý) và trình duyệt của người gọi
export function clientInfo(request) {
  const h = (n) => request.headers.get(n) || '';
  let city = h('x-vercel-ip-city');
  try { city = decodeURIComponent(city); } catch { /* giữ nguyên */ }
  return {
    ip: (h('x-forwarded-for').split(',')[0] || h('x-real-ip')).trim().slice(0, 64) || null,
    country: h('x-vercel-ip-country').slice(0, 8) || null,
    city: city.slice(0, 80) || null,
    user_agent: h('user-agent').slice(0, 400) || null,
  };
}

export async function readJson(request) {
  try { return await request.json(); } catch { return {}; }
}
