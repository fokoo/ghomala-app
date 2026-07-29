-- ============================================================
-- GHOMALA DICTIONARY — Complete Schema (new flat word structure)
-- Drop and recreate: run entire file in Supabase SQL Editor.
-- ============================================================

create extension if not exists "uuid-ossp";

-- ── Shared trigger ────────────────────────────────────────────
create or replace function update_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end; $$;

-- ============================================================
-- PROFILES
-- ============================================================
create table if not exists public.profiles (
  id         uuid references auth.users on delete cascade primary key,
  email      text,
  role       text check (role in ('admin','editor','viewer')) default 'viewer',
  full_name  text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
alter table public.profiles enable row level security;

-- Drop all existing policies cleanly
do $$ declare r record; begin
  for r in select policyname from pg_policies
    where schemaname='public' and tablename='profiles'
  loop execute format('drop policy if exists %I on public.profiles', r.policyname); end loop;
end $$;

create policy "profiles_read_own"       on public.profiles for select to authenticated using (auth.uid() = id);
create policy "profiles_update_own"     on public.profiles for update to authenticated using (auth.uid() = id);
create policy "profiles_admin_read_all" on public.profiles for select to authenticated using (public.current_user_role() = 'admin');
create policy "profiles_admin_update"   on public.profiles for update to authenticated using (public.current_user_role() = 'admin');

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, role, full_name)
  values (new.id, new.email, 'viewer', new.raw_user_meta_data->>'full_name')
  on conflict (id) do nothing;
  return new;
end; $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute procedure public.handle_new_user();

drop trigger if exists profiles_updated_at on public.profiles;
create trigger profiles_updated_at before update on public.profiles
  for each row execute procedure update_updated_at();

-- ============================================================
-- ROLE HELPER  (after profiles)
-- ============================================================
create or replace function public.current_user_role()
returns text language sql volatile security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid();
$$;
grant execute on function public.current_user_role() to authenticated;

-- ============================================================
-- WORDS  (new flat structure)
-- One row = one word OR one expression
-- ghomala-hybrid uses id_ghom to fetch audio from Storage
-- ============================================================
drop table if exists public.words cascade;
create table public.words (
  id             uuid primary key default uuid_generate_v4(),
  id_ghom        text unique,            -- bijective(ghomala), used as audio filename
  ghomala        text not null,          -- ONE word or expression
  french         text[] default null,    -- optional translations/examples
  english        text[] default null,    -- optional translations/examples
  audio_ghomala  text default null,      -- Supabase Storage public URL (.m4a)
  class_gram     text[] default null,
  author         text default null,
  validated_bool boolean default false,
  created_at     timestamptz default now(),
  updated_at     timestamptz default now()
);

alter table public.words enable row level security;

do $$ declare r record; begin
  for r in select policyname from pg_policies
    where schemaname='public' and tablename='words'
  loop execute format('drop policy if exists %I on public.words', r.policyname); end loop;
end $$;

create policy "words_select" on public.words for select to authenticated using (true);
create policy "words_insert" on public.words for insert to authenticated with check (public.current_user_role() in ('admin','editor'));
create policy "words_update" on public.words for update to authenticated using (public.current_user_role() in ('admin','editor'));
create policy "words_delete" on public.words for delete to authenticated using (public.current_user_role() = 'admin');

create index if not exists words_ghomala_idx   on public.words (ghomala);
create index if not exists words_id_ghom_idx   on public.words (id_ghom);
create index if not exists words_audio_idx     on public.words (audio_ghomala) where audio_ghomala is not null;
create index if not exists words_validated_idx on public.words (validated_bool);

drop trigger if exists words_updated_at on public.words;
create trigger words_updated_at before update on public.words
  for each row execute procedure update_updated_at();

-- Full-text search RPC (searches ghomala, french, english)
create or replace function public.search_words_all(search_term text)
returns setof public.words language sql stable security definer set search_path = public as $$
  select * from public.words
  where
    ghomala ilike '%' || search_term || '%'
    or exists (select 1 from unnest(french)  f where f ilike '%' || search_term || '%')
    or exists (select 1 from unnest(english) e where e ilike '%' || search_term || '%')
  order by
    case when ghomala ilike search_term || '%' then 0 else 1 end,
    ghomala
  limit 50;
$$;
grant execute on function public.search_words_all(text) to authenticated;

-- ============================================================
-- CHAPTERS  (Supabase mirror of Firebase — same structure)
-- ============================================================
create table if not exists public.chapters (
  id             text primary key,
  chapter_number integer,
  label_gh       text,
  label_fr       text,
  label_en       text,
  level          text check (level in ('Beginner','Intermediate','Advanced')),
  author         text,
  description    text,
  lessons        jsonb default '[]',
  created_at     timestamptz default now(),
  updated_at     timestamptz default now()
);
alter table public.chapters enable row level security;

do $$ declare r record; begin
  for r in select policyname from pg_policies
    where schemaname='public' and tablename='chapters'
  loop execute format('drop policy if exists %I on public.chapters', r.policyname); end loop;
end $$;

create policy "chapters_select" on public.chapters for select to authenticated using (true);
create policy "chapters_insert" on public.chapters for insert to authenticated with check (public.current_user_role() in ('admin','editor'));
create policy "chapters_update" on public.chapters for update to authenticated using (public.current_user_role() in ('admin','editor'));
create policy "chapters_delete" on public.chapters for delete to authenticated using (public.current_user_role() = 'admin');

create index if not exists chapters_number_idx on public.chapters (chapter_number);
drop trigger if exists chapters_updated_at on public.chapters;
create trigger chapters_updated_at before update on public.chapters
  for each row execute procedure update_updated_at();

-- ============================================================
-- STORAGE
-- ============================================================
insert into storage.buckets (id, name, public) values ('word-media', 'word-media', true) on conflict (id) do nothing;

do $$ declare r record; begin
  for r in select policyname from pg_policies
    where schemaname='storage' and tablename='objects'
      and policyname in ('media_insert','media_select','media_update','media_delete')
  loop execute format('drop policy if exists %I on storage.objects', r.policyname); end loop;
end $$;

create policy "media_insert" on storage.objects for insert with check (bucket_id = 'word-media' and auth.role() = 'authenticated');
create policy "media_select" on storage.objects for select using (bucket_id = 'word-media');
create policy "media_update" on storage.objects for update using (bucket_id = 'word-media' and auth.role() = 'authenticated');
create policy "media_delete" on storage.objects for delete using (bucket_id = 'word-media' and auth.role() = 'authenticated');
