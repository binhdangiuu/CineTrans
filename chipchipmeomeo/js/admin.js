// Trang Quản trị: thiết bị đang đăng nhập, lịch sử đăng nhập, quản lý tài khoản.
import { esc, $, $$, device, fmtDateTime, ago, place } from './util.js';
import { api, currentSessionId } from './store.js';

let filter = 'all';
let data = null;
let mySession = null;

export async function renderAdmin({ app, header, bindHeader, toast }) {
  app.innerHTML = `
  <div class="wrap">
    ${header}
    <section class="admin-head">
      <div>
        <h1>Quản trị</h1>
        <p class="note">Mật khẩu được mã hóa một chiều nên không ai xem lại được, kể cả quản trị viên. Khi nghi ngờ, hãy đặt mật khẩu mới và đăng xuất các thiết bị lạ.</p>
      </div>
      <button class="btn btn-ghost pop" id="reload">Tải lại</button>
    </section>
    <div id="adminBody"><p class="empty">Đang tải dữ liệu…</p></div>
  </div>
  <dialog class="ask" id="ask"></dialog>`;
  bindHeader();

  const ctx = { toast, reload: () => load(ctx) };
  $('#reload').onclick = ctx.reload;
  await load(ctx);
}

async function load(ctx) {
  try {
    [data, mySession] = await Promise.all([api('admin', { action: 'overview' }), currentSessionId()]);
    draw(ctx);
  } catch (e) {
    $('#adminBody').innerHTML = `<p class="empty">Không tải được dữ liệu quản trị: ${esc(e.message)}</p>`;
  }
}

/* Đánh dấu lần đăng nhập thành công từ nơi hoặc thiết bị chưa từng thấy với tài khoản đó */
function markEvents(events) {
  const seenAcc = new Set(), seenKey = new Set();
  const out = [...events].sort((a, b) => Date.parse(a.at) - Date.parse(b.at)).map((e) => {
    const dev = device(e.user_agent);
    let flag = '';
    if (e.ok) {
      const acc = String(e.email || '').toLowerCase();
      const k = `${acc}|${e.country || ''}|${dev}`;
      if (!seenAcc.has(acc)) flag = 'first';
      else if (!seenKey.has(k)) flag = 'new';
      seenAcc.add(acc); seenKey.add(k);
    }
    return { ...e, dev, flag };
  });
  return out.reverse();
}

