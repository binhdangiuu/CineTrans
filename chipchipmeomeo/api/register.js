// POST /api/register — người lạ gửi yêu cầu đăng ký. Tài khoản được tạo ở trạng thái "chờ duyệt" (bị khóa),
// chỉ đăng nhập được sau khi quản trị viên bấm Duyệt trong trang Quản trị.
// Đăng ký công khai của Supabase vẫn TẮT: mọi tài khoản đều đi qua hàm này hoặc do admin tạo.
import { configured, json, sb, readJson } from './_lib.js';

const LOCK_FOREVER = '876000h';
const MAX_PENDING = 20; // chặn người lạ gửi hàng loạt

export default {
  async fetch(request) {
    if (request.method !== 'POST') return json({ error: 'Chỉ nhận POST' }, 405);
    if (!configured()) return json({ error: 'Server chưa cấu hình SUPABASE_URL và SUPABASE_SECRET_KEY' }, 500);

    const body = await readJson(request);
    if (body.website) return json({ ok: true }); // ô ẩn dành cho robot: giả vờ thành công

    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const name = String(body.name || '').trim().slice(0, 60);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 120) return json({ error: 'Email không hợp lệ' }, 400);
    if (password.length < 8) return json({ error: 'Mật khẩu cần ít nhất 8 ký tự' }, 400);
    if (password.length > 72) return json({ error: 'Mật khẩu tối đa 72 ký tự' }, 400);

    try {
      const list = await sb('/auth/v1/admin/users?page=1&per_page=500');
      const pending = (list?.users || []).filter((u) => u.app_metadata?.pending === true).length;
      if (pending >= MAX_PENDING) return json({ error: 'Đang có quá nhiều yêu cầu chờ duyệt. Bạn thử lại sau nhé.' }, 429);

      let created;
      try {
        created = await sb('/auth/v1/admin/users', {
          method: 'POST',
          body: { email, password, email_confirm: true, app_metadata: { pending: true }, user_metadata: { full_name: name } },
        });
      } catch (e) {
        // Email đã có tài khoản: vẫn trả "ok" để người ngoài không dò được email nào đang dùng
        if (e.status === 422 || /already|registered|exists/i.test(e.message)) return json({ ok: true });
        throw e;
      }
      const uid = (created.user || created).id;
      try {
        await sb(`/auth/v1/admin/users/${uid}`, { method: 'PUT', body: { ban_duration: LOCK_FOREVER } });
      } catch (e) {
        // Không khóa được thì xóa luôn, tuyệt đối không để lại tài khoản chưa duyệt mà đăng nhập được
        await sb(`/auth/v1/admin/users/${uid}`, { method: 'DELETE' }).catch(() => {});
        throw e;
      }
      return json({ ok: true });
    } catch (e) {
      return json({ error: 'Chưa gửi được yêu cầu, bạn thử lại sau nhé.' }, 500);
    }
  },
};
