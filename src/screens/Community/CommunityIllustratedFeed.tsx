import React, {
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  Image,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import type { FlashListRef } from '@shopify/flash-list';
import {
  useIsFocused,
  useNavigation,
  useRoute,
} from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AppText from '../../app/ui/AppText';
import CtaButton from '../../app/ui/CtaButton';
import { resolveFloatingCreateAppearance } from '../../app/ui/floatingCreateAppearance';
import { ResponsiveNativeTextInput } from '../../app/ui/ResponsiveNativeText';
import { useEffectiveSeason } from '../../app/providers/SeasonPreferenceProvider';
import { getInteractionAccent } from '../../theme/seasonal/interactionAccent';
import { PRODUCT_CANVAS_COLOR } from '../../app/theme/tokens/colors';
import { AppHeaderLayout } from '../../components/navigation/AppHeaderLayout';
import { ToolbarHeightContext } from '../../components/navigation/ToolbarHeightContext';
import Feather from '../../components/icons/NuriFeatherIcon';
import NuriSemanticIcon from '../../components/icons/NuriSemanticIcon';
import { useEntryAwareBackAction } from '../../hooks/useEntryAwareBackAction';
import { useCommunityAuth } from '../../hooks/useCommunityAuth';
import type { RootStackParamList } from '../../navigation/RootNavigator';
import type { RootScreenRoute } from '../../navigation/types';
import { openMoreDrawer } from '../../store/uiStore';
import { useAuthStore } from '../../store/authStore';
import { useCommunityStore } from '../../store/communityStore';
import { myActivityEnabled } from '../../services/community/myActivityBuild';
import { COMMUNITY_SEARCH_MAX_LENGTH } from '../../services/community/search';
import type { CommunityPost } from '../../types/community';
import type { FeedQuery } from '../../services/community/continuousFeed';
import CommunityContinuousList from './CommunityContinuousList';
import CommunityBackButton from './CommunityBackButton';
import { styles } from './CommunityListScreen.styles';
import { COMMUNITY_LIST_COLORS } from './communityCategoryPalette';
import {
  startFeedTrail,
  type TrailPage,
} from '../../services/community/feedTrail';

const tabs = [
  ['all', '전체', require('../../assets/community/feed-tabs/all.png')],
  ['popular', '인기', require('../../assets/community/feed-tabs/popular.png')],
  ['daily', '일상', require('../../assets/community/feed-tabs/daily.png')],
  [
    'question',
    '질문',
    require('../../assets/community/feed-tabs/question.png'),
  ],
  ['info', '정보', require('../../assets/community/feed-tabs/info.png')],
  ['free', '자유', require('../../assets/community/feed-tabs/free.png')],
  ['notice', '공지', require('../../assets/community/feed-tabs/notice.png')],
] as const;
type Tab = (typeof tabs)[number][0];
type Nav = NativeStackNavigationProp<RootStackParamList, 'CommunityList'>;

export default function CommunityIllustratedFeed() {
  const owner = useAuthStore(s => s.session?.user.id ?? null);
  return <Feed key={owner ?? 'guest'} owner={owner} />;
}
function Feed({ owner }: { owner: string | null }) {
  const nav = useNavigation<Nav>();
  const route = useRoute<RootScreenRoute<'CommunityList'>>();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const createAppearance = resolveFloatingCreateAppearance(width, 'community');
  const toolbar = useContext(ToolbarHeightContext);
  const accent = getInteractionAccent(useEffectiveSeason());
  // A visibility mutation invalidates both result sets, without resetting the selected tab.
  const revision = useCommunityStore(s => s.feedRevision);
  const nickname = useAuthStore(s =>
    s.profileSyncStatus === 'ready' ? s.profile.nickname : null,
  );
  const focused = useIsFocused();
  const { requireLogin } = useCommunityAuth();
  const [tab, setTab] = useState<Tab>('all');
  const listRef = useRef<FlashListRef<CommunityPost>>(null);
  const searchInputRef =
    useRef<React.ComponentRef<typeof ResponsiveNativeTextInput>>(null);
  const [showTop, setShowTop] = useState(false);
  useEffect(() => {
    setShowTop(false);
  }, [revision]);
  const [editingSearch, setEditingSearch] = useState(false);
  const [draft, setDraft] = useState('');
  const [query, setQuery] = useState('');
  const searchOpen = editingSearch || !!draft || !!query;
  const showBrowseActions = !editingSearch && !query;
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => {
      if (focused && searchInputRef.current?.isFocused())
        setEditingSearch(true);
    });
    const hide = Keyboard.addListener('keyboardDidHide', () => {
      // Android can dismiss the keyboard without blurring the input.
      setEditingSearch(false);
    });
    return () => {
      show.remove();
      hide.remove();
    };
  }, [focused]);
  function closeSearch() {
    Keyboard.dismiss();
    setEditingSearch(false);
    setDraft('');
    setQuery('');
  }
  function submitSearch() {
    const term = draft.trim();
    if (!term) {
      searchInputRef.current?.focus();
      return;
    }
    setQuery(term);
    Keyboard.dismiss();
  }
  const back = useEntryAwareBackAction({
    entrySource: route.params?.entrySource,
    onHome: () =>
      searchOpen
        ? closeSearch()
        : nav.reset({
            index: 0,
            routes: [{ name: 'AppTabs', params: { screen: 'HomeTab' } }],
          }),
    onMore: () => {
      if (searchOpen) closeSearch();
      else {
        nav.goBack();
        requestAnimationFrame(openMoreDrawer);
      }
    },
    onFallback: () => (searchOpen ? closeSearch() : nav.goBack()),
  });
  const open = useCallback(
    (postId: string, sourceQuery: FeedQuery, pages: readonly TrailPage[]) => {
      if (
        !focused ||
        (useAuthStore.getState().session?.user.id ?? null) !== owner
      )
        return;
      const feedOrigin = owner
        ? startFeedTrail(owner, sourceQuery, pages)
        : undefined;
      nav.navigate('CommunityDetail', { postId, feedOrigin });
    },
    [focused, nav, owner],
  );
  const context: FeedQuery = {
    filter: tab === 'notice' || tab === 'popular' ? tab : 'all',
    category:
      tab === 'question' || tab === 'free' || tab === 'info' || tab === 'daily'
        ? tab
        : 'all',
  };
  const canCreate = context.filter === 'all';
  const scrollToTop = () => {
    // Do not animate across thousands of rows on a return-to-top action.
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  };
  const strip = (
    <View testID="community-fixed-category-strip">
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={local.strip}
      >
        {tabs.map(([key, label, art]) => {
          const selected = !query && tab === key;
          return (
            <Pressable
              key={key}
              accessibilityRole="tab"
              accessibilityLabel={label}
              accessibilityState={{ selected }}
              onPress={() => {
                if (searchOpen) closeSearch();
                if (key !== tab) {
                  setShowTop(false);
                  setTab(key);
                }
              }}
              style={local.tab}
            >
              <Image
                source={art}
                resizeMode="contain"
                accessible={false}
                style={local.art}
              />
              <AppText
                preset="caption"
                style={{ fontWeight: selected ? '700' : '400' }}
              >
                {label}
              </AppText>
              <View
                style={[
                  local.line,
                  { backgroundColor: selected ? accent : 'transparent' },
                ]}
              />
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
  return (
    <View
      style={[
        styles.screen,
        { paddingTop: insets.top, paddingBottom: toolbar ?? insets.bottom },
      ]}
    >
      <View style={styles.listWrap}>
        <AppHeaderLayout
          subtitle="함께 돌보는 일상의 이야기를 나눠요"
          style={styles.headerSurface}
        >
          <CommunityBackButton onPress={back} />
          <AppText preset="unifiedTitle" style={styles.headerTitle}>
            커뮤니티
          </AppText>
          {myActivityEnabled ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="내 활동"
              style={local.avatarTarget}
              onPress={() =>
                requireLogin(() => nav.navigate('CommunityMyActivity'))
              }
            >
              <View style={local.avatar}>
                <AppText preset="caption">
                  {Array.from(nickname?.trim() ?? '')[0] || '나'}
                </AppText>
              </View>
            </Pressable>
          ) : (
            <View style={local.avatarTarget} />
          )}
        </AppHeaderLayout>
        <View style={styles.searchRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              draft.trim() ? '검색 실행' : '커뮤니티 글 검색 열기'
            }
            style={styles.searchIconButton}
            onPress={submitSearch}
          >
            <Feather
              name="search"
              color={COMMUNITY_LIST_COLORS.secondary}
              size={18}
            />
          </Pressable>
          <ResponsiveNativeTextInput
            ref={searchInputRef}
            testID="community-inline-search"
            returnKeyType="search"
            maxLength={COMMUNITY_SEARCH_MAX_LENGTH}
            placeholder="어떤 글을 찾을까요?"
            placeholderTextColor={COMMUNITY_LIST_COLORS.secondary}
            accessibilityLabel="커뮤니티 글 검색"
            value={draft}
            onFocus={() => setEditingSearch(true)}
            onBlur={() => setEditingSearch(false)}
            onChangeText={value => {
              setDraft(value);
              if (!value.trim()) setQuery('');
            }}
            onSubmitEditing={submitSearch}
            style={[styles.searchInput, local.searchInput]}
          />
          {draft.length > 0 && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="검색어 지우기"
              style={styles.searchIconButton}
              onPress={closeSearch}
            >
              <Feather
                name="x"
                color={COMMUNITY_LIST_COLORS.secondary}
                size={18}
              />
            </Pressable>
          )}
        </View>
        {strip}
        <View style={styles.listWrap}>
          {/* Keep the browse list and its native offset while results occupy this same area. */}
          <View
            testID="community-browse-viewport"
            style={styles.listWrap}
            importantForAccessibility={query ? 'no-hide-descendants' : 'auto'}
            pointerEvents={query ? 'none' : 'auto'}
          >
            <CommunityContinuousList
              key={`${revision}:${tab}`}
              active={focused && showBrowseActions}
              query={context}
              accent={accent}
              open={open}
              listRef={listRef}
              onTopVisibilityChange={setShowTop}
              bottomPadding={canCreate ? 96 : 48}
            />
            {showBrowseActions && (canCreate || showTop) && (
              <View
                pointerEvents="box-none"
                style={[
                  styles.floatingActions,
                  {
                    right: styles.floatingActions.right + insets.right,
                    gap: 8,
                  },
                ]}
              >
                {canCreate && (
                  <CtaButton
                    role="primary"
                    variant="solidLavender"
                    solidFaceInset={createAppearance.faceInset}
                    accessibilityLabel="게시글 작성"
                    testID="community-fixed-create"
                    onPress={() =>
                      requireLogin(() => nav.navigate('CommunityCreate'))
                    }
                    style={styles.createButton}
                  >
                    <NuriSemanticIcon
                      family="feather"
                      name="plus"
                      preserveOriginal
                      size={createAppearance.iconSize}
                      color="#FFFFFF"
                      accessible={false}
                      accessibilityElementsHidden
                    />
                  </CtaButton>
                )}
                {showTop && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="목록 맨 위로"
                    testID="community-scroll-to-top"
                    style={({ pressed }) => [
                      styles.topButton,
                      {
                        backgroundColor: pressed
                          ? PRODUCT_CANVAS_COLOR
                          : '#FFFFFF',
                        borderColor: accent,
                      },
                    ]}
                    onPress={scrollToTop}
                  >
                    <Feather name="arrow-up" size={20} color={accent} />
                  </Pressable>
                )}
              </View>
            )}
          </View>
          {!!query && (
            <View style={local.results}>
              <CommunityContinuousList
                key={`${revision}:${query}`}
                active={focused}
                query={{ filter: 'all', category: 'all', query }}
                accent={accent}
                open={open}
                bottomPadding={16}
              />
            </View>
          )}
        </View>
      </View>
    </View>
  );
}
const local = StyleSheet.create({
  strip: { alignItems: 'flex-end', paddingHorizontal: 8 },
  tab: {
    alignItems: 'center',
    minWidth: 62,
    paddingHorizontal: 8,
    paddingTop: 4,
    gap: 2,
  },
  art: { width: 41, height: 34 },
  line: { width: 22, height: 2, marginTop: 2 },
  avatarTarget: {
    width: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatar: {
    width: 34,
    minHeight: 34,
    borderRadius: 17,
    backgroundColor: '#EEF0F2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchInput: { paddingLeft: 0 },
  results: {
    ...StyleSheet.absoluteFill,
    backgroundColor: PRODUCT_CANVAS_COLOR,
  },
});
