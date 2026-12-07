-- Local-only transaction: run after installing the three views, then roll back.
begin;
-- All records below are generated for this test. Seed historical states, not writes under test.
select gen_random_uuid() a, gen_random_uuid() b, gen_random_uuid() c, gen_random_uuid() d,
       gen_random_uuid() own, gen_random_uuid() gone, gen_random_uuid() parent,
       gen_random_uuid() outbound, gen_random_uuid() inbound
\gset
set local session_replication_role = replica;
insert into auth.users(id) values (:'a'),(:'b'),(:'c'),(:'d');
insert into public.posts(id,user_id,title,content,status,deleted_at) values
(:'own',:'a','own','own body','active',null),(:'gone',:'a','hidden deleted','hidden body','deleted',now()),
(:'parent',:'b','visible parent','visible body','active',null),
(:'outbound',:'c','hidden outbound','hidden body','active',null),(:'inbound',:'d','hidden inbound','hidden body','active',null);
insert into public.comments(user_id,post_id,content) values
(:'a',:'parent','first'),(:'a',:'parent','second'),(:'b',:'parent','other comment'),
(:'a',:'gone','on deleted'),(:'a',:'outbound','outbound comment'),(:'a',:'inbound','inbound comment');
insert into public.community_user_blocks(blocker_user_id,blocked_user_id) values (:'a',:'c'),(:'d',:'a');
set local session_replication_role = origin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'a',true) is not null as actor_a;
do $$
begin
  if (select array_agg(title) from public.community_my_posts_v1) is distinct from array['own']
     or (select array_agg(content) from public.community_my_posts_v1) is distinct from array['own body']
     or (select array_agg(content order by content) from public.community_my_comments_v1) is distinct from array['first','second']
     or (select array_agg(title order by title) from public.community_my_comments_v1) is distinct from array['visible parent','visible parent']
     or (select array_agg(title) from public.community_my_commented_posts_v1) is distinct from array['visible parent']
  then raise exception 'actor A activity mismatch'; end if;
end $$;
select set_config('request.jwt.claim.sub', :'b',true) is not null as actor_b;
do $$
begin
  if (select array_agg(title) from public.community_my_posts_v1) is distinct from array['visible parent']
     or (select array_agg(content) from public.community_my_comments_v1) is distinct from array['other comment']
     or (select array_agg(title) from public.community_my_commented_posts_v1) is distinct from array['visible parent']
  then raise exception 'actor B activity mismatch'; end if;
end $$;
reset role;
insert into public.community_user_blocks(blocker_user_id,blocked_user_id) values (:'b',:'a');
set local role authenticated;
select set_config('request.jwt.claim.sub', :'a',true) is not null as actor_a_again;
do $$
begin
  if (select count(*) from public.community_my_posts_v1) <> 1
     or exists (select from public.community_my_comments_v1)
     or exists (select from public.community_my_commented_posts_v1)
  then raise exception 'new block did not remove parent and dependent activity'; end if;
end $$;
rollback;
