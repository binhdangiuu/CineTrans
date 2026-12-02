// POST /api/admin — các việc của quản trị viên. Mọi yêu cầu đều kiểm tra token và quyền admin trước.
// body.action: me | overview | create | approve | password | lock | unlock | delete | endSession | endAllSessions
import { configured, json, sb, userFromRequest, isAdmin, readJson } from './_lib.js';

const LOCK_FOREVER = '876000h'; // ~100 năm

const slim = (u) => ({
  id: u.id,
  email: u.email,
  name: u.user_metadata?.full_name || u.user_metadata?.name || '',
  created_at: u.created_at,
  last_sign_in_at: u.last_sign_in_at,
  locked: Boolean(u.banned_until && Date.parse(u.banned_until) > Date.now()),
  admin: isAdmin(u),
  pending: u.app_metadata?.pending === true,
});

const isUuid = (s) => /^[0-9a-f-]{36}$/i.test(String(s || ''));

export default {
  async fetch(request) {
    if (request.method !== 'POST') return json({ error: 'Chỉ nhận POST' }, 405);
    if (!configured()) return json({ error: 'Server chưa cấu hình SUPABASE_URL và SUPABASE_SECRET_KEY' }, 500);

    const me = await userFromRequest(request);
    if (!me) return json({ error: 'Bạn cần đăng nhập' }, 401);
    const body = await readJson(request);
    const admin = isAdmin(me);
    if (body.action === 'me') {
      if (!admin) return json({ admin: false });
      let pending = 0;
      try { pending = ((await sb('/auth/v1/admin/users?page=1&per_page=500'))?.users || []).filter((u) => u.app_metadata?.pending === true).length; } catch { /* không đếm được thì bỏ qua */ }
      return json({ admin: true, pending });
    }
    if (!admin) return json({ error: 'Chỉ quản trị viên mới làm được việc này' }, 403);

    const id = body.id;
    const notSelf = () => { if (id === me.id) { const e = new Error('Không thể làm việc này với chính tài khoản đang dùng'); e.status = 400; throw e; } };
    const needId = () => { if (!isUuid(id)) { const e = new Error('Thiếu hoặc sai mã tài khoản'); e.status = 400; throw e; } };

    try {
      switch (body.action) {
        case 'overview': {
          const [users, events, sessions] = await Promise.all([
            sb('/auth/v1/admin/users?page=1&per_page=500'),
            sb('/rest/v1/login_events?select=*&order=at.desc&limit=300'),
            sb('/rest/v1/rpc/admin_sessions', { method: 'POST', body: {} }),
          ]);
          return json({ me: me.id, users: (users?.users || []).map(slim), events: events || [], sessions: sessions || [] });
        }
        case 'create': {
          const email = String(body.email || '').trim().toLowerCase();
          const password = String(body.password || '');
          if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: 'Email không hợp lệ' }, 400);
          if (password.length < 8) return json({ error: 'Mật khẩu cần ít nhất 8 ký tự' }, 400);
          const u = await sb('/auth/v1/admin/users', {
            method: 'POST',
            body: { email, password, email_confirm: true, user_metadata: { full_name: String(body.name || '').trim().slice(0, 60) } },
          });
          return json({ ok: true, user: slim(u.user || u) });
        }
        case 'approve': {
          needId();
          await sb(`/auth/v1/admin/users/${id}`, { method: 'PUT', body: { ban_duration: 'none', app_metadata: { pending: false } } });
          return json({ ok: true });
        }
        case 'password': {
          needId();
          const password = String(body.password || '');
          if (password.length < 8) return json({ error: 'Mật khẩu cần ít nhất 8 ký tự' }, 400);
          await sb(`/auth/v1/admin/users/${id}`, { method: 'PUT', body: { password } });
          // Đổi mật khẩu người khác thì đăng xuất họ khỏi mọi thiết bị luôn
          if (id !== me.id) await sb('/rest/v1/rpc/admin_end_user_sessions', { method: 'POST', body: { uid: id } });
          return json({ ok: true });
        }
        case 'lock': {
          needId(); notSelf();
          await sb(`/auth/v1/admin/users/${id}`, { method: 'PUT', body: { ban_duration: LOCK_FOREVER } });
          await sb('/rest/v1/rpc/admin_end_user_sessions', { method: 'POST', body: { uid: id } });
          return json({ ok: true });
        }
        case 'unlock': {
          needId();
          await sb(`/auth/v1/admin/users/${id}`, { method: 'PUT', body: { ban_duration: 'none', app_metadata: { pending: false } } });
          return json({ ok: true });
        }
        case 'delete': {
          needId(); notSelf();
          await sb(`/auth/v1/admin/users/${id}`, { method: 'DELETE' });
          return json({ ok: true });
        }
        case 'endSession': {
          if (!isUuid(body.sid)) return json({ error: 'Thiếu mã phiên' }, 400);
          await sb('/rest/v1/rpc/admin_end_session', { method: 'POST', body: { sid: body.sid } });
          return json({ ok: true });
        }
        case 'endAllSessions': {
          needId();
          await sb('/rest/v1/rpc/admin_end_user_sessions', { method: 'POST', body: { uid: id } });
          return json({ ok: true });
        }
        default:
          return json({ error: 'Không rõ yêu cầu' }, 400);
      }
    } catch (e) {
      return json({ error: e.message }, e.status && e.status < 500 ? e.status : 500);
    }
  },
};
