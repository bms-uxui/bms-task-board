-- Bring the board up to the live design: QA column, issue keys, sub-tasks, comments, history.
alter table public.kb_boards
  add column qa_name text check (qa_name is null or char_length(qa_name) between 1 and 40),
  add column key_prefix text not null default 'T' check (key_prefix ~ '^[A-Z]{1,5}$');
grant update (qa_name, key_prefix) on public.kb_boards to authenticated;

alter table public.kb_cards drop constraint kb_cards_status_check;
alter table public.kb_cards
  add constraint kb_cards_status_check check (status in ('todo','doing','review','qa','done')),
  add column num int,
  add column parent_id uuid references public.kb_cards(id) on delete set null;
create index kb_cards_parent_idx on public.kb_cards(parent_id);

-- Same FNV-1a key numbers as the original board, so ER-xxxx stays the same after import.
create function kb_private.fnv(s text) returns bigint
language plpgsql immutable set search_path = '' as $$
declare h bigint := 2166136261; ch text;
begin
  foreach ch in array string_to_array(s, null) loop
    h := ((h # ascii(ch)::bigint) * 16777619) & 4294967295;
  end loop;
  return h;
end $$;
create function kb_private.pick_num(b uuid, s text) returns int
language plpgsql stable security definer set search_path = '' as $$
declare n int := (kb_private.fnv(s) % 9000 + 1000)::int;
begin
  while exists (select 1 from public.kb_cards where board_id = b and num = n) loop
    n := case when n = 9999 then 1000 else n + 1 end;
  end loop;
  return n;
end $$;

create or replace function kb_private.touch_card() returns trigger
language plpgsql security definer set search_path = '' as $$
declare p uuid := new.parent_id; pb uuid; steps int := 0;
begin
  if tg_op = 'INSERT' and new.num is null then
    new.num := kb_private.pick_num(new.board_id, coalesce(new.legacy_key, new.id::text));
  end if;
  while p is not null loop
    if p = new.id or steps > 50 then raise exception 'parent_cycle'; end if;
    select board_id, parent_id into pb, p from public.kb_cards where id = p;
    if pb is distinct from new.board_id then raise exception 'parent_other_board'; end if;
    steps := steps + 1;
  end loop;
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end $$;

do $$ declare r record; begin
  for r in select id, board_id, legacy_key from public.kb_cards order by coalesce(legacy_key, id::text) collate "C" loop
    update public.kb_cards set num = kb_private.pick_num(r.board_id, coalesce(r.legacy_key, r.id::text)) where id = r.id;
  end loop;
end $$;
alter table public.kb_cards alter column num set not null;
alter table public.kb_cards add constraint kb_cards_num_key unique (board_id, num) deferrable initially immediate;

create table public.kb_comments (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references public.kb_boards(id) on delete cascade,
  card_id uuid not null references public.kb_cards(id) on delete cascade,
  author uuid references auth.users(id) on delete set null,
  author_name text not null default '',
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  legacy_key text,
  unique (board_id, legacy_key)
);
create index kb_comments_card_idx on public.kb_comments(card_id);

create table public.kb_activity (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references public.kb_boards(id) on delete cascade,
  card_id uuid not null,
  kind text not null check (kind in ('create','status','nest','edit','comment','delete')),
  field text,
  from_val text,
  to_val text,
  title text not null default '',
  comment_id uuid references public.kb_comments(id) on delete cascade,
  by_user uuid references auth.users(id) on delete set null,
  by_name text not null default '',
  at timestamptz not null default now(),
  legacy_key text,
  unique (board_id, legacy_key)
);
create index kb_activity_board_idx on public.kb_activity(board_id, at desc);
create index kb_activity_comment_idx on public.kb_activity(comment_id);

create function kb_private.member_name(b uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select display_name from public.kb_members where board_id = b and user_id = (select auth.uid())), '')
$$;

create function kb_private.comment_before() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then new.edited_at := now(); return new; end if;
  select board_id into new.board_id from public.kb_cards where id = new.card_id;
  if auth.uid() is not null then
    new.author := auth.uid();
    new.author_name := kb_private.member_name(new.board_id);
  end if;
  return new;
end $$;
create trigger kb_comments_before before insert or update on public.kb_comments
  for each row execute function kb_private.comment_before();

create function kb_private.comment_log() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null then
    insert into public.kb_activity(board_id, card_id, kind, to_val, title, comment_id, by_user, by_name)
      select new.board_id, new.card_id, 'comment', left(new.body, 200), left(split_part(c.title, E'\n', 1), 120), new.id, new.author, new.author_name
      from public.kb_cards c where c.id = new.card_id;
  end if;
  return null;
end $$;
create trigger kb_comments_log after insert on public.kb_comments
  for each row execute function kb_private.comment_log();

-- History is written by the database, so it cannot be skipped or forged from the browser.
create function kb_private.card_log() returns trigger
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); c public.kb_cards; nm text; t text; o jsonb; n jsonb; k text;
begin
  if me is null then return null; end if;
  if tg_op = 'DELETE' then c := old; else c := new; end if;
  if not exists (select 1 from public.kb_boards where id = c.board_id) then return null; end if;
  nm := kb_private.member_name(c.board_id);
  t := left(split_part(c.title, E'\n', 1), 120);
  if tg_op = 'INSERT' then
    insert into public.kb_activity(board_id, card_id, kind, to_val, title, by_user, by_name) values (c.board_id, c.id, 'create', c.status, t, me, nm);
  elsif tg_op = 'DELETE' then
    insert into public.kb_activity(board_id, card_id, kind, title, by_user, by_name) values (c.board_id, c.id, 'delete', t, me, nm);
  else
    o := to_jsonb(old); n := to_jsonb(new);
    foreach k in array array['status','parent_id','title','note','group_id','area','before_img','after_img'] loop
      if coalesce(o->>k, '') <> coalesce(n->>k, '') then
        insert into public.kb_activity(board_id, card_id, kind, field, from_val, to_val, title, by_user, by_name)
        values (c.board_id, c.id, case k when 'status' then 'status' when 'parent_id' then 'nest' else 'edit' end,
          case when k in ('status','parent_id') then null else k end,
          nullif(left(o->>k, 300), ''), nullif(left(n->>k, 300), ''), t, me, nm);
      end if;
    end loop;
  end if;
  return null;
