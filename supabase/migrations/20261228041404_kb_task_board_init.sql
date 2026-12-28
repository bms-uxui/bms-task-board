-- BMS Task Board: everything here is prefixed kb_ and is separate from other apps in this project.
create schema if not exists kb_private;
revoke all on schema kb_private from public;
grant usage on schema kb_private to authenticated;

create table public.kb_boards (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null check (char_length(name) between 1 and 80),
  description text not null default '' check (char_length(description) <= 300),
  groups jsonb not null default '[]'::jsonb check (jsonb_typeof(groups) = 'array'),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.kb_members (
  board_id uuid not null references public.kb_boards(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'editor' check (role in ('owner','editor')),
  display_name text not null check (char_length(display_name) between 1 and 60),
  created_at timestamptz not null default now(),
  primary key (board_id, user_id)
);
create index kb_members_user_idx on public.kb_members(user_id);

create table public.kb_invites (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references public.kb_boards(id) on delete cascade,
  token_hash text not null unique,
  role text not null default 'editor' check (role in ('owner','editor')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  used_at timestamptz,
  used_by uuid references auth.users(id) on delete set null
);
create index kb_invites_board_idx on public.kb_invites(board_id);

create table public.kb_cards (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references public.kb_boards(id) on delete cascade,
  legacy_key text,
  title text not null check (char_length(title) between 1 and 1000),
  group_id text,
  area text not null default '' check (char_length(area) <= 80),
  status text not null default 'todo' check (status in ('todo','doing','review','done')),
  position double precision not null default 0,
  note text not null default '' check (char_length(note) <= 8000),
  from_label text not null default '' check (char_length(from_label) <= 80),
  before_img text,
  after_img text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null,
  unique (board_id, legacy_key)
);
create index kb_cards_board_idx on public.kb_cards(board_id, status, position);

create function kb_private.is_member(b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.kb_members where board_id = b and user_id = (select auth.uid()))
$$;
create function kb_private.is_owner(b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.kb_members where board_id = b and user_id = (select auth.uid()) and role = 'owner')
$$;
create function kb_private.can_edit_file(object_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.kb_members
    where board_id::text = split_part(object_name, '/', 1) and user_id = (select auth.uid()))
$$;
create function kb_private.touch_card() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end $$;
revoke all on all functions in schema kb_private from public;
grant execute on function kb_private.is_member(uuid), kb_private.is_owner(uuid), kb_private.can_edit_file(text), kb_private.touch_card() to authenticated;

create trigger kb_cards_touch before insert or update on public.kb_cards
  for each row execute function kb_private.touch_card();

alter table public.kb_boards enable row level security;
alter table public.kb_members enable row level security;
alter table public.kb_invites enable row level security;
alter table public.kb_cards enable row level security;

revoke all on public.kb_boards, public.kb_members, public.kb_invites, public.kb_cards from anon, authenticated;
grant select, delete on public.kb_boards to authenticated;
grant update (name, description, groups) on public.kb_boards to authenticated;
grant select, delete on public.kb_members to authenticated;
grant select, delete on public.kb_invites to authenticated;
grant select, insert, update, delete on public.kb_cards to authenticated;

create policy "kb members read board" on public.kb_boards for select to authenticated using (kb_private.is_member(id));
create policy "kb owners edit board" on public.kb_boards for update to authenticated using (kb_private.is_owner(id)) with check (kb_private.is_owner(id));
create policy "kb owners delete board" on public.kb_boards for delete to authenticated using (kb_private.is_owner(id));
create policy "kb members read members" on public.kb_members for select to authenticated using (kb_private.is_member(board_id));
create policy "kb owners remove others" on public.kb_members for delete to authenticated using (kb_private.is_owner(board_id) and user_id <> (select auth.uid()));
create policy "kb owners read invites" on public.kb_invites for select to authenticated using (kb_private.is_owner(board_id));
create policy "kb owners delete invites" on public.kb_invites for delete to authenticated using (kb_private.is_owner(board_id));
create policy "kb members read cards" on public.kb_cards for select to authenticated using (kb_private.is_member(board_id));
create policy "kb members add cards" on public.kb_cards for insert to authenticated with check (kb_private.is_member(board_id));
create policy "kb members edit cards" on public.kb_cards for update to authenticated using (kb_private.is_member(board_id)) with check (kb_private.is_member(board_id));
create policy "kb members delete cards" on public.kb_cards for delete to authenticated using (kb_private.is_member(board_id));

-- Anyone with the link can read one board; boards cannot be listed.
create function public.kb_view_board(p_slug text) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'board', json_build_object('id', b.id, 'slug', b.slug, 'name', b.name, 'description', b.description, 'groups', b.groups),
    'cards', coalesce((select json_agg(json_build_object(
        'id', c.id, 'board_id', c.board_id, 'title', c.title, 'group_id', c.group_id, 'area', c.area,
        'status', c.status, 'position', c.position, 'note', c.note, 'from_label', c.from_label,
        'before_img', c.before_img, 'after_img', c.after_img, 'updated_at', c.updated_at) order by c.position)
      from public.kb_cards c where c.board_id = b.id), '[]'::json))
  from public.kb_boards b where b.slug = p_slug
$$;

create function public.kb_invite_info(p_token text) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('board_name', b.name, 'role', i.role)
  from public.kb_invites i join public.kb_boards b on b.id = i.board_id
  where i.token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex')
    and i.used_at is null and i.expires_at > now()
$$;

create function public.kb_accept_invite(p_token text, p_name text) returns text
language plpgsql security definer set search_path = '' as $$
declare inv public.kb_invites; v_slug text; me uuid := auth.uid();
begin
  if me is null then raise exception 'not signed in'; end if;
  select * into inv from public.kb_invites
    where token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex')
      and used_at is null and expires_at > now() for update;
  if not found then raise exception 'invite_invalid'; end if;
  insert into public.kb_members(board_id, user_id, role, display_name)
    values (inv.board_id, me, inv.role, left(trim(p_name), 60))
    on conflict (board_id, user_id) do update
      set role = case when excluded.role = 'owner' then 'owner' else public.kb_members.role end;
  update public.kb_invites set used_at = now(), used_by = me where id = inv.id;
  select slug into v_slug from public.kb_boards where id = inv.board_id;
  return v_slug;
end $$;

create function public.kb_create_invite(p_board uuid, p_role text default 'editor') returns text
language plpgsql security definer set search_path = '' as $$
declare tok text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if not kb_private.is_owner(p_board) then raise exception 'not allowed'; end if;
  insert into public.kb_invites(board_id, token_hash, role, created_by)
    values (p_board, encode(sha256(convert_to(tok, 'UTF8')), 'hex'), p_role, auth.uid());
  return tok;
end $$;

-- Only someone who already owns a board may create another.
create function public.kb_create_board(p_name text, p_description text, p_groups jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); my_name text; new_id uuid; new_slug text;
begin
  select display_name into my_name from public.kb_members where user_id = me and role = 'owner' order by created_at limit 1;
  if my_name is null then raise exception 'not allowed'; end if;
  new_slug := substr(replace(gen_random_uuid()::text, '-', ''), 1, 16);
  insert into public.kb_boards(slug, name, description, groups, created_by)
    values (new_slug, trim(p_name), coalesce(p_description, ''), coalesce(p_groups, '[]'::jsonb), me) returning id into new_id;
  insert into public.kb_members(board_id, user_id, role, display_name) values (new_id, me, 'owner', my_name);
  return new_slug;
end $$;

revoke all on function public.kb_view_board(text), public.kb_invite_info(text), public.kb_accept_invite(text, text),
  public.kb_create_invite(uuid, text), public.kb_create_board(text, text, jsonb) from public, anon, authenticated;
grant execute on function public.kb_view_board(text), public.kb_invite_info(text) to anon, authenticated;
grant execute on function public.kb_accept_invite(text, text), public.kb_create_invite(uuid, text), public.kb_create_board(text, text, jsonb) to authenticated;

alter publication supabase_realtime add table public.kb_cards;

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
  values ('kb-proof', 'kb-proof', true, 5242880, array['image/jpeg','image/png','image/webp']);
create policy "kb members read files" on storage.objects for select to authenticated using (bucket_id = 'kb-proof' and kb_private.can_edit_file(name));
create policy "kb members add files" on storage.objects for insert to authenticated with check (bucket_id = 'kb-proof' and kb_private.can_edit_file(name));
create policy "kb members delete files" on storage.objects for delete to authenticated using (bucket_id = 'kb-proof' and kb_private.can_edit_file(name));
