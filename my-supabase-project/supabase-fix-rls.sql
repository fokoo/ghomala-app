-- ============================================================
-- COMPLETE RLS FIX — paste this ENTIRE file into Supabase SQL Editor → RUN
-- ============================================================

-- ── 1. Security-definer role checker ────────────────────────────
-- Must be VOLATILE (not stable) to always read fresh data,
-- and granted to authenticated so PostgREST can call it in policies.
create or replace function public.current_user_role()
returns text
language sql
volatile
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid();
$$;

grant execute on function public.current_user_role() to authenticated;

-- ── 2. profiles policies ────────────────────────────────────────
drop policy if exists "Profiles are viewable by authenticated users" on public.profiles;
drop policy if exists "Users can read own profile"    on public.profiles;
drop policy if exists "Admins can read all profiles"  on public.profiles;
drop policy if exists "Users can update own profile"  on public.profiles;
drop policy if exists "Admins can update any profile" on public.profiles;
drop policy if exists "Service can insert profile"    on public.profiles;
drop policy if exists "read_own"                      on public.profiles;
drop policy if exists "admin_read_all"                on public.profiles;
drop policy if exists "update_own"                    on public.profiles;
drop policy if exists "admin_update_all"              on public.profiles;
drop policy if exists "authenticated_read_own"        on public.profiles;
drop policy if exists "authenticated_update_own"      on public.profiles;
drop policy if exists "profiles_select_own"           on public.profiles;
drop policy if exists "profiles_select_admin"         on public.profiles;
drop policy if exists "profiles_update_own"           on public.profiles;
drop policy if exists "profiles_update_admin"         on public.profiles;
drop policy if exists "profiles_read_own"             on public.profiles;

create policy "profiles_read_own"
  on public.profiles for select to authenticated
  using (auth.uid() = id);

create policy "profiles_update_own"
  on public.profiles for update to authenticated
  using (auth.uid() = id);

-- ── 3. words policies ───────────────────────────────────────────
drop policy if exists "Authenticated users can read words"    on public.words;
drop policy if exists "Editors and admins can insert words"   on public.words;
drop policy if exists "Editors and admins can update words"   on public.words;
drop policy if exists "Admins can delete words"               on public.words;
drop policy if exists "words_select"  on public.words;
drop policy if exists "words_insert"  on public.words;
drop policy if exists "words_update"  on public.words;
drop policy if exists "words_delete"  on public.words;

create policy "words_select"
  on public.words for select to authenticated using (true);

create policy "words_insert"
  on public.words for insert to authenticated
  with check (public.current_user_role() in ('admin','editor'));

create policy "words_update"
  on public.words for update to authenticated
  using (public.current_user_role() in ('admin','editor'));

create policy "words_delete"
  on public.words for delete to authenticated
  using (public.current_user_role() = 'admin');

-- ── 4. lessons policies ─────────────────────────────────────────
drop policy if exists "Authenticated users can read lessons"  on public.lessons;
drop policy if exists "Editors and admins can insert lessons" on public.lessons;
drop policy if exists "Editors and admins can update lessons" on public.lessons;
drop policy if exists "Admins can delete lessons"             on public.lessons;
drop policy if exists "lessons_select" on public.lessons;
drop policy if exists "lessons_insert" on public.lessons;
drop policy if exists "lessons_update" on public.lessons;
drop policy if exists "lessons_delete" on public.lessons;

create policy "lessons_select"
  on public.lessons for select to authenticated using (true);

create policy "lessons_insert"
  on public.lessons for insert to authenticated
  with check (public.current_user_role() in ('admin','editor'));

create policy "lessons_update"
  on public.lessons for update to authenticated
  using (public.current_user_role() in ('admin','editor'));

create policy "lessons_delete"
  on public.lessons for delete to authenticated
  using (public.current_user_role() = 'admin');

-- ── 5. trigger ──────────────────────────────────────────────────
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, role, full_name)
  values (new.id, new.email, 'viewer', new.raw_user_meta_data->>'full_name')
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- ── 6. verify ───────────────────────────────────────────────────
-- Run each line separately to confirm:
select tablename, policyname, cmd
  from pg_policies
  where tablename in ('profiles','words','lessons')
  order by tablename, cmd, policyname;

-- This MUST return 'admin' (or 'editor') for create/save to work:
select public.current_user_role();