end $$;
create trigger kb_cards_log after insert or update or delete on public.kb_cards
  for each row execute function kb_private.card_log();
revoke all on all functions in schema kb_private from public;

alter table public.kb_comments enable row level security;
alter table public.kb_activity enable row level security;
revoke all on public.kb_comments, public.kb_activity from anon, authenticated;
grant select, delete on public.kb_comments to authenticated;
grant insert (board_id, card_id, body), update (body) on public.kb_comments to authenticated;
grant select on public.kb_activity to authenticated;
create policy "kb members read comments" on public.kb_comments for select to authenticated using (kb_private.is_member(board_id));
create policy "kb members add comments" on public.kb_comments for insert to authenticated with check (kb_private.is_member(board_id) and author = (select auth.uid()));
create policy "kb authors edit comments" on public.kb_comments for update to authenticated using (author = (select auth.uid()) and kb_private.is_member(board_id)) with check (author = (select auth.uid()) and kb_private.is_member(board_id));
create policy "kb authors delete comments" on public.kb_comments for delete to authenticated using (author = (select auth.uid()) and kb_private.is_member(board_id));
create policy "kb members read activity" on public.kb_activity for select to authenticated using (kb_private.is_member(board_id));

create or replace function public.kb_view_board(p_slug text) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'board', json_build_object('id', b.id, 'slug', b.slug, 'name', b.name, 'description', b.description, 'groups', b.groups, 'qa_name', b.qa_name, 'key_prefix', b.key_prefix),
    'cards', coalesce((select json_agg(json_build_object(
        'id', c.id, 'board_id', c.board_id, 'num', c.num, 'parent_id', c.parent_id, 'title', c.title, 'group_id', c.group_id, 'area', c.area,
        'status', c.status, 'position', c.position, 'note', c.note, 'from_label', c.from_label,
        'before_img', c.before_img, 'after_img', c.after_img, 'updated_at', c.updated_at) order by c.position)
      from public.kb_cards c where c.board_id = b.id), '[]'::json))
  from public.kb_boards b where b.slug = p_slug
$$;

alter publication supabase_realtime add table public.kb_comments, public.kb_activity;
