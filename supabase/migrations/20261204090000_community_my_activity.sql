begin;

-- The activity index never exports the aggregate counters stored on posts.
create view public.community_my_posts_v1 with (security_invoker=true, security_barrier=true) as
select p.id as post_id, p.title, p.content, p.created_at
from public.posts p
where p.user_id = (select auth.uid())
  and private.community_parent_post_visible_to_current_user(p.id);

create view public.community_my_comments_v1 with (security_invoker=true, security_barrier=true) as
select c.id as comment_id, c.post_id, c.content, c.created_at, p.title
from public.comments c join public.posts p on p.id = c.post_id
where c.user_id = (select auth.uid()) and c.status = 'active' and c.deleted_at is null
  and private.community_parent_post_visible_to_current_user(p.id);

-- Deduplicate after visibility and ownership checks, before client pagination.
create view public.community_my_commented_posts_v1 with (security_invoker=true, security_barrier=true) as
select distinct on (c.post_id) c.post_id, c.title, c.comment_id, c.created_at
from public.community_my_comments_v1 c
order by c.post_id, c.created_at desc, c.comment_id desc;

revoke all on public.community_my_posts_v1, public.community_my_comments_v1,
  public.community_my_commented_posts_v1 from public, anon, authenticated, service_role;
grant select on public.community_my_posts_v1, public.community_my_comments_v1,
  public.community_my_commented_posts_v1 to authenticated;
commit;
