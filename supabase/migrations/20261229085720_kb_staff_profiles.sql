-- Staff profiles, a share link for each profile, and who is responsible for each card.
create table public.kb_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  position text not null default '' check (char_length(position) <= 80),
  look jsonb check (look is null or (jsonb_typeof(look) = 'object' and char_length(look::text) <= 1000)),
  share uuid unique,
  updated_at timestamptz not null default now()
);
create function kb_private.shares_board(u uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select u = (select auth.uid()) or exists (select 1 from public.kb_members a join public.kb_members b on b.board_id = a.board_id
    where a.user_id = (select auth.uid()) and b.user_id = u)
$$;
revoke all on function kb_private.shares_board(uuid) from public;
grant execute on function kb_private.shares_board(uuid) to authenticated;
alter table public.kb_profiles enable row level security;
revoke all on public.kb_profiles from anon, authenticated;
-- The share token stays private: teammates read the profile, only its owner gets the link (kb_share_profile).
grant select (user_id, position, look, updated_at) on public.kb_profiles to authenticated;
create policy "kb teammates read profiles" on public.kb_profiles for select to authenticated using (kb_private.shares_board(user_id));

-- The only way to write a profile, and only your own. The name lives in kb_members, one name on every board.
create function public.kb_save_profile(p_name text, p_position text, p_look jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not signed in'; end if;
  update public.kb_members set display_name = trim(p_name) where user_id = me and display_name is distinct from trim(p_name);
  insert into public.kb_profiles(user_id, position, look) values (me, trim(coalesce(p_position, '')), p_look)
    on conflict (user_id) do update set position = excluded.position, look = excluded.look, updated_at = now();
end $$;
revoke all on function public.kb_save_profile(text, text, jsonb) from public, anon, authenticated;
grant execute on function public.kb_save_profile(text, text, jsonb) to authenticated;

-- Looks and positions saved on the account before this table existed.
insert into public.kb_profiles(user_id, position, look)
select u.id, left(trim(coalesce(u.raw_user_meta_data->>'position', '')), 80),
  case when jsonb_typeof(u.raw_user_meta_data->'look') = 'object' and char_length((u.raw_user_meta_data->'look')::text) <= 1000 then u.raw_user_meta_data->'look' end
from auth.users u where exists (select 1 from public.kb_members m where m.user_id = u.id) and (u.raw_user_meta_data ? 'look' or u.raw_user_meta_data ? 'position');

-- Null means nobody was chosen: the card belongs to the board owner.
alter table public.kb_cards add column assignee uuid references auth.users(id) on delete set null;
create index kb_cards_assignee_idx on public.kb_cards(assignee) where assignee is not null;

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
  if new.assignee is not null then
    if tg_op = 'INSERT' or new.assignee is distinct from (case when tg_op = 'UPDATE' then old.assignee end) then
      if not exists (select 1 from public.kb_members where board_id = new.board_id and user_id = new.assignee) then raise exception 'assignee_not_member'; end if;
    end if;
  end if;
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end $$;
create or replace function kb_private.card_log() returns trigger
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
    -- History keeps names, not ids: the member may be gone later. Null means the board owner.
    o := jsonb_set(o, '{assignee}', to_jsonb(coalesce((select display_name from public.kb_members where board_id = c.board_id and user_id = old.assignee), '')));
    n := jsonb_set(n, '{assignee}', to_jsonb(coalesce((select display_name from public.kb_members where board_id = c.board_id and user_id = new.assignee), '')));
    foreach k in array array['status','parent_id','title','note','group_id','area','assignee','before_img','after_img'] loop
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

-- A removed member's cards go back to the board owner.
create function kb_private.member_left() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.kb_boards where id = old.board_id) then
    update public.kb_cards set assignee = null where board_id = old.board_id and assignee = old.user_id;
  end if;
  return null;
end $$;
revoke all on function kb_private.member_left() from public;
create trigger kb_members_left after delete on public.kb_members for each row execute function kb_private.member_left();

create or replace function public.kb_view_board(p_slug text) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'board', json_build_object('id', b.id, 'slug', b.slug, 'name', b.name, 'description', b.description, 'groups', b.groups, 'qa_name', b.qa_name, 'key_prefix', b.key_prefix),
    'cards', coalesce((select json_agg(json_build_object(
        'id', c.id, 'board_id', c.board_id, 'num', c.num, 'parent_id', c.parent_id, 'title', c.title, 'group_id', c.group_id, 'area', c.area,
        'status', c.status, 'position', c.position, 'assignee', case when kb_private.is_member(b.id) then c.assignee end, 'note', c.note, 'from_label', c.from_label,
        'before_img', c.before_img, 'after_img', c.after_img, 'updated_at', c.updated_at) order by c.position)
      from public.kb_cards c where c.board_id = b.id), '[]'::json))
  from public.kb_boards b where b.slug = p_slug
$$;

-- Share link of my own profile. true: open (keeps the same link), false: close, null: just read it. A closed link never works again.
create function public.kb_share_profile(p_on boolean default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); s uuid;
begin
  if me is null then raise exception 'not signed in'; end if;
  if p_on then
    insert into public.kb_profiles(user_id, share) values (me, gen_random_uuid())
      on conflict (user_id) do update set share = coalesce(public.kb_profiles.share, excluded.share);
  elsif p_on = false then
    update public.kb_profiles set share = null where user_id = me;
  end if;
  select share into s from public.kb_profiles where user_id = me;
  return s;
end $$;
revoke all on function public.kb_share_profile(boolean) from public, anon, authenticated;
grant execute on function public.kb_share_profile(boolean) to authenticated;

-- What anyone with the link sees: name, position, figure and counts. No task titles, no board links, no ids.
create function public.kb_view_profile(p_share uuid) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('name', n.display_name, 'position', p.position, 'look', p.look, 'doing', k.doing, 'todo', k.todo, 'checking', k.checking, 'done', k.done)
  from public.kb_profiles p
  cross join lateral (select display_name from public.kb_members where user_id = p.user_id order by created_at limit 1) n
  cross join lateral (select count(*) filter (where c.status = 'doing') doing, count(*) filter (where c.status = 'todo') todo,
      count(*) filter (where c.status in ('review', 'qa')) checking, count(*) filter (where c.status = 'done') done
    from public.kb_cards c join public.kb_members m on m.board_id = c.board_id and m.user_id = p.user_id
    where c.parent_id is null and (c.assignee = p.user_id or (c.assignee is null and m.role = 'owner'))) k
  where p.share = p_share
$$;
revoke all on function public.kb_view_profile(uuid) from public;
grant execute on function public.kb_view_profile(uuid) to anon, authenticated;
