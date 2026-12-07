import { useAuthStore } from '../../store/authStore';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '../supabase/config';
import { myActivityEnabled } from './myActivityBuild';

export const activityTabs = {
  posts: '내 글',
  comments: '내 댓글',
  commented: '댓글 단 글',
} as const;
export type ActivityTab = keyof typeof activityTabs;
export type ActivityRow = { id: string; postId: string; title: string; comment: string | null; at: string };
const sources = {
  posts: ['community_my_posts_v1', 'post_id', 'post_id,title,created_at'],
  comments: ['community_my_comments_v1', 'comment_id', 'post_id,comment_id,title,content,created_at'],
  commented: ['community_my_commented_posts_v1', 'post_id', 'post_id,title,created_at'],
} as const;
const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const instant = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/;
export const pageSize = 20;

export function decodeActivityRow(value: unknown, tab: ActivityTab): ActivityRow {
  if (!value || typeof value !== 'object') throw Error('INVALID_ACTIVITY');
  const row = value as Record<string, unknown>;
  const id = row[sources[tab][1]];
  if (typeof id !== 'string' || !uuid.test(id) || typeof row.post_id !== 'string' ||
    !uuid.test(row.post_id) || typeof row.title !== 'string' ||
    typeof row.created_at !== 'string' || !instant.test(row.created_at) ||
    (tab === 'comments' && typeof row.content !== 'string')) throw Error('INVALID_ACTIVITY');
  return { id, postId: row.post_id, title: row.title, at: row.created_at,
    comment: tab === 'comments' && typeof row.content === 'string' ? row.content : null };
}

export async function readActivityPage(owner: string, tab: ActivityTab, after: ActivityRow | null, signal: AbortSignal) {
  if (!myActivityEnabled) throw Error('ACTIVITY_UNAVAILABLE');
  const session = useAuthStore.getState().session;
  if (!session?.access_token || session.user.id !== owner || signal.aborted) throw Error('ACTIVITY_SESSION_CHANGED');
  const [view, key, columns] = sources[tab];
  const query = [`select=${encodeURIComponent(columns)}`, `order=created_at.desc,${key}.desc`, `limit=${pageSize + 1}`];
  if (after) {
    if (!uuid.test(after.id) || !instant.test(after.at)) throw Error('INVALID_CURSOR');
    query.push('or=' + encodeURIComponent(`(created_at.lt.${after.at},and(created_at.eq.${after.at},${key}.lt.${after.id}))`));
  }
  // Bind this read to the same identity that owns the visible list.
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${view}?${query.join('&')}`, {
    method: 'GET', signal, headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${session.access_token}` },
  });
  if (!response.ok) throw Error('ACTIVITY_READ_FAILED');
  const data: unknown = await response.json();
  if (useAuthStore.getState().session?.user.id !== owner || signal.aborted) throw Error('ACTIVITY_SESSION_CHANGED');
  if (!Array.isArray(data)) throw Error('INVALID_ACTIVITY');
  const rows = data.slice(0, pageSize).map(row => decodeActivityRow(row, tab));
  return { rows, more: data.length > pageSize };
}
