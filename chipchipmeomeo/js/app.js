import { CONFIG } from './config.js';
import { esc, fold, fmtTime, $, $$, mediaUrl, throttle } from './util.js';
import { initBubbles } from './bubbles.js';
import { initAuth, currentUser, signIn, register, signOut, isDemo, isLocal, checkAdmin, loadProgress, saveProgress } from './store.js';
import { renderAdmin } from './admin.js';

const app = $('#app');
const LS_VER = 'mhs.ver';

const S = {
  films: [],
  byId: new Map(),
  progress: new Map(),
  ver: (() => { try { return localStorage.getItem(LS_VER) === 'dub' ? 'dub' : 'sub'; } catch { return 'sub'; } })(),
  cc: null,          // null = theo mặc định của bản đang xem
  lq: '',            // từ khóa tìm ở thư viện
  lf: 'all',         // bộ lọc thư viện
  watch: null,       // { film, ep, video, ... } khi đang ở trang xem
  isAdmin: false,
};

/* ---------------- Khởi động ---------------- */

boot();

async function boot() {
  initBubbles();
  try {
    const res = await fetch(CONFIG.FILMS_URL, { cache: 'no-cache' });
    if (!res.ok) throw new Error(res.status);
    const data = await res.json();
    S.films = (data.films || []).filter((f) => f.id && Array.isArray(f.episodes) && f.episodes.length);
    S.films.forEach((f) => S.byId.set(f.id, f));
  } catch (e) {
    app.innerHTML = `<p class="boot">Không đọc được danh sách phim (${esc(CONFIG.FILMS_URL)}). Kiểm tra lại file films.json nhé.</p>`;
    return;
  }

  // Đưa lên mạng mà quên cấu hình đăng nhập thì không mở thư viện cho người lạ
  if (isDemo() && !isLocal()) {
    app.innerHTML = `<main class="cfg"><h1>Trang chưa bật đăng nhập</h1>
      <p>Điền SUPABASE_URL và SUPABASE_KEY trong js/config.js rồi đưa lên lại. Hướng dẫn nằm trong README.md, mục 3a.</p></main>`;
    return;
  }

  let user;
  try {
    user = await initAuth(() => {
      leaveWatch();
      S.isAdmin = false;
      renderLogin();
      toast('Phiên đăng nhập đã kết thúc, bạn đăng nhập lại nhé.');
    });
  } catch (e) {
    app.innerHTML = `<p class="boot">Không kết nối được hệ thống đăng nhập. Kiểm tra cấu hình Supabase trong js/config.js.</p>`;
    console.error(e);
    return;
  }
  if (user) await afterLogin(); else renderLogin();
}

async function afterLogin() {
  let adm;
  [S.progress, adm] = await Promise.all([loadProgress(), checkAdmin()]);
  S.isAdmin = adm.admin; S.pending = adm.pending;
  window.onhashchange = route;
  route();
}

/* ---------------- Định tuyến: #/ = thư viện, #/xem/<phim>/<tập> = xem ---------------- */

