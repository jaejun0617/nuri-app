import React from 'react';
import Renderer, { act } from 'react-test-renderer';
import { FlatList } from 'react-native';
import CommunityContinuousList from '../src/screens/Community/CommunityContinuousList';

const mockFetch = jest.fn();
jest.mock('../src/services/supabase/community', () => ({
  fetchCommunityPosts: (args: unknown, options: unknown) =>
    mockFetch(args, options),
}));
jest.mock('../src/screens/Community/components/PostCard', () => () => null);
jest.mock('../src/app/ui/AppText', () => require('react-native').Text);
const page = (ids: string[], nextCursor: string | null = null) => ({
  items: ids.map(id => ({ id })),
  nextCursor,
  hasMore: nextCursor !== null,
});
const open = jest.fn();
const screen = (
  query?: string,
  onTopVisibilityChange?: (visible: boolean) => void,
) => (
  <CommunityContinuousList
    key={query ?? 'feed'}
    query={{ filter: 'all', category: 'all', query }}
    accent="#11748F"
    active
    open={open}
    onTopVisibilityChange={onTopVisibilityChange}
  />
);
let tree: Renderer.ReactTestRenderer;
const list = () => tree.root.findByType(FlatList).props;
beforeEach(() => mockFetch.mockReset());
afterEach(async () => {
  await act(async () => tree?.unmount());
});

it('keeps the first page during failure and retries only the failed cursor', async () => {
  mockFetch.mockResolvedValueOnce(page(['a', 'b'], 'next'));
  await act(async () => {
    tree = Renderer.create(screen());
  });
  expect(mockFetch.mock.calls[0][1]).toEqual({
    skipSnapshottedProfileReads: true,
  });
  expect(list().drawDistance).toBe(1000);
  expect(list().getItemType({ isNotice: true })).toBe('notice');
  expect(list().getItemType({ isNotice: false })).toBe('post');
  mockFetch.mockRejectedValueOnce(new Error('offline'));
  await act(async () => {
    list().onEndReached();
    list().onEndReached();
  });
  expect(mockFetch).toHaveBeenCalledTimes(2);
  expect(list().data).toEqual(page(['a', 'b']).items);
  await act(async () => list().onEndReached());
  expect(mockFetch).toHaveBeenCalledTimes(2);
  mockFetch.mockResolvedValueOnce(page(['b', 'c']));
  await act(async () =>
    list().ListFooterComponent.props.onLayout({
      nativeEvent: { layout: { height: 72 } },
    }),
  );
  expect(list().ListFooterComponent.props.style.minHeight).toBe(72);
  await act(async () =>
    list().ListFooterComponent.props.children.props.onPress(),
  );
  expect(mockFetch.mock.calls[2][0]).toMatchObject({ cursor: 'next' });
  expect(list().data).toEqual(page(['a', 'b', 'c']).items);
  expect(list().ListFooterComponent).toBeUndefined();
});

it('a late response from a closed query cannot replace the new search results', async () => {
  let finish!: (value: ReturnType<typeof page>) => void;
  mockFetch.mockReturnValueOnce(
    new Promise(resolve => {
      finish = resolve;
    }),
  );
  await act(async () => {
    tree = Renderer.create(screen('이전'));
  });
  mockFetch.mockResolvedValueOnce(page(['new']));
  await act(async () => tree.update(screen('산책')));
  await act(async () => finish(page(['old'])));
  expect(mockFetch.mock.calls[1][0]).toMatchObject({
    filter: 'all',
    category: 'all',
    query: '산책',
    cursor: null,
  });
  expect(list().data).toEqual(page(['new']).items);
});

it('only reports crossing the return-to-top threshold', async () => {
  const change = jest.fn();
  mockFetch.mockResolvedValueOnce(page(['a']));
  await act(async () => {
    tree = Renderer.create(screen(undefined, change));
  });
  const scroll = (y: number) =>
    list().onScroll({
      nativeEvent: { contentOffset: { y }, layoutMeasurement: { height: 560 } },
    });
  await act(async () => {
    scroll(0);
    scroll(699);
    scroll(700);
    scroll(900);
    scroll(0);
  });
  expect(change.mock.calls).toEqual([[true], [false]]);
});

it('keeps deep page order and resets deduplication on successful refresh', async () => {
  mockFetch.mockImplementation(({ cursor }: { cursor: string | null }) => {
    const batch = cursor ? Number(cursor) : 0;
    const ids = Array.from({ length: 30 }, (_, i) => String(batch * 30 + i));
    if (batch) ids.unshift(String(batch * 30 - 1));
    return Promise.resolve(page(ids, batch < 119 ? String(batch + 1) : null));
  });
  await act(async () => {
    tree = Renderer.create(screen());
  });
  for (let i = 1; i < 120; i++) {
    await act(async () => list().onEndReached());
  }
  expect(list().data.map((item: { id: string }) => item.id)).toEqual(
    Array.from({ length: 3600 }, (_, index) => String(index)),
  );
  await act(async () => list().onEndReached());
  expect(mockFetch).toHaveBeenCalledTimes(120);
  await act(async () => list().onRefresh());
  expect(list().data).toHaveLength(30);
  await act(async () => list().onEndReached());
  expect(list().data).toHaveLength(60);
});