function draw(ctx) {
  const { sessions, me } = data;
  const pendingUsers = data.users.filter((u) => u.pending);
  const users = data.users.filter((u) => !u.pending);
  // Cập nhật số chờ duyệt trên thanh menu
  const navLink = $('.nav a[href="#/quan-tri"]');
  if (navLink) { $('.badge', navLink)?.remove(); if (pendingUsers.length) navLink.insertAdjacentHTML('beforeend', `<span class="badge" title="Đang chờ duyệt">${pendingUsers.length}</span>`); }
  const events = markEvents(data.events);
  const week = Date.now() - 7 * 86400e3;
  const failsWeek = events.filter((e) => !e.ok && Date.parse(e.at) > week).length;
  const newWeek = events.filter((e) => e.flag === 'new' && Date.parse(e.at) > week).length;

  const shown = events.filter((e) => filter === 'all' || (filter === 'fail' ? !e.ok : e.flag === 'new' || e.flag === 'first'));

  $('#adminBody').innerHTML = `
    ${pendingUsers.length ? `<section class="panel pending">
      <div class="section-head"><h2>Chờ duyệt (${pendingUsers.length})</h2></div>
      <p class="note">Những người này tự đăng ký. Họ chưa đăng nhập được cho tới khi bạn bấm Duyệt. Không nhận ra người nào thì bấm Từ chối.</p>
      <div class="rows">
        ${pendingUsers.map((u) => `<div class="arow">
          <div class="grow">
            <b>${esc(u.name || u.email)}</b>
            <small>${esc(u.email)}, gửi lúc ${esc(fmtDateTime(u.created_at))}</small>
          </div>
          <div class="arow-actions">
            <button class="btn btn-pink pop" data-approve="${u.id}">Duyệt</button>
            <button class="btn btn-ghost pop danger" data-reject="${u.id}">Từ chối</button>
          </div>
        </div>`).join('')}
      </div>
    </section>` : ''}
    <div class="stats">
      <div class="stat"><b>${sessions.length}</b><span>thiết bị đang đăng nhập</span></div>
      <div class="stat ${failsWeek ? 'warn' : ''}"><b>${failsWeek}</b><span>lần đăng nhập không thành công trong 7 ngày</span></div>
      <div class="stat ${newWeek ? 'warn' : ''}"><b>${newWeek}</b><span>lần đăng nhập từ nơi hoặc thiết bị mới trong 7 ngày</span></div>
      <div class="stat"><b>${users.length}</b><span>tài khoản</span></div>
    </div>

    <section class="panel">
      <div class="section-head"><h2>Thiết bị đang đăng nhập</h2></div>
      <div class="rows">
        ${sessions.length ? sessions.map((s) => {
          const mine = s.id === mySession;
          return `<div class="arow">
            <div class="grow">
              <b>${esc(device(s.user_agent))}${mine ? ' <span class="pill">Thiết bị này</span>' : ''}</b>
              <small>${esc(s.email)}, IP ${esc(s.ip || 'không rõ')}, hoạt động ${esc(ago(s.last))}, đăng nhập lúc ${esc(fmtDateTime(s.created_at))}</small>
            </div>
            ${mine ? '' : `<button class="btn btn-ghost pop" data-end="${esc(s.id)}">Đăng xuất thiết bị này</button>`}
          </div>`;
        }).join('') : '<p class="empty">Không có thiết bị nào.</p>'}
      </div>
    </section>

    <section class="panel">
      <div class="section-head">
        <h2>Lịch sử đăng nhập</h2>
        <div class="chips" role="group" aria-label="Lọc lịch sử">
          ${[['all', 'Tất cả'], ['fail', 'Không vào được'], ['new', 'Nơi hoặc thiết bị mới']]
            .map(([id, t]) => `<button class="chip pop" data-filter="${id}" aria-pressed="${filter === id}">${t}</button>`).join('')}
        </div>
      </div>
      <div class="table-box">
        <table class="tbl">
          <thead><tr><th>Thời gian</th><th>Tài khoản</th><th>Kết quả</th><th>Nơi</th><th>IP</th><th>Thiết bị</th></tr></thead>
          <tbody>
            ${shown.length ? shown.map((e) => `<tr class="${e.ok ? (e.flag === 'new' ? 'is-new' : '') : 'is-fail'}">
              <td>${esc(fmtDateTime(e.at))}</td>
              <td>${esc(e.email || 'không rõ')}</td>
              <td>${e.ok
                ? `Thành công${e.flag === 'new' ? ' <span class="tag warn">Nơi/thiết bị mới</span>' : e.flag === 'first' ? ' <span class="tag">Lần đầu</span>' : ''}`
                : '<span class="tag warn">Không vào được</span>'}</td>
              <td>${esc(place(e.country, e.city))}</td>
              <td class="mono">${esc(e.ip || '—')}</td>
              <td title="${esc(e.user_agent || '')}">${esc(e.dev)}</td>
            </tr>`).join('') : '<tr><td colspan="6" class="empty">Chưa có lần đăng nhập nào.</td></tr>'}
          </tbody>
        </table>
      </div>
      <p class="note">Lưu 300 lần gần nhất. Di chuột lên cột Thiết bị để xem thông tin đầy đủ.</p>
    </section>

    <section class="panel">
      <div class="section-head"><h2>Tài khoản</h2></div>
      <div class="rows">
        ${users.map((u) => `<div class="arow">
          <div class="grow">
            <b>${esc(u.name || u.email)}${u.admin ? ' <span class="pill">Quản trị</span>' : ''}${u.locked ? ' <span class="tag warn">Đã khóa</span>' : ''}${u.id === me ? ' <span class="tag">Bạn</span>' : ''}</b>
            <small>${esc(u.email)}, tạo ngày ${esc(fmtDateTime(u.created_at))}, đăng nhập gần nhất ${esc(ago(u.last_sign_in_at))}</small>
          </div>
          <div class="arow-actions">
            <button class="btn btn-ghost pop" data-pw="${u.id}">Đặt mật khẩu mới</button>
            <button class="btn btn-ghost pop" data-endall="${u.id}">Đăng xuất mọi thiết bị</button>
            ${u.id === me ? '' : u.locked
              ? `<button class="btn btn-ghost pop" data-unlock="${u.id}">Mở khóa</button>`
              : `<button class="btn btn-ghost pop" data-lock="${u.id}">Khóa</button>`}
            ${u.id === me ? '' : `<button class="btn btn-ghost pop danger" data-del="${u.id}">Xóa</button>`}
          </div>
        </div>`).join('')}
      </div>

      <form class="newacc" id="newAcc" autocomplete="off">
        <h3>Thêm tài khoản</h3>
        <div class="fields">
          <label>Tên hiển thị<input name="name" maxlength="60" placeholder="Ví dụ: Bình"></label>
          <label>Email<input name="email" type="email" required></label>
          <label>Mật khẩu (ít nhất 8 ký tự)<span class="pwbox"><input name="password" type="text" minlength="8" required autocomplete="new-password"><button type="button" class="btn btn-ghost pop" data-gen>Tạo ngẫu nhiên</button></span></label>
        </div>
        <button class="btn btn-pink pop" type="submit">Tạo tài khoản</button>
      </form>
    </section>`;

  const byId = (id) => data.users.find((u) => u.id === id);
  const run = async (action, payload, okMsg) => {
    try { await api('admin', { action, ...payload }); ctx.toast(okMsg); await ctx.reload(); }
    catch (e) { ctx.toast(e.message); }
  };

  $$('[data-approve]').forEach((b) => (b.onclick = () => {
    const u = byId(b.dataset.approve);
    run('approve', { id: u.id }, `Đã duyệt ${u.email}. Họ đăng nhập được rồi.`);
  }));
  $$('[data-reject]').forEach((b) => (b.onclick = async () => {
    const u = byId(b.dataset.reject);
    if (await confirmBox(`Từ chối ${u.email}?`, 'Yêu cầu đăng ký sẽ bị xóa. Người này có thể đăng ký lại nếu muốn.', 'Từ chối', true))
      run('delete', { id: u.id }, 'Đã từ chối yêu cầu');
  }));
  $$('[data-filter]').forEach((b) => (b.onclick = () => { filter = b.dataset.filter; draw(ctx); }));
  $$('[data-end]').forEach((b) => (b.onclick = async () => {
    if (await confirmBox('Đăng xuất thiết bị này?', 'Thiết bị đó sẽ phải đăng nhập lại. Nếu đó không phải bạn, nên đặt mật khẩu mới luôn.', 'Đăng xuất'))
      run('endSession', { sid: b.dataset.end }, 'Đã đăng xuất thiết bị');
  }));
  $$('[data-endall]').forEach((b) => (b.onclick = async () => {
    const u = byId(b.dataset.endall);
    const self = u.id === me;
    if (await confirmBox(`Đăng xuất mọi thiết bị của ${u.email}?`, self ? 'Bao gồm cả thiết bị bạn đang dùng, bạn sẽ phải đăng nhập lại.' : 'Mọi nơi đang dùng tài khoản này sẽ phải đăng nhập lại.', 'Đăng xuất hết'))
      run('endAllSessions', { id: u.id }, 'Đã đăng xuất mọi thiết bị');
  }));
  $$('[data-lock]').forEach((b) => (b.onclick = async () => {
    const u = byId(b.dataset.lock);
    if (await confirmBox(`Khóa ${u.email}?`, 'Tài khoản bị đăng xuất khỏi mọi thiết bị và không đăng nhập lại được cho tới khi bạn mở khóa.', 'Khóa'))
      run('lock', { id: u.id }, 'Đã khóa tài khoản');
  }));
  $$('[data-unlock]').forEach((b) => (b.onclick = () => run('unlock', { id: b.dataset.unlock }, 'Đã mở khóa tài khoản')));
  $$('[data-del]').forEach((b) => (b.onclick = async () => {
    const u = byId(b.dataset.del);
    if (await confirmBox(`Xóa hẳn ${u.email}?`, 'Tài khoản và tiến độ xem của tài khoản này sẽ bị xóa, không lấy lại được.', 'Xóa hẳn', true))
      run('delete', { id: u.id }, 'Đã xóa tài khoản');
  }));
  $$('[data-pw]').forEach((b) => (b.onclick = async () => {
    const u = byId(b.dataset.pw);
    const pw = await passwordBox(u, u.id === me);
    if (pw) run('password', { id: u.id, password: pw }, u.id === me ? 'Đã đổi mật khẩu của bạn' : 'Đã đặt mật khẩu mới và đăng xuất tài khoản đó khỏi mọi thiết bị');
  }));

  const form = $('#newAcc');
  $('[data-gen]', form).onclick = () => { form.password.value = randomPassword(); };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const btn = $('button[type="submit"]', form);
    btn.disabled = true;
    try {
      await api('admin', { action: 'create', name: form.name.value, email: form.email.value, password: form.password.value });
      ctx.toast('Đã tạo tài khoản. Nhớ gửi mật khẩu cho người dùng qua kênh riêng.');
      await ctx.reload();
    } catch (err) { ctx.toast(err.message); btn.disabled = false; }
  };
}