function route() {
  leaveWatch();
  if (location.hash.startsWith('#/quan-tri')) {
    if (S.isAdmin) return renderAdmin({ app, header: headerHTML('admin'), bindHeader, toast });
    location.replace('#/');
    return;
  }
  const m = location.hash.match(/^#\/xem\/([^/]+)(?:\/(\d+))?/);
  if (m) {
    const film = S.byId.get(decodeURIComponent(m[1]));
    if (film) {
      const n = Number(m[2]) || resumeEpisode(film);
      const ep = film.episodes.find((e) => e.n === n) || film.episodes[0];
      return renderWatch(film, ep);
    }
  }
  renderLibrary();
}

const watchHref = (film, n) => `#/xem/${encodeURIComponent(film.id)}${n ? '/' + n : ''}`;

/* ---------------- Tiến độ xem ---------------- */

const rec = (film, n) => S.progress.get(`${film.id}:${n}`);
const pct = (r) => (r && r.dur ? Math.min(100, Math.round((r.pos / r.dur) * 100)) : 0);
const isDone = (r) => r && r.dur && r.pos >= r.dur - 15;

function filmLast(film) {
  let best = null;
  for (const e of film.episodes) { const r = rec(film, e.n); if (r && (!best || r.at > best.at)) best = r; }
  return best;
}
function resumeEpisode(film) {
  const last = filmLast(film);
  if (!last) return film.episodes[0].n;
  if (isDone(last)) {
    const i = film.episodes.findIndex((e) => e.n === last.ep);
    return (film.episodes[i + 1] || film.episodes[i]).n;
  }
  return last.ep;
}
function recentFilms() {
  return S.films
    .map((f) => ({ f, last: filmLast(f) }))
    .filter((x) => x.last)
    .sort((a, b) => b.last.at - a.last.at);
}

function dubInfo(film) {
  const total = film.episodes.length, dub = film.episodes.filter((e) => e.dub?.video).length;
  if (dub === total) return { text: 'Có lồng tiếng Việt', low: 'có lồng tiếng Việt', warn: false, any: true };
  if (dub > 0) return { text: `Lồng tiếng ${dub}/${total} tập`, low: `lồng tiếng ${dub}/${total} tập`, warn: false, any: true };
  return { text: 'Chưa có lồng tiếng', low: 'chưa có lồng tiếng', warn: true, any: false };
}
const lengthText = (film) => (film.episodes.length > 1 ? `${film.episodes.length} tập` : 'Phim lẻ');

/* ---------------- Phần chung ---------------- */

const icon = {
  play: '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5 L13.5 8 L4 13.5 Z" fill="currentColor"/></svg>',
  pause: '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="2.5" width="3.5" height="11" rx="1" fill="currentColor"/><rect x="9.5" y="2.5" width="3.5" height="11" rx="1" fill="currentColor"/></svg>',
  bigPlay: '<svg width="32" height="32" viewBox="0 0 34 34" aria-hidden="true"><path d="M11 7 L28 17 L11 27 Z" fill="#2B0D26"/></svg>',
  full: '<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M2 7 V2 H7 M11 2 H16 V7 M16 11 V16 H11 M7 16 H2 V11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  prev: '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3 L5 8 L10 13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  next: '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3 L11 8 L6 13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  shelf: '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><rect x="1.5" y="1.5" width="5" height="5" rx="1.5" fill="currentColor"/><rect x="9.5" y="1.5" width="5" height="5" rx="1.5" fill="currentColor"/><rect x="1.5" y="9.5" width="5" height="5" rx="1.5" fill="currentColor"/><rect x="9.5" y="9.5" width="5" height="5" rx="1.5" fill="currentColor"/></svg>',
  close: '<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M2 2 L12 12 M12 2 L2 12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
};

function coverHTML(film, extraClass = '', barPct = 0) {
  const src = mediaUrl(CONFIG.MEDIA_BASE_URL, film.cover);
  return `<span class="cover ${extraClass}">${src ? `<img src="${esc(src)}" alt="" loading="lazy" onerror="this.remove()">` : ''}${
    barPct ? `<span class="bar"><i style="width:${barPct}%"></i></span>` : ''}</span>`;
}

function headerHTML(page) {
  const u = currentUser();
  const recent = recentFilms()[0];
  const watching = recent ? watchHref(recent.f, resumeEpisode(recent.f)) : '#/';
  return `
  <header class="top">
    <a class="logo" href="#/">chipchipmeomeo</a>
    <nav class="nav" aria-label="Điều hướng chính">
      <a href="#/" ${page === 'lib' ? 'aria-current="page"' : ''}>Thư viện phim</a>
      <a href="${watching}" ${page === 'watch' ? 'aria-current="page"' : ''} ${recent || page === 'watch' ? '' : 'aria-disabled="true"'}>Đang xem</a>
      ${S.isAdmin ? `<a href="#/quan-tri" ${page === 'admin' ? 'aria-current="page"' : ''}>Quản trị${S.pending ? `<span class="badge" title="Đang chờ duyệt">${S.pending}</span>` : ''}</a>` : ''}
    </nav>
    <div class="top-right">
      ${page === 'admin' ? '' : page === 'lib'
        ? `<label class="sr-only" for="lq">Tìm phim</label>
           <input id="lq" class="search" type="search" value="${esc(S.lq)}" placeholder="Tìm phim, gõ không dấu cũng được" autocomplete="off">`
        : `<button class="btn btn-line pop" data-act="shelf"><span class="dot">${icon.shelf}</span>Đổi phim</button>`}
      <button class="avatar pop" data-act="menu" aria-haspopup="true" aria-expanded="false" aria-label="Tài khoản của ${esc(u?.name)}">${esc((u?.name || '?').trim().charAt(0))}</button>
      <div class="menu" id="menu" hidden>
        ${isDemo()
          ? '<div class="who">Chế độ thử trên máy<small>Chưa bật đăng nhập, tiến độ xem lưu trên trình duyệt này</small></div>'
          : `<div class="who">${esc(u?.name)}<small>${esc(u?.email)}</small></div>
             <button class="btn btn-ghost pop" data-act="logout">Đăng xuất</button>`}
      </div>
    </div>
  </header>`;
}

function bindHeader() {
  const menuBtn = $('[data-act="menu"]'), menu = $('#menu');
  menuBtn.onclick = (e) => {
    e.stopPropagation();
    menu.hidden = !menu.hidden;
    menuBtn.setAttribute('aria-expanded', String(!menu.hidden));
  };
  document.onclick = (e) => { if (!menu.hidden && !menu.contains(e.target)) { menu.hidden = true; menuBtn.setAttribute('aria-expanded', 'false'); } };
  const out = $('[data-act="logout"]');
  if (out) out.onclick = async () => { leaveWatch(); S.isAdmin = false; await signOut(); history.replaceState(null, '', location.pathname); renderLogin(); };
}

let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 3200);
}

