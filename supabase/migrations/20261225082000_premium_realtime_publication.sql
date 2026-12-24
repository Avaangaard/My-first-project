do $$
begin
  if exists (select 1 from pg_publication where pubname='supabase_realtime') then
    if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='class_homework') then
      alter publication supabase_realtime add table public.class_homework;
    end if;
    if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='class_message_reactions') then
      alter publication supabase_realtime add table public.class_message_reactions;
    end if;
  end if;
end $$;