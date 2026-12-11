import type {
  CommunityCategory,
  CommunityListFilter,
} from '../../types/community';

export type FeedQuery = {
  filter: CommunityListFilter;
  category: CommunityCategory;
  query?: string;
};
export type FeedPage<T> = {
  cursor: string | null;
  items: T[];
  next: string | null;
};

// Accept only the next page for the active query, including after a retry.
export function appendPage<T extends { id: string }>(
  pages: readonly FeedPage<T>[],
  cursor: string | null,
  response: { items: T[]; hasMore: boolean; nextCursor: string | null },
  // Owned by one list generation. Refresh supplies a new set.
  loadedIds?: Set<string>,
): FeedPage<T>[] {
  if (
    (pages.length
      ? pages[pages.length - 1].next !== cursor || !cursor
      : cursor !== null) ||
    pages.some(p => p.cursor === cursor)
  )
    return [...pages];
  const seen =
    loadedIds ?? new Set(pages.flatMap(p => p.items.map(row => row.id)));
  const items = response.items.filter(row => {
    if (seen.has(row.id)) return false;
    seen.add(row.id);
    return true;
  });
  const next =
    response.hasMore &&
    response.nextCursor &&
    response.nextCursor !== cursor &&
    !pages.some(p => p.cursor === response.nextCursor)
      ? response.nextCursor
      : null;
  return [...pages, { cursor, items, next }];
}