/* ---------------- Đăng nhập ---------------- */

function renderLogin(mode = 'login', notice = '') {
  leaveWatch();
  const reg = mode === 'register';
  app.innerHTML = `
  <main class="login">
    <form id="loginForm" novalidate>
      <div class="logo">chipchipmeomeo</div>
      ${notice ? `<p class="okmsg" role="status">${esc(notice)}</p>` : ''}
      ${reg ? `<label for="ln">Tên hiển thị (không bắt buộc)</label>
      <input id="ln" name="n" type="text" maxlength="60" autocomplete="nickname">` : ''}
      <label for="lu">Email</label>
      <input id="lu" name="u" type="email" autocomplete="username" required>
      <label for="lp">Mật khẩu${reg ? ' (ít nhất 8 ký tự)' : ''}</label>
      <input id="lp" name="p" type="password" autocomplete="${reg ? 'new-password' : 'current-password'}" ${reg ? 'minlength="8"' : ''} required>
      ${reg ? `<label for="lp2">Nhập lại mật khẩu</label>
      <input id="lp2" name="p2" type="password" autocomplete="new-password" required>
      <input class="hp" name="website" type="text" tabindex="-1" autocomplete="off" aria-hidden="true">` : ''}
      <p class="err" id="lerr" role="alert"></p>
      <button class="btn btn-pink pop" type="submit">${reg ? 'Gửi đăng ký' : 'Vào thư viện phim'}</button>
      <p class="hint">${reg
        ? 'Tài khoản mới cần được quản trị viên duyệt rồi mới đăng nhập được.'
        : 'Trang riêng tư. Mỗi lần đăng nhập, đúng hay sai, đều được ghi lại.'}</p>
      <p class="switch">${reg
        ? 'Đã có tài khoản? <button type="button" class="linkbtn" id="toLogin">Đăng nhập</button>'
        : 'Chưa có tài khoản? <button type="button" class="linkbtn" id="toRegister">Đăng ký</button>'}</p>
    </form>
  </main>`;
  const form = $('#loginForm');
  $(reg ? '#ln' : '#lu').focus();
  const goLogin = $('#toLogin'), goReg = $('#toRegister');
  if (goLogin) goLogin.onclick = () => renderLogin('login');
  if (goReg) goReg.onclick = () => renderLogin('register');
  form.onsubmit = async (e) => {
    e.preventDefault();
    const btn = $('button[type="submit"]', form);
    btn.disabled = true;
    $('#lerr').textContent = '';
    try {
      if (reg) {
        if (form.p.value !== form.p2.value) throw new Error('Hai mật khẩu chưa giống nhau.');
        await register(form.n.value, form.u.value, form.p.value, form.website.value);
        renderLogin('login', 'Đã gửi đăng ký. Khi quản trị viên duyệt xong, bạn đăng nhập bằng email và mật khẩu vừa tạo.');
        return;
      }
      await signIn(form.u.value, form.p.value);
      await afterLogin();
    } catch (err) {
      $('#lerr').textContent = err.message || (reg ? 'Chưa gửi được đăng ký.' : 'Không đăng nhập được.');
      btn.disabled = false;
    }
  };
}

