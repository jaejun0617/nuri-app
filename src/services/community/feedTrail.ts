import { create } from 'zustand';
import type { CommunityPost } from '../../types/community';
import type { FeedPage, FeedQuery } from './continuousFeed';

export type TrailPage = { cursor: string | null; ids: readonly string[] };
export type FeedOrigin = { key: string; cursor: string | null };
export type FeedTrail = {
  key: string;
  owner: string;
  query: FeedQuery;
  pages: readonly TrailPage[];
};

export const useFeedTrail = create<{ source: FeedTrail | null }>(() => ({
  source: null,
}));

let sequence = 0;
export function startFeedTrail(
  owner: string,
  query: FeedQuery,
  pages: readonly TrailPage[],
): FeedOrigin | undefined {
  const first = pages[0];
  if (!first) return undefined;
  const key = 'feed-' + ++sequence;
  useFeedTrail.setState({ source: { key, owner, query, pages } });
  return { key, cursor: first.cursor };
}

export function captureTrailPages(
  pages: readonly FeedPage<CommunityPost>[],
  anchor: string,
): TrailPage[] {
  const index = pages.findIndex(page =>
    page.items.some(item => item.id === anchor),
  );
  // Retain only ordering information, never cached titles or counts.
  return index < 0
    ? []
    : pages.slice(index).map(page => ({
        cursor: page.cursor,
        ids: page.items.map(item => item.id),
      }));
}

export type FollowingRow = Pick<
  CommunityPost,
  'id' | 'category' | 'isNotice' | 'reportedCommentCount'
> & {
  title: string;
  cursor: string | null;
};
type Candidate = Pick<
  CommunityPost,
  | 'id'
  | 'title'
  | 'status'
  | 'deletedAt'
  | 'category'
  | 'isNotice'
  | 'reportedCommentCount'
>;
const limit = 5;

export function appendFollowing(
  current: readonly FollowingRow[],
  items: readonly Candidate[],
  page: TrailPage,
  anchor: string,
  first: boolean,
): { rows: FollowingRow[]; done: boolean } {
  const visible = new Map(
    items.flatMap(item =>
      item.status === 'active' && item.deletedAt === null
        ? [[item.id, item] as const]
        : [],
    ),
  );
  const index = first ? page.ids.indexOf(anchor) : -1;
  if (first && (index < 0 || !visible.has(anchor)))
    return { rows: [], done: true };
  const seen = new Set([anchor, ...current.map(row => row.id)]);
  const rows = [...current];
  for (const id of page.ids.slice(index + 1)) {
    if (rows.length >= limit) break;
    const item = visible.get(id);
    if (!item || seen.has(id)) continue;
    seen.add(id);
    rows.push({
      id,
      title: item.title?.trim() || '제목 없는 글',
      cursor: page.cursor,
      category: item.category,
      isNotice: item.isNotice,
      reportedCommentCount: item.reportedCommentCount,
    });
  }
  return { rows, done: rows.length >= limit };
}
