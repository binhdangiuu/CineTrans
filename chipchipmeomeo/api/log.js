// POST /api/log — ghi lại mỗi lần đăng nhập (thành công hoặc sai mật khẩu) kèm IP, nơi và thiết bị.
import { configured, json, sb, userFromRequest, clientInfo, readJson } from './_lib.js';

export default {
  async fetch(request) {
    if (request.method !== 'POST') return json({ error: 'Chỉ nhận POST' }, 405);
    if (!configured()) return json({ error: 'Server chưa cấu hình Supabase' }, 500);

    const body = await readJson(request);
    let user = null;
    if (body.ok) {
      // Báo "đăng nhập thành công" thì phải kèm token thật, không tin lời trình duyệt
      user = await userFromRequest(request);
      if (!user) return json({ error: 'Token không hợp lệ' }, 401);
    }

    try {
      await sb('/rest/v1/login_events', {
        method: 'POST',
        headers: { Prefer: 'return=minimal' },
        body: {
          user_id: user ? user.id : null,
          email: user ? user.email : String(body.email || '').trim().toLowerCase().slice(0, 200) || null,
          ok: Boolean(user),
          ...clientInfo(request),
        },
      });
      return json({ ok: true });
    } catch (e) {
      return json({ error: e.message }, 500);
    }
  },
};