/* ---------------- Thư viện ---------------- */

function renderLibrary() {
  const recent = recentFilms()[0];
  let hero = '';
  if (recent) {
    const f = recent.f, n = resumeEpisode(f), ep = f.episodes.find((e) => e.n === n);
    const r = rec(f, n);
    hero = `
    <section class="hero" aria-label="Phim bạn đang xem dở">
      <a class="hero-art pop" href="${watchHref(f, n)}" aria-label="Xem tiếp ${esc(f.title)}">
        ${coverHTML({ cover: f.banner || f.cover }, '', 0).replace('class="cover "', 'class="cover" style="position:absolute;inset:0;aspect-ratio:auto;border-radius:0"')}
        <span class="play-bubble">${icon.bigPlay}</span>
        <span class="bar"><i style="width:${pct(r)}%"></i></span>
      </a>
      <div class="hero-info">
        <div class="eyebrow">Bạn đang xem dở</div>
        <h1>${esc(f.title)}</h1>
        ${f.titleEn ? `<div class="en">${esc(f.titleEn)}</div>` : ''}
        <div class="where">${f.episodes.length > 1 ? `Tập ${n}${ep?.title ? ': ' + esc(ep.title) : ''}, ` : ''}${r ? 'đang ở phút ' + fmtTime(r.pos) : 'chưa bắt đầu'}</div>
        <div class="actions">
          <a class="btn btn-pink pop" href="${watchHref(f, n)}" data-ver="sub"><span class="dot">EN</span>Xem bản phụ đề Việt</a>
          ${ep?.dub?.video ? `<a class="btn btn-line pop" href="${watchHref(f, n)}" data-ver="dub"><span class="dot">VI</span>Xem bản lồng tiếng</a>` : ''}
        </div>
      </div>
    </section>`;
  }

  app.innerHTML = `
  <div class="wrap">
    ${headerHTML('lib')}
    ${hero}
    <section aria-labelledby="allTitle">
      <div class="section-head" style="margin-bottom:18px">
        <h2 id="allTitle">Tất cả phim</h2>
        <div class="chips" role="group" aria-label="Lọc phim">
          ${[['all', 'Tất cả'], ['dub', 'Có lồng tiếng'], ['nodub', 'Chưa có lồng tiếng']]
            .map(([id, t]) => `<button class="chip pop" data-f="${id}" aria-pressed="${S.lf === id}">${t}</button>`).join('')}
        </div>
      </div>
      <div class="grid" id="grid"></div>
    </section>
  </div>`;

  bindHeader();
  renderGrid();
  const lq = $('#lq');
  lq.oninput = () => { S.lq = lq.value; renderGrid(); };
  $$('.chip').forEach((c) => (c.onclick = () => {
    S.lf = c.dataset.f;
    $$('.chip').forEach((x) => x.setAttribute('aria-pressed', String(x === c)));
    renderGrid();
  }));
  $$('[data-ver]').forEach((a) => (a.onclick = () => setVer(a.dataset.ver)));
}

