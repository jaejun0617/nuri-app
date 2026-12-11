import React from 'react';
import Renderer, { act } from 'react-test-renderer';
import { StyleSheet, Text } from 'react-native';
import { ThemeProvider } from 'styled-components/native';
import { createTheme } from '../src/app/theme/theme';
import FollowingPosts from '../src/screens/Community/FollowingPosts';
import {
  appendFollowing,
  startFeedTrail,
  useFeedTrail,
  type TrailPage,
} from '../src/services/community/feedTrail';
import { useCommunityStore } from '../src/store/communityStore';
import type { CommunityPost } from '../src/types/community';

let mockScale = 1;
let mockOwner = 'viewer';
const mockFetch = jest.fn();
jest.mock('../src/services/supabase/community', () => ({
  fetchCommunityPosts: (input: unknown, options: unknown) =>
    mockFetch(input, options),
}));
jest.mock('../src/store/authStore', () => {
  const getState = () => ({ session: { user: { id: mockOwner } } });
  return {
    useAuthStore: Object.assign(
      (select: (state: ReturnType<typeof getState>) => unknown) =>
        select(getState()),
      { getState },
    ),
  };
});
jest.mock('../src/app/providers/ResponsiveTypographyProvider', () => ({
  ...jest.requireActual('../src/app/providers/ResponsiveTypographyProvider'),
  useResponsiveTypography: () => ({ widthBand: 0, readingScale: mockScale }),
}));

const post = (
  id: string,
  rest: Partial<CommunityPost> = {},
): Pick<
  CommunityPost,
  | 'id'
  | 'title'
  | 'category'
  | 'status'
  | 'isNotice'
  | 'deletedAt'
  | 'reportedCommentCount'
> => ({
  id,
  title: id,
  category: 'daily',
  status: 'active',
  isNotice: false,
  deletedAt: null,
  ...rest,
});
const longTitle =
  '작은 화면에서도 다음 글 제목이 여러 줄에 걸쳐 끝까지 읽혀야 합니다';
const pages: TrailPage[] = [
  {
    cursor: null,
    ids: ['parent', 'blocked', 'deleted', 'hidden', 'three', 'four'],
  },
  { cursor: 'two', ids: ['five', 'six', 'seven', 'eight'] },
];
const first = [
  post('four'),
  post('deleted', { deletedAt: '2026-12-12' }),
  post('new'),
  post('three', { title: longTitle, reportedCommentCount: 0 }),
  post('hidden', { status: 'hidden' }),
  post('parent'),
];
const second = ['eight', 'five', 'six', 'seven'].map(id => post(id));
let tree: Renderer.ReactTestRenderer | undefined;
beforeEach(() => {
  mockOwner = 'viewer';
  mockScale = 1;
  mockFetch.mockReset();
});
afterEach(async () => {
  await act(async () => tree?.unmount());
  tree = undefined;
  useFeedTrail.setState({ source: null });
});
function setup(postId = 'parent') {
  const open = jest.fn();
  const origin = startFeedTrail(
    'viewer',
    { filter: 'all', category: 'daily', query: '산책' },
    pages,
  )!;
  const view = (focused: boolean) => (
    <ThemeProvider theme={createTheme('light')}>
      {focused && (
        <FollowingPosts
          origin={origin}
          postId={postId}
          open={open}
          disabled={false}
        />
      )}
    </ThemeProvider>
  );
  return { view, open };
}
function titles() {
  return tree!.root.findAllByType(Text).map(node => node.props.children);
}
function pressableText(label: string) {
  let node = tree!.root
    .findAllByType(Text)
    .find(text => text.props.children === label)?.parent;
  while (node && typeof node.props.onPress !== 'function') node = node.parent;
  if (!node || node.props.accessibilityRole !== 'button')
    throw new Error('No action for ' + label);
  return node;
}

it.each([1, 1.5])(
  'wraps B rows at %s, preserves query and order, and excludes unavailable posts',
  async scale => {
    mockScale = scale;
    const { view, open } = setup();
    mockFetch
      .mockResolvedValueOnce({ items: first })
      .mockResolvedValueOnce({ items: second });
    await act(async () => {
      tree = Renderer.create(view(true));
    });
    const texts = titles();
    expect(texts).toEqual(
      expect.arrayContaining([
        '다음 글',
        longTitle,
        'four',
        'five',
        'six',
        'seven',
      ]),
    );
    expect(
      texts.filter(text =>
        [longTitle, 'four', 'five', 'six', 'seven'].includes(text),
      ),
    ).toEqual([longTitle, 'four', 'five', 'six', 'seven']);
    for (const unavailable of [
      'blocked',
      'deleted',
      'hidden',
      'parent',
      'new',
      'eight',
    ])
      expect(texts).not.toContain(unavailable);
    const title = tree!.root
      .findAllByType(Text)
      .find(node => node.props.children === longTitle)!;
    expect(title.props.numberOfLines).toBeUndefined();
    expect(StyleSheet.flatten(title.props.style)).toMatchObject({
      flex: 1,
      minWidth: 0,
    });
    expect(
      tree!.root.findAllByProps({ accessibilityLabel: '댓글 0개' }).length,
    ).toBeGreaterThan(0);
    expect(mockFetch.mock.calls.map(([input]) => input)).toEqual([
      {
        filter: 'all',
        category: 'daily',
        query: '산책',
        cursor: null,
        limit: 30,
      },
      {
        filter: 'all',
        category: 'daily',
        query: '산책',
        cursor: 'two',
        limit: 30,
      },
    ]);
    const row = pressableText('five');
    act(() => row.props.onPress());
    expect(open).toHaveBeenCalledWith('five', 'two');
    expect(open).toHaveBeenCalledTimes(1);
  },
);

it('reauthorizes on return, hides old titles on error, and ignores expired responses', async () => {
  const { view } = setup();
  mockFetch
    .mockResolvedValueOnce({ items: first })
    .mockResolvedValueOnce({ items: second });
  await act(async () => {
    tree = Renderer.create(view(true));
  });
  await act(async () => tree!.update(view(false)));
  mockFetch.mockRejectedValueOnce(new Error('offline'));
  await act(async () => tree!.update(view(true)));
  expect(titles()).not.toContain(longTitle);
  let resolveOld!: (result: { items: typeof first }) => void;
  mockFetch.mockReturnValueOnce(
    new Promise(resolve => {
      resolveOld = resolve;
    }),
  );
  const retry = pressableText('다시 시도');
  await act(async () => retry.props.onPress());
  mockFetch
    .mockResolvedValueOnce({ items: [post('parent'), post('four')] })
    .mockResolvedValueOnce({ items: [] });
  await act(async () =>
    useCommunityStore.setState(state => ({
      feedRevision: state.feedRevision + 1,
    })),
  );
  await act(async () => resolveOld({ items: first }));
  expect(titles()).toContain('four');
  expect(titles()).not.toContain(longTitle);
  mockOwner = 'second-viewer';
  await act(async () => tree!.update(view(true)));
  expect(titles()).not.toContain('four');
});

it('does not show later posts when the anchor is not authorized or has reached the end', () => {
  expect(
    appendFollowing([], [post('three')], pages[0], 'parent', true),
  ).toEqual({ rows: [], done: true });
  expect(
    appendFollowing([], [post('eight')], pages[1], 'eight', true).rows,
  ).toEqual([]);
});
