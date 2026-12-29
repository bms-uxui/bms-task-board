-- Anyone may sign up and own boards. A new account sees nothing until it creates a board or opens an invite.
-- The name moves to the profile, so an account has one before it belongs to any board. kb_members keeps a copy per board.
alter table public.kb_profiles add column name text not null default '' check (char_length(name) <= 60);
grant select (name) on public.kb_profiles to authenticated;
insert into public.kb_profiles(user_id, name) select distinct on (user_id) user_id, display_name from public.kb_members order by user_id, created_at
  on conflict (user_id) do update set name = excluded.name;

create or replace function public.kb_save_profile(p_name text, p_position text, p_look jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); nm text := trim(coalesce(p_name, ''));
begin
  if me is null then raise exception 'not signed in'; end if;
  if nm = '' then raise exception 'name_required'; end if;
  insert into public.kb_profiles(user_id, name, position, look) values (me, nm, trim(coalesce(p_position, '')), p_look)
    on conflict (user_id) do update set name = excluded.name, position = excluded.position, look = excluded.look, updated_at = now();
  update public.kb_members set display_name = nm where user_id = me and display_name is distinct from nm;
end $$;

create or replace function public.kb_accept_invite(p_token text, p_name text) returns text
language plpgsql security definer set search_path = '' as $$
declare inv public.kb_invites; v_slug text; me uuid := auth.uid(); nm text := left(trim(coalesce(p_name, '')), 60);
begin
  if me is null then raise exception 'not signed in'; end if;
  if nm = '' then raise exception 'name_required'; end if;
  select * into inv from public.kb_invites
    where token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex')
      and used_at is null and expires_at > now() for update;
  if not found then raise exception 'invite_invalid'; end if;
  insert into public.kb_members(board_id, user_id, role, display_name) values (inv.board_id, me, inv.role, nm)
    on conflict (board_id, user_id) do update
      set role = case when excluded.role = 'owner' then 'owner' else public.kb_members.role end;
  update public.kb_invites set used_at = now(), used_by = me where id = inv.id;
  insert into public.kb_profiles(user_id, name) values (me, nm) on conflict (user_id) do update set name = excluded.name;
  update public.kb_members set display_name = nm where user_id = me and display_name is distinct from nm;
  select slug into v_slug from public.kb_boards where id = inv.board_id;
  return v_slug;
end $$;

-- Open to every signed-in account, with a cap so one account cannot fill the database.
create or replace function public.kb_create_board(p_name text, p_description text, p_groups jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); my_name text; new_id uuid; new_slug text;
begin
  if me is null then raise exception 'not signed in'; end if;
  select name into my_name from public.kb_profiles where user_id = me;
  if coalesce(my_name, '') = '' then raise exception 'name_required'; end if;
  if (select count(*) from public.kb_members where user_id = me and role = 'owner') >= 30 then raise exception 'too_many_boards'; end if;
  new_slug := substr(replace(gen_random_uuid()::text, '-', ''), 1, 16);
  insert into public.kb_boards(slug, name, description, groups, created_by)
    values (new_slug, trim(p_name), coalesce(p_description, ''), coalesce(p_groups, '[]'::jsonb), me) returning id into new_id;
  insert into public.kb_members(board_id, user_id, role, display_name) values (new_id, me, 'owner', my_name);
  return new_slug;
end $$;

create or replace function public.kb_view_profile(p_share uuid) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('name', p.name, 'position', p.position, 'look', p.look, 'doing', k.doing, 'todo', k.todo, 'checking', k.checking, 'done', k.done)
  from public.kb_profiles p
  cross join lateral (select count(*) filter (where c.status = 'doing') doing, count(*) filter (where c.status = 'todo') todo,
      count(*) filter (where c.status in ('review', 'qa')) checking, count(*) filter (where c.status = 'done') done
    from public.kb_cards c join public.kb_members m on m.board_id = c.board_id and m.user_id = p.user_id
    where c.parent_id is null and (c.assignee = p.user_id or (c.assignee is null and m.role = 'owner'))) k
  where p.share = p_share
$$;