function renderGrid() {
  const q = fold(S.lq.trim());
  const list = S.films
    .filter((f) => S.lf === 'all' || (S.lf === 'dub' ? dubInfo(f).any : !dubInfo(f).any))
    .filter((f) => !q || fold(f.title).includes(q) || fold(f.titleEn).includes(q))
    .sort((a, b) => a.title.localeCompare(b.title, 'vi'));
  $('#allTitle').textContent = q ? `Kết quả tìm (${list.length})` : 'Tất cả phim';
  $('#grid').innerHTML = list.length
    ? list.map((f) => {
        const last = filmLast(f);
        const meta = last ? `Đang xem${f.episodes.length > 1 ? ' tập ' + resumeEpisode(f) : ''}` : `${lengthText(f)}, ${dubInfo(f).low}`;
        return `<a class="card pop" href="${watchHref(f)}">
          ${coverHTML(f, '', last ? pct(last) : 0)}
          <span class="t">${esc(f.title)}</span>
          ${f.titleEn ? `<span class="m">${esc(f.titleEn)}</span>` : ''}
          <span class="m ${last ? 'on' : ''}">${esc(meta)}</span>
        </a>`;
      }).join('')
    : '<p class="empty">Không tìm thấy phim nào với từ này.</p>';
}

/* ---------------- Trang xem phim ---------------- */

function setVer(v) {
  S.ver = v;
  S.cc = null;
  try { localStorage.setItem(LS_VER, v); } catch { /* bỏ qua */ }
}

function renderWatch(film, ep) {
  const idx = S.films.indexOf(film);
  const prevF = S.films[(idx - 1 + S.films.length) % S.films.length];
  const nextF = S.films[(idx + 1) % S.films.length];
  const di = dubInfo(film);
  const multi = film.episodes.length > 1;

  app.innerHTML = `
  <div class="wrap">
    ${headerHTML('watch')}
    <div class="watch">
      <div class="watch-main">
        <div class="player" id="player" tabindex="-1">
          <video id="video" playsinline preload="metadata" crossorigin="anonymous"></video>
          <div class="badges"><span id="audioBadge"></span></div>
          <button class="play-bubble pop" id="bigPlay" aria-label="Phát phim">${icon.bigPlay}</button>
          <div class="controls">
            <button class="cbtn main pop" id="playBtn" aria-label="Phát">${icon.play}</button>
            <span class="time" id="tCur">0:00</span>
            <input class="seek" id="seek" type="range" min="0" max="1000" value="0" step="1" aria-label="Tua phim">
            <span class="time dim" id="tDur">0:00</span>
            <button class="cc pop" id="ccBtn" aria-pressed="false" aria-label="Bật hoặc tắt phụ đề">CC</button>
            <button class="cbtn pop" id="fsBtn" aria-label="Toàn màn hình">${icon.full}</button>
          </div>
        </div>
        <div class="versions" role="group" aria-label="Chọn bản xem">
          <button class="ver pop" data-v="sub"><span class="ico">EN</span><span><span class="n">Bản gốc, phụ đề tiếng Việt</span><span class="d">Nghe tiếng Anh, đọc phụ đề tiếng Việt</span></span></button>
          <button class="ver pop" data-v="dub"><span class="ico">VI</span><span><span class="n">Lồng tiếng Việt</span><span class="d" id="dubDesc"></span></span></button>
        </div>
        <p class="note" id="verNote"></p>
      </div>

      <aside class="info">
        <div class="info-top">
          <span class="eyebrow">Phim ${idx + 1} trong ${S.films.length}</span>
          <span style="display:flex;gap:8px">
            <a class="round pop" href="${watchHref(prevF)}" aria-label="Phim trước: ${esc(prevF.title)}">${icon.prev}</a>
            <a class="round pop" href="${watchHref(nextF)}" aria-label="Phim sau: ${esc(nextF.title)}">${icon.next}</a>
          </span>
        </div>
        <div class="info-film">
          ${coverHTML(film)}
          <div style="min-width:0">
            <h1>${esc(film.title)}</h1>
            ${film.titleEn ? `<div class="en" style="margin-top:4px">${esc(film.titleEn)}</div>` : ''}
            <div class="where" style="margin-top:8px">${multi ? `Tập ${ep.n} trên ${film.episodes.length}${ep.title ? ': ' + esc(ep.title) : ''}` : 'Phim lẻ'}</div>
          </div>
        </div>
        ${film.description ? `<p>${esc(film.description)}</p>` : ''}
        <div class="tags"><span class="tag">Có phụ đề tiếng Việt</span><span class="tag ${di.warn ? 'warn' : ''}">${esc(di.text)}</span></div>
      </aside>
    </div>

    ${multi ? `
    <section class="panel" aria-labelledby="epTitle">
      <div class="section-head"><h2 id="epTitle">Các tập của phim này</h2><span class="note">Vòng sáng quanh bong bóng là phần bạn đã xem</span></div>
      <div class="eps">
        ${film.episodes.map((e) => {
          const r = rec(film, e.n), p = isDone(r) ? 100 : pct(r);
          const note = e.dub?.video ? 'Sub và lồng tiếng' : 'Chỉ có sub';
          return `<a class="ep pop" href="${watchHref(film, e.n)}" ${e.n === ep.n ? 'aria-current="true"' : ''} aria-label="Tập ${e.n}${e.title ? ': ' + esc(e.title) : ''}">
            <span class="ring" style="--p:${p}%"><b>${e.n}</b></span>
            <small class="${e.dub?.video ? '' : 'warn'}">${note}</small>
          </a>`;
        }).join('')}
      </div>
    </section>` : ''}

    <section aria-labelledby="moreTitle">
      <div class="section-head">
        <h2 id="moreTitle">Xem phim khác</h2>
        <button class="btn btn-ghost pop" data-act="shelf">Mở kệ phim để tìm</button>
      </div>
      <div class="strip"><div class="strip-row">
        ${[...S.films.slice(idx + 1), ...S.films.slice(0, idx + 1)].map((f) => {
          const last = filmLast(f);
          return `<a class="card pop" href="${watchHref(f)}" ${f === film ? 'aria-current="true"' : ''}>
            ${coverHTML(f, '', last ? pct(last) : 0)}
            <span class="t" style="font-size:15px">${esc(f.title)}</span>
            <span class="m">${f === film ? 'Đang xem' : esc(dubInfo(f).text)}</span>
          </a>`;
        }).join('')}
      </div></div>
    </section>
  </div>

  <dialog class="drawer" id="drawer" aria-labelledby="drawerTitle">
    <div class="section-head">
      <h2 id="drawerTitle">Kệ phim</h2>
      <button class="round pop" data-act="closeShelf" aria-label="Đóng kệ phim">${icon.close}</button>
    </div>
    <label class="eyebrow" for="dq">Tìm theo tên tiếng Việt hoặc tiếng Anh, gõ không dấu cũng được</label>
    <input id="dq" class="search" type="search" placeholder="Ví dụ: lau dai, bunny…" autocomplete="off">
    <div id="drawerBody"></div>
  </dialog>`;

  bindHeader();
  bindDrawer(film);
  setupPlayer(film, ep);
  window.scrollTo({ top: 0 });
}

