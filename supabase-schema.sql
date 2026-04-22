-- ============================================================
-- GHOMALA DICTIONARY — Complete Schema
-- Safe to run multiple times (idempotent).
-- Run this ENTIRE file in Supabase SQL Editor.
-- ============================================================

create extension if not exists "uuid-ossp";

-- ============================================================
-- SHARED TRIGGER FUNCTION — updated_at
-- ============================================================
create or replace function update_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ============================================================
-- PROFILES  (must come before current_user_role function)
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

-- Drop then recreate so schema is idempotent
drop policy if exists "profiles_read_own"         on public.profiles;
drop policy if exists "profiles_admin_read_all"   on public.profiles;
drop policy if exists "profiles_update_own"       on public.profiles;
drop policy if exists "profiles_admin_update_all" on public.profiles;
drop policy if exists "profiles_select_own"       on public.profiles;
drop policy if exists "profiles_select_admin"     on public.profiles;
drop policy if exists "profiles_update_admin"     on public.profiles;
drop policy if exists "read_own"                  on public.profiles;
drop policy if exists "update_own"                on public.profiles;
drop policy if exists "admin_read_all"            on public.profiles;
drop policy if exists "own_profile_select"        on public.profiles;
drop policy if exists "own_profile_update"        on public.profiles;

-- Every authenticated user may read and update their OWN row
create policy "profiles_read_own"
  on public.profiles for select to authenticated
  using (auth.uid() = id);

create policy "profiles_update_own"
  on public.profiles for update to authenticated
  using (auth.uid() = id);

-- Trigger: auto-create profile on sign-up
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, role, full_name)
  values (
    new.id,
    new.email,
    'viewer',
    new.raw_user_meta_data->>'full_name'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

drop trigger if exists profiles_updated_at on public.profiles;
create trigger profiles_updated_at
  before update on public.profiles
  for each row execute procedure update_updated_at();

-- ============================================================
-- ROLE HELPER  (after profiles — references it in body)
-- VOLATILE so Postgres never caches the result within a query.
-- SECURITY DEFINER so RLS policies on other tables can call it
-- without triggering recursive RLS on profiles.
-- ============================================================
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

-- ============================================================
-- WORDS
-- ============================================================
create table if not exists public.words (
  id                    uuid primary key default uuid_generate_v4(),
  id_ghom               text unique,
  word_ghomala          text not null,
  others_form_ghomala   text[]  default '{}',
  synonyms              text[]  default '{}',
  antonyms              text[]  default '{}',
  plural_ghomala        text,
  words_french          text[]  default '{}',
  words_english         text[]  default '{}',
  examples_ghomala      text[]  default '{}',
  examples_french       text[]  default '{}',
  examples_english      text[]  default '{}',
  class_gram            text[]  default '{}',
  author                text,
  validated_bool        boolean default false,
  audio_ghomala         text,
  tone_pattern_ghomala  text,
  variants_ghomala      text,
  image_url             text,
  created_at            timestamptz default now(),
  updated_at            timestamptz default now(),
  created_by            uuid references public.profiles(id)
);

alter table public.words enable row level security;

drop policy if exists "words_select" on public.words;
drop policy if exists "words_insert" on public.words;
drop policy if exists "words_update" on public.words;
drop policy if exists "words_delete" on public.words;
drop policy if exists "Authenticated users can read words"   on public.words;
drop policy if exists "Authenticated users can insert words" on public.words;
drop policy if exists "Authenticated users can update words" on public.words;
drop policy if exists "Authenticated users can delete words" on public.words;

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

create index if not exists words_ghomala_idx   on public.words (word_ghomala);
create index if not exists words_validated_idx on public.words (validated_bool);
create index if not exists words_audio_idx     on public.words (audio_ghomala);
create index if not exists words_id_ghom_idx   on public.words (id_ghom);

drop trigger if exists words_updated_at on public.words;
create trigger words_updated_at
  before update on public.words
  for each row execute procedure update_updated_at();

-- ============================================================
-- CHAPTERS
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
  updated_at     timestamptz default now(),
  created_by     uuid references public.profiles(id)
);

alter table public.chapters enable row level security;

drop policy if exists "chapters_select" on public.chapters;
drop policy if exists "chapters_insert" on public.chapters;
drop policy if exists "chapters_update" on public.chapters;
drop policy if exists "chapters_delete" on public.chapters;

create policy "chapters_select"
  on public.chapters for select to authenticated using (true);

create policy "chapters_insert"
  on public.chapters for insert to authenticated
  with check (public.current_user_role() in ('admin','editor'));

create policy "chapters_update"
  on public.chapters for update to authenticated
  using (public.current_user_role() in ('admin','editor'));

create policy "chapters_delete"
  on public.chapters for delete to authenticated
  using (public.current_user_role() = 'admin');

create index if not exists chapters_number_idx on public.chapters (chapter_number);
create index if not exists chapters_level_idx  on public.chapters (level);

drop trigger if exists chapters_updated_at on public.chapters;
create trigger chapters_updated_at
  before update on public.chapters
  for each row execute procedure update_updated_at();

-- ============================================================
-- STORAGE — audio & images
-- ============================================================
insert into storage.buckets (id, name, public)
  values ('word-media', 'word-media', true)
  on conflict (id) do nothing;

drop policy if exists "media_insert" on storage.objects;
drop policy if exists "media_select" on storage.objects;
drop policy if exists "media_update" on storage.objects;
drop policy if exists "media_delete" on storage.objects;
drop policy if exists "Authenticated users can upload media" on storage.objects;
drop policy if exists "Media is publicly readable"           on storage.objects;
drop policy if exists "Editors can update media"             on storage.objects;

create policy "media_insert"
  on storage.objects for insert
  with check (bucket_id = 'word-media' and auth.role() = 'authenticated');

create policy "media_select"
  on storage.objects for select
  using (bucket_id = 'word-media');

create policy "media_update"
  on storage.objects for update
  using (bucket_id = 'word-media' and auth.role() = 'authenticated');

create policy "media_delete"
  on storage.objects for delete
  using (bucket_id = 'word-media' and auth.role() = 'authenticated');

-- ============================================================
-- VERIFY — run these lines individually after the schema runs
-- ============================================================
-- select tablename from pg_tables where schemaname = 'public';
-- select policyname, tablename, cmd from pg_policies
--   where schemaname = 'public' order by tablename, cmd;
--
-- NOTE: current_user_role() returns NULL in the SQL Editor because
-- you are connected as the postgres superuser, not as an app user.
-- auth.uid() is only set when called from a Supabase client request
-- (i.e. from the running Angular app).  This is correct behaviour.
