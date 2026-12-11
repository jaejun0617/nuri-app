import React from 'react';
import Renderer, { act } from 'react-test-renderer';
import { FlatList, Keyboard, TextInput, View } from 'react-native';
import Feed from '../src/screens/Community/CommunityIllustratedFeed';
import ContinuousList from '../src/screens/Community/CommunityContinuousList';
import { COMMUNITY_LIST_COLORS } from '../src/screens/Community/communityCategoryPalette';
import { useCommunityStore } from '../src/store/communityStore';

const mockFetch = jest.fn();
const mockNavigate = jest.fn();

jest.mock('@react-navigation/native', () => ({
  useIsFocused: () => true,
  useNavigation: () => ({ navigate: mockNavigate }),
  useRoute: () => ({ params: undefined }),
  useFocusEffect: jest.fn(),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('../src/hooks/useCommunityAuth', () => ({
  useCommunityAuth: () => ({ requireLogin: jest.fn() }),
}));
jest.mock('../src/app/providers/SeasonPreferenceProvider', () => ({
  useEffectiveSeason: () => 'winter',
}));
jest.mock('../src/screens/Community/components/PostCard', () => () => null);
jest.mock('../src/app/ui/CtaButton', () => require('react-native').Pressable);
jest.mock('../src/app/ui/AppText', () => require('react-native').Text);
jest.mock('../src/services/supabase/community', () => ({
  fetchCommunityPosts: (query: unknown) => mockFetch(query),
}));

it('searches in place and keeps the selected feed mounted when results are cleared', async () => {
  mockFetch.mockResolvedValue({ items: [], nextCursor: null, hasMore: false });
  const dismiss = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => {});
  const listen = jest.spyOn(Keyboard, 'addListener');
  let tree!: Renderer.ReactTestRenderer;
  try {
    await act(async () => {
      tree = Renderer.create(<Feed />);
    });
    const root = tree.root;
    const press = (label: string) =>
      root
        .findAll(
          item =>
            item.props.accessibilityLabel === label &&
            typeof item.props.onPress === 'function',
        )[0]
        .props.onPress();
    const input = root.findByType(TextInput);
    const categoryStrip = () =>
      root
        .findAllByType(View)
        .find(view => view.props.testID === 'community-fixed-category-strip');
    const strip = categoryStrip();
    expect(strip).toBeDefined();
    expect(input.props.placeholder).toBe('어떤 글을 찾을까요?');
    expect(input.props.placeholderTextColor).toBe(
      COMMUNITY_LIST_COLORS.secondary,
    );
    await act(async () => press('일상'));
    const browse = root.findByType(ContinuousList);
    expect(browse.props.query).toEqual({ filter: 'all', category: 'daily' });
    expect(browse.props.bottomPadding).toBe(96);
    expect(root.findByType(FlatList).props.ListHeaderComponent).toBeUndefined();
    const actionVisible = (id: string) =>
      root.findAll(element => element.props.testID === id).length > 0;
    await act(async () => browse.props.onTopVisibilityChange(true));

    await act(async () => input.props.onFocus());
    await act(async () => input.props.onChangeText(' 산책 '));
    expect(root.findByType(ContinuousList)).toBe(browse);
    expect(actionVisible('community-fixed-create')).toBe(false);
    expect(actionVisible('community-scroll-to-top')).toBe(false);
    const hide = listen.mock.calls.find(
      ([event]) => event === 'keyboardDidHide',
    );
    expect(hide).toBeDefined();
    await act(async () => {
      hide?.[1]({
        duration: 0,
        easing: 'keyboard',
        endCoordinates: { screenX: 0, screenY: 0, width: 0, height: 0 },
      });
    });
    expect(input.props.value).toBe(' 산책 ');
    expect(actionVisible('community-fixed-create')).toBe(true);
    expect(actionVisible('community-scroll-to-top')).toBe(true);
    await act(async () => input.props.onFocus());
    await act(async () => input.props.onSubmitEditing());

    expect(mockNavigate).not.toHaveBeenCalled();
    expect(root.findByType(TextInput)).toBe(input);
    expect(categoryStrip()).toBe(strip);
    expect(root.findAllByType(ContinuousList)[0]).toBe(browse);
    expect(root.findAllByType(ContinuousList)[1].props.bottomPadding).toBe(16);
    expect(browse.props.active).toBe(false);
    expect(mockFetch).toHaveBeenLastCalledWith(
      expect.objectContaining({
        filter: 'all',
        category: 'all',
        query: '산책',
      }),
    );

    await act(async () => press('검색어 지우기'));
    expect(root.findByType(ContinuousList)).toBe(browse);
    expect(browse.props.active).toBe(true);
    expect(input.props.value).toBe('');
    expect(dismiss).toHaveBeenCalledTimes(2);
    expect(categoryStrip()).toBe(strip);
    await act(async () => {
      useCommunityStore.setState(state => ({
        feedRevision: state.feedRevision + 1,
      }));
    });
    const refreshedBrowse = root.findByType(ContinuousList);
    expect(refreshedBrowse).not.toBe(browse);
    expect(refreshedBrowse.props.query).toEqual({
      filter: 'all',
      category: 'daily',
    });
  } finally {
    await act(async () => tree?.unmount());
    listen.mockRestore();
    dismiss.mockRestore();
  }
});