function bindDrawer(film) {
  const dlg = $('#drawer'), dq = $('#dq');
  const draw = () => {
    const q = fold(dq.value.trim());
    const recent = recentFilms().slice(0, 3);
    const list = S.films
      .filter((f) => !q || fold(f.title).includes(q) || fold(f.titleEn).includes(q))
      .sort((a, b) => a.title.localeCompare(b.title, 'vi'));
    $('#drawerBody').innerHTML = `
      ${!q && recent.length ? `
        <div class="eyebrow" style="margin:6px 0 10px">Đang xem dở</div>
        <div class="recent">${recent.map(({ f, last }) => `
          <a class="card pop" href="${watchHref(f)}">${coverHTML(f, '', pct(last))}<span class="t" style="font-size:13px">${esc(f.title)}</span></a>`).join('')}
        </div>` : ''}
      <div class="eyebrow" style="margin:16px 0 6px">${q ? `Kết quả tìm (${list.length})` : 'Tất cả phim, xếp theo tên'}</div>
      <div class="list">
        ${list.map((f) => `
          <a class="row" href="${watchHref(f)}">
            ${coverHTML(f)}
            <span class="grow"><b>${esc(f.title)}</b><small>${esc(lengthText(f))}, ${esc(dubInfo(f).low)}</small></span>
            ${f === film ? '<span class="pill">Đang xem</span>' : ''}
          </a>`).join('') || '<p class="empty">Không tìm thấy phim nào với từ này.</p>'}
      </div>`;
  };
  $$('[data-act="shelf"]').forEach((b) => (b.onclick = () => { dq.value = ''; draw(); dlg.showModal(); dq.focus(); }));
  $('[data-act="closeShelf"]').onclick = () => dlg.close();
  dlg.onclick = (e) => { if (e.target === dlg) dlg.close(); };          // bấm ra ngoài để đóng
  dq.oninput = draw;
  window.addEventListener('hashchange', () => dlg.open && dlg.close(), { once: true });
}

