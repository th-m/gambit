-- A guest has a Supabase UUID but no email. Leave the legacy profile
-- function and its original behavior for email accounts intact.
create or replace trigger on_auth_user_created
  after insert on auth.users
  for each row
  when (new.is_anonymous is not true and new.email is not null)
  execute function public.handle_new_user();
