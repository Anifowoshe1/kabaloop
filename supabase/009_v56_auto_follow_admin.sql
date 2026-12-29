-- New members automatically follow the admin. Run once in Supabase SQL Editor.
create or replace function public.kl_follow_admin() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.follows (follower_id, following_id)
  select new.id, p.id from public.profiles p
   where p.is_admin and p.id <> new.id
   order by p.created_at limit 1
  on conflict do nothing;
  return new;
end $$;
revoke all on function public.kl_follow_admin() from public, anon, authenticated;
drop trigger if exists kl_follow_admin_on_signup on public.profiles;
create trigger kl_follow_admin_on_signup after insert on public.profiles
  for each row execute function public.kl_follow_admin();
