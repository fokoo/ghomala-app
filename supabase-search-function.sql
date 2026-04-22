-- ============================================================
-- Cross-language word search function
-- Run AFTER supabase-schema.sql
-- ============================================================
create or replace function search_words_all(search_term text)
returns setof public.words
language sql stable security definer
as $$
  select * from public.words
  where
    word_ghomala ilike '%' || search_term || '%'
    or exists (select 1 from unnest(words_french)  w where w ilike '%' || search_term || '%')
    or exists (select 1 from unnest(words_english) w where w ilike '%' || search_term || '%')
    or exists (select 1 from unnest(synonyms)      w where w ilike '%' || search_term || '%')
  order by
    case when lower(word_ghomala) = lower(search_term) then 0 else 1 end,
    word_ghomala
  limit 30;
$$;