function randomPassword() {
  const chars = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const a = new Uint32Array(14);
  crypto.getRandomValues(a);
  return [...a].map((n) => chars[n % chars.length]).join('');
}

function confirmBox(title, text, okText, danger = false) {
  const dlg = $('#ask');
  dlg.innerHTML = `<form method="dialog" class="askf">
    <h2>${esc(title)}</h2><p>${esc(text)}</p>
    <div class="actions"><button class="btn btn-ghost pop" value="no">Thôi</button><button class="btn ${danger ? 'btn-danger' : 'btn-pink'} pop" value="yes">${esc(okText)}</button></div>
  </form>`;
  dlg.showModal();
  return new Promise((resolve) => { dlg.onclose = () => resolve(dlg.returnValue === 'yes'); });
}

function passwordBox(u, self) {
  const dlg = $('#ask');
  dlg.innerHTML = `<form method="dialog" class="askf" id="pwf">
    <h2>Đặt mật khẩu mới cho ${esc(u.email)}</h2>
    <p>${self ? 'Thiết bị khác đang đăng nhập tài khoản này vẫn giữ phiên cũ. Muốn chắc chắn, bấm thêm "Đăng xuất mọi thiết bị".' : 'Tài khoản này sẽ bị đăng xuất khỏi mọi thiết bị và phải đăng nhập lại bằng mật khẩu mới.'}</p>
    <label class="eyebrow" for="npw">Mật khẩu mới (ít nhất 8 ký tự)</label>
    <span class="pwbox"><input id="npw" type="text" minlength="8" autocomplete="new-password"><button type="button" class="btn btn-ghost pop" id="gen2">Tạo ngẫu nhiên</button></span>
    <p class="err" id="pwerr"></p>
    <div class="actions"><button class="btn btn-ghost pop" value="no" formnovalidate>Thôi</button><button class="btn btn-pink pop" value="yes" id="pwok">Lưu mật khẩu</button></div>
  </form>`;
  const input = $('#npw', dlg);
  $('#gen2', dlg).onclick = () => { input.value = randomPassword(); };
  $('#pwok', dlg).onclick = (e) => {
    if (input.value.length < 8) { e.preventDefault(); $('#pwerr', dlg).textContent = 'Mật khẩu cần ít nhất 8 ký tự.'; }
  };
  dlg.showModal();
  input.focus();
  return new Promise((resolve) => { dlg.onclose = () => resolve(dlg.returnValue === 'yes' ? input.value : null); });
}
