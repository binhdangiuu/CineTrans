-- Chạy toàn bộ file này một lần trong Supabase: SQL Editor -> New query -> dán vào -> Run.
-- Chạy lại nhiều lần cũng không sao.

/* ---------- 1. Tiến độ xem: mỗi người chỉ đọc và ghi được dòng của chính mình ---------- */

create table if not exists public.watch_progress (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  film_id    text        not null,
  episode    integer     not null,
  position   real        not null default 0,   -- đang xem đến giây thứ mấy
  duration   real,                             -- độ dài tập (giây)
  version    text        not null default 'sub' check (version in ('sub', 'dub')),
  updated_at timestamptz not null default now(),
  primary key (user_id, film_id, episode)
);

alter table public.watch_progress enable row level security;

drop policy if exists "Xem tiến độ của mình" on public.watch_progress;
create policy "Xem tiến độ của mình" on public.watch_progress
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "Thêm tiến độ của mình" on public.watch_progress;
create policy "Thêm tiến độ của mình" on public.watch_progress
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "Sửa tiến độ của mình" on public.watch_progress;
create policy "Sửa tiến độ của mình" on public.watch_progress
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);


/* ---------- 2. Lịch sử đăng nhập: chỉ server (khóa secret) đọc và ghi được ---------- */

create table if not exists public.login_events (
  id         bigint generated always as identity primary key,
  at         timestamptz not null default now(),
  user_id    uuid references auth.users (id) on delete set null,
  email      text,
  ok         boolean not null,          -- true: đăng nhập thành công, false: sai email/mật khẩu
  ip         text,
  country    text,
  city       text,
  user_agent text
);
create index if not exists login_events_at_idx on public.login_events (at desc);

alter table public.login_events enable row level security;   -- không có policy nào: trình duyệt không đọc được
revoke all on public.login_events from anon, authenticated;


/* ---------- 3. Hàm cho trang Quản trị: xem và đăng xuất các thiết bị đang đăng nhập ---------- */

create or replace function public.admin_sessions()
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(x order by x ->> 'last' desc), '[]'::jsonb)
  from (
    select jsonb_build_object(
      'id',         s.id,
      'user_id',    s.user_id,
      'email',      u.email,
      'created_at', s.created_at,
      'last',       coalesce(s.refreshed_at::timestamptz, s.updated_at, s.created_at),
      'user_agent', s.user_agent,
      'ip',         host(s.ip)
    ) as x
    from auth.sessions s
    join auth.users u on u.id = s.user_id
  ) t;
$$;

create or replace function public.admin_end_session(sid uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from auth.sessions where id = sid;
$$;

create or replace function public.admin_end_user_sessions(uid uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from auth.sessions where user_id = uid;
$$;

-- Chỉ server (khóa secret / service_role) được gọi các hàm trên
revoke execute on function public.admin_sessions()             from public, anon, authenticated;
revoke execute on function public.admin_end_session(uuid)       from public, anon, authenticated;
revoke execute on function public.admin_end_user_sessions(uuid) from public, anon, authenticated;
grant  execute on function public.admin_sessions()             to service_role;
grant  execute on function public.admin_end_session(uuid)       to service_role;
grant  execute on function public.admin_end_user_sessions(uuid) to service_role;
