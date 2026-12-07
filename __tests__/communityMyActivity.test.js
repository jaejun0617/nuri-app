import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { FlatList, Text } from 'react-native';
import { ThemeProvider } from 'styled-components/native';
import { createTheme } from '../src/app/theme/theme';
import CommunityMyActivityScreen from '../src/screens/Community/CommunityMyActivityScreen';
import CommunityBackButton from '../src/screens/Community/CommunityBackButton';
import { readActivityPage } from '../src/services/community/myActivity';

let mockOwner = 'A';
jest.mock('../src/store/authStore', () => {
  const state = () => ({ isLoggedIn: true, session: { user: { id: mockOwner } } });
  return { useAuthStore: Object.assign(selector => selector(state()), { getState: state }) };
});
jest.mock('../src/services/supabase/client', () => ({ supabase: {} }));
jest.mock('../src/services/community/myActivity', () => ({
  ...jest.requireActual('../src/services/community/myActivity'), readActivityPage: jest.fn(),
}));
jest.mock('../src/store/uiStore', () => ({ openMoreDrawer: jest.fn() }));
jest.mock('../src/hooks/useEntryAwareBackAction', () => ({ useEntryAwareBackAction: p => p.onFallback }));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

const nav = { goBack: jest.fn(), push: jest.fn(), setOptions: jest.fn() };
const row = (id, comment = null) => ({ id, postId: 'parent', title: id, comment, at: '2026-12-04T00:00:00Z' });
let tree;
const screen = () => <ThemeProvider theme={createTheme('light')}>
  <CommunityMyActivityScreen navigation={nav} route={{ params: undefined }} />
</ThemeProvider>;
const texts = () => tree.root.findAllByType(Text).map(n => n.props.children);
const open = async () => { await act(async () => { tree = TestRenderer.create(screen()); }); };
afterEach(async () => {
  if (tree) await act(async () => tree.unmount());
  tree = null;
  readActivityPage.mockReset();
  mockOwner = 'A';
});

it('removes previous rows at account change and drops a pending next page', async () => {
  let release;
  readActivityPage.mockResolvedValueOnce({ rows: [row('A-first')], more: true })
    .mockImplementationOnce(() => new Promise(resolve => { release = resolve; }))
    .mockResolvedValueOnce({ rows: [row('B-first')], more: false });
  await open();
  expect(texts()).toContain('A-first');
  await act(async () => { tree.root.findByType(FlatList).props.onEndReached(); });
  expect(readActivityPage.mock.calls[1].slice(0, 3)).toEqual(['A', 'posts', row('A-first')]);
  mockOwner = 'B';
  await act(async () => tree.update(screen()));
  expect(readActivityPage.mock.calls[1][3].aborted).toBe(true);
  await act(async () => release({ rows: [row('A-late')], more: false }));
  expect(texts()).toContain('B-first');
  expect(texts()).not.toContain('A-first');
  expect(texts()).not.toContain('A-late');
});

it('uses the same back arrow as the feed and paints the header with the list surface', async () => {
  readActivityPage.mockResolvedValue({ rows: [], more: false });
  await open();
  const { headerLeft, headerStyle } = nav.setOptions.mock.calls.at(-1)[0];
  const button = headerLeft();
  expect(button.type).toBe(CommunityBackButton);
  expect(headerStyle.backgroundColor).toBe(createTheme('light').colors.surfaceElevated);
  button.props.onPress();
  expect(nav.goBack).toHaveBeenCalled();
});

it('separates error and empty; opens a personal comment at its own location', async () => {
  readActivityPage.mockRejectedValueOnce(Error('offline'))
    .mockResolvedValueOnce({ rows: [], more: false })
    .mockResolvedValueOnce({ rows: [row('reply', '내 댓글 본문')], more: false })
    .mockResolvedValueOnce({ rows: [row('parent')], more: false });
  await open();
  expect(texts()).not.toContain('작성한 글이 없어요.');
  const press = async label => {
    let button = tree.root.findAllByType(Text).find(n => n.props.children === label);
    while (button && typeof button.props.onPress !== 'function') button = button.parent;
    if (!button) throw new Error('Missing action: ' + label + ': ' + JSON.stringify(texts()));
    await act(async () => { await button.props.onPress(); });
  };
  await press('목록을 불러오지 못했어요. 다시 시도');
  expect(texts()).toContain('작성한 글이 없어요.');
  await press('내 댓글');
  await press('내 댓글 본문');
  expect(nav.push).toHaveBeenCalledWith('CommunityComments', { postId: 'parent', commentId: 'reply' });
  await press('댓글 단 글');
  await press('parent');
  expect(nav.push).toHaveBeenCalledWith('CommunityDetail', { postId: 'parent' });
});