function setupPlayer(film, ep) {
  const video = $('#video'), player = $('#player');
  const playBtn = $('#playBtn'), bigPlay = $('#bigPlay'), seek = $('#seek');
  const tCur = $('#tCur'), tDur = $('#tDur'), ccBtn = $('#ccBtn');
  const W = (S.watch = { film, ep, video, ver: null, saving: false });

  const hasDub = !!ep.dub?.video;
  $('#dubDesc').textContent = hasDub ? 'Nghe tiếng Việt, phụ đề tắt sẵn' : 'Tập này chưa có lồng tiếng';
  $('[data-v="dub"]').disabled = !hasDub;

  const save = (force) => {
    if (!isFinite(video.duration) || !video.duration) return;
    if (video.currentTime < 3 && !video.ended) return;   // mới mở rồi thoát thì không tính là đang xem
    const r = { film: film.id, ep: ep.n, pos: Math.floor(video.currentTime), dur: Math.floor(video.duration), ver: W.ver, at: Date.now() };
    S.progress.set(`${film.id}:${ep.n}`, r);
    if (force || !W.saving) { W.saving = true; saveProgress(r).finally(() => (W.saving = false)); }
  };
  W.save = save;
  const saveSoon = throttle(() => save(false), 5000);

  function load(ver, keepTime, autoplay) {
    W.ver = ver;
    const part = ep[ver];
    $$('track', video).forEach((t) => t.remove());
    video.src = mediaUrl(CONFIG.MEDIA_BASE_URL, part.video);
    const vtt = part.vtt;
    if (vtt) {
      const tr = document.createElement('track');
      tr.kind = 'subtitles';
      tr.srclang = 'vi';
      tr.label = 'Tiếng Việt';
      tr.src = mediaUrl(CONFIG.MEDIA_BASE_URL, vtt);
      tr.default = true;
      // Đẩy phụ đề lên trên thanh điều khiển
      tr.addEventListener('load', () => { for (const c of tr.track.cues || []) { c.snapToLines = true; c.line = -4; } });
      video.appendChild(tr);
    }
    const ccOn = !!vtt && (S.cc ?? ver === 'sub');
    ccBtn.disabled = !vtt;
    ccBtn.setAttribute('aria-pressed', String(ccOn));
    const applyCc = () => { for (const t of video.textTracks) t.mode = ccBtn.getAttribute('aria-pressed') === 'true' ? 'showing' : 'hidden'; };
    video.textTracks.onaddtrack = applyCc;
    applyCc();

    $('#audioBadge').textContent = 'Âm thanh: ' + (ver === 'sub' ? 'tiếng Anh (gốc)' : 'tiếng Việt (lồng tiếng)');
    $$('.ver').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === ver)));
    $('#verNote').textContent = S.ver === 'dub' && ver === 'sub'
      ? 'Tập này chưa có lồng tiếng nên đang phát bản gốc, phụ đề tiếng Việt. Sang tập có lồng tiếng, trang tự chuyển lại.'
      : 'Bản bạn chọn được giữ khi đổi tập hoặc đổi phim. Đổi bản xem không làm mất chỗ đang xem.';

    video.addEventListener('loadedmetadata', () => {
      if (keepTime != null && keepTime < video.duration) video.currentTime = keepTime;
      applyCc();
      if (autoplay) video.play().catch(() => {});
    }, { once: true });
  }

  // Mở tập: chọn bản theo sở thích, tiếp tục từ chỗ đã xem
  const r = rec(film, ep.n);
  const startAt = r && !isDone(r) ? r.pos : 0;
  load(S.ver === 'dub' && hasDub ? 'dub' : 'sub', startAt, false);

  // Đổi bản xem: giữ nguyên vị trí và trạng thái đang phát
  $$('.ver').forEach((b) => (b.onclick = () => {
    const v = b.dataset.v;
    if (v === W.ver || b.disabled) return;
    setVer(v);
    const t = video.currentTime, playing = !video.paused;
    load(v, t, playing);
    toast(v === 'dub' ? 'Đã chuyển sang bản lồng tiếng Việt' : 'Đã chuyển sang bản gốc, phụ đề tiếng Việt');
  }));

  const toggle = () => (video.paused ? video.play().catch(() => {}) : video.pause());
  playBtn.onclick = toggle;
  bigPlay.onclick = toggle;
  video.onclick = toggle;

  ccBtn.onclick = () => {
    const on = ccBtn.getAttribute('aria-pressed') !== 'true';
    S.cc = on;
    ccBtn.setAttribute('aria-pressed', String(on));
    for (const t of video.textTracks) t.mode = on ? 'showing' : 'hidden';
  };
  $('#fsBtn').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : player.requestFullscreen?.());

  const paint = () => {
    const d = video.duration || 0, c = video.currentTime || 0;
    tCur.textContent = fmtTime(c);
    tDur.textContent = fmtTime(d);
    if (!W.seeking) seek.value = d ? Math.round((c / d) * 1000) : 0;
    seek.style.setProperty('--p', (seek.value / 10) + '%');
  };
  video.onloadedmetadata = paint;
  video.ontimeupdate = () => { paint(); saveSoon(); };
  seek.oninput = () => {
    W.seeking = true;
    seek.style.setProperty('--p', (seek.value / 10) + '%');
    tCur.textContent = fmtTime((seek.value / 1000) * (video.duration || 0));
  };
  seek.onchange = () => { W.seeking = false; if (video.duration) video.currentTime = (seek.value / 1000) * video.duration; };

  video.onplay = () => { player.classList.add('is-playing'); playBtn.innerHTML = icon.pause; playBtn.setAttribute('aria-label', 'Tạm dừng'); };
  video.onpause = () => { player.classList.remove('is-playing'); playBtn.innerHTML = icon.play; playBtn.setAttribute('aria-label', 'Phát'); save(true); };
  video.onerror = () => toast('Không mở được video. Kiểm tra đường dẫn trong films.json hoặc MEDIA_BASE_URL.');
  video.onended = () => {
    save(true);
    const i = film.episodes.indexOf(ep), nx = film.episodes[i + 1];
    if (nx) {
      toast(`Sang tập ${nx.n}`);
      S.autoplayNext = true;
      location.hash = watchHref(film, nx.n);
    }
  };
  if (S.autoplayNext) { S.autoplayNext = false; video.addEventListener('loadedmetadata', () => video.play().catch(() => {}), { once: true }); }

  // Ẩn thanh điều khiển khi đang phát và không động chuột
  let idleT;
  const wake = () => { player.classList.remove('idle'); clearTimeout(idleT); idleT = setTimeout(() => player.classList.add('idle'), 2500); };
  player.onpointermove = wake;
  player.onpointerdown = wake;

  // Phím tắt khi đang ở trong khung phim: Space/K phát-dừng, ←/→ tua 5 giây, F toàn màn hình, C phụ đề
  player.onkeydown = (e) => {
    if (e.target === seek && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) return;
    const k = e.key.toLowerCase();
    if (k === ' ' || k === 'k') { e.preventDefault(); toggle(); }
    else if (k === 'arrowleft') { video.currentTime = Math.max(0, video.currentTime - 5); }
    else if (k === 'arrowright') { video.currentTime = Math.min(video.duration || 0, video.currentTime + 5); }
    else if (k === 'f') { $('#fsBtn').click(); }
    else if (k === 'c' && !ccBtn.disabled) { ccBtn.click(); }
    wake();
  };

  W.onHide = () => { if (document.visibilityState === 'hidden') save(true); };
  document.addEventListener('visibilitychange', W.onHide);
  W.onUnload = () => save(true);
  window.addEventListener('pagehide', W.onUnload);
}

function leaveWatch() {
  const W = S.watch;
  if (!W) return;
  try { W.save?.(true); } catch { /* bỏ qua */ }
  document.removeEventListener('visibilitychange', W.onHide);
  window.removeEventListener('pagehide', W.onUnload);
  W.video.pause();
  W.video.removeAttribute('src');
  W.video.load();
  S.watch = null;
}
