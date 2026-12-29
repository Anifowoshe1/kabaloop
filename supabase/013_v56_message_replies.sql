-- Reply to a specific chat message. Run once in Supabase SQL Editor.
alter table public.messages add column if not exists reply_to uuid references public.messages(id) on delete set null;
notify pgrst, 'reload schema';
