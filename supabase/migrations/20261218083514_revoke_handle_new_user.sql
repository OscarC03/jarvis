-- handle_new_user è solo un trigger: non deve essere chiamabile via RPC.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
