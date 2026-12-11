import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { FlashList, type FlashListRef } from '@shopify/flash-list';
import AppText from '../../app/ui/AppText';
import { fetchCommunityPosts } from '../../services/supabase/community';
import {
  captureTrailPages,
  type TrailPage,
} from '../../services/community/feedTrail';
import {
  appendPage,
  type FeedPage,
  type FeedQuery,
} from '../../services/community/continuousFeed';
import {
  DEFAULT_COMMUNITY_PAGE_SIZE,
  type CommunityPost,
} from '../../types/community';
import { formatCommunityListTimestamp } from './communityListPresentation';
import PostCard from './components/PostCard';

type Props = {
  query: FeedQuery;
  accent: string;
  active: boolean;
  open: (id: string, query: FeedQuery, pages: readonly TrailPage[]) => void;
  listRef?: React.Ref<FlashListRef<CommunityPost>>;
  onTopVisibilityChange?: (visible: boolean) => void;
  bottomPadding?: number;
};
const keyFor = (row: CommunityPost) => row.id;
const rowType = (row: CommunityPost) => (row.isNotice ? 'notice' : 'post');

export default function CommunityContinuousList({
  query,
  accent,
  active,
  open,
  listRef,
  onTopVisibilityChange,
  bottomPadding = 64,
}: Props) {
  const [data, setData] = useState<CommunityPost[]>([]);
  const [footerReserve, setFooterReserve] = useState(0);
  const [phase, setPhase] = useState<
    'initial' | 'more' | 'refresh' | 'ready' | 'error'
  >('initial');
  const livePages = useRef<FeedPage<CommunityPost>[]>([]);
  const loadedIds = useRef(new Set<string>());
  const topVisible = useRef(false);
  const generation = useRef(0);
  const busy = useRef(false);
  const failed = useRef<'initial' | 'more' | 'refresh' | null>(null);
  const { filter, category, query: text } = query;

  const load = useCallback(
    async (mode: 'initial' | 'more' | 'refresh') => {
      if (busy.current) return;
      const base = mode === 'more' ? livePages.current : [];
      const cursor = base[base.length - 1]?.next ?? null;
      if (mode === 'more' && cursor === null) return;
      busy.current = true;
      failed.current = null;
      setPhase(mode);
      const gen = generation.current;
      try {
        const page = await fetchCommunityPosts(
          {
            filter,
            category,
            query: text,
            cursor,
            limit: DEFAULT_COMMUNITY_PAGE_SIZE,
          },
          { skipSnapshottedProfileReads: true },
        );
        if (gen !== generation.current) return;
        const ids = mode === 'more' ? loadedIds.current : new Set<string>();
        const nextPages = appendPage(base, cursor, page, ids);
        loadedIds.current = ids;
        livePages.current = nextPages;
        const items =
          nextPages.length > base.length ? nextPages[base.length].items : [];
        if (mode === 'more') {
          if (items.length) setData(prev => prev.concat(items));
        } else setData(items);
        setPhase('ready');
      } catch {
        if (gen !== generation.current) return;
        failed.current = mode;
        setPhase('error');
      } finally {
        if (gen === generation.current) busy.current = false;
      }
    },
    [filter, category, text],
  );

  useEffect(() => {
    const mountedGeneration = ++generation.current;
    load('initial');
    return () => {
      generation.current = mountedGeneration + 1;
      busy.current = false;
    };
  }, [load]);
  const onScroll = useCallback(
    ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (!onTopVisibilityChange) return;
      const { contentOffset, layoutMeasurement } = nativeEvent;
      const visible =
        contentOffset.y >= Math.max(420, layoutMeasurement.height * 1.25);
      if (visible === topVisible.current) return;
      topVisible.current = visible;
      onTopVisibilityChange(visible);
    },
    [onTopVisibilityChange],
  );
  const openPost = useCallback(
    (id: string) =>
      open(
        id,
        { filter, category, query: text },
        captureTrailPages(livePages.current, id),
      ),
    [category, filter, open, text],
  );
  const renderItem = useCallback(
    ({ item }: { item: CommunityPost }) => (
      <PostCard
        post={item}
        createdAtLabel={formatCommunityListTimestamp(item.createdAt)}
        accentColor={accent}
        onPressPost={openPost}
        useCategoryBadgeTones
      />
    ),
    [accent, openPost],
  );

  const footer =
    phase === 'error' ? (
      <Pressable
        accessibilityRole="button"
        onPress={() => load(failed.current ?? 'initial')}
        style={{
          minHeight: 52,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <AppText style={{ color: accent }}>
          게시글을 불러오지 못했어요 · 다시 시도
        </AppText>
      </Pressable>
    ) : phase === 'initial' || phase === 'more' ? (
      <ActivityIndicator style={{ margin: 16 }} color={accent} />
    ) : undefined;
  // Reserve the retry space during paging, but not after the last page is ready.
  const reservedFooterHeight =
    phase === 'ready' && livePages.current.at(-1)?.next === null
      ? 0
      : footerReserve;

  return (
    <FlashList
      ref={listRef}
      data={data}
      renderItem={renderItem}
      keyExtractor={keyFor}
      getItemType={rowType}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      contentContainerStyle={{ paddingBottom: bottomPadding }}
      // Reuse nearby cells without letting fast flings outrun a short draw area.
      drawDistance={1000}
      onScroll={onTopVisibilityChange ? onScroll : undefined}
      onRefresh={() => load('refresh')}
      refreshing={phase === 'refresh'}
      onEndReachedThreshold={0.65}
      onEndReached={() => {
        if (active && phase === 'ready' && !failed.current) load('more');
      }}
      ListEmptyComponent={
        phase === 'ready' ? (
          <AppText style={{ padding: 20 }}>
            {text ? '검색 결과가 없어요' : '아직 게시글이 없어요'}
          </AppText>
        ) : undefined
      }
      ListFooterComponent={
        footer || reservedFooterHeight > 0 ? (
          <View
            style={{
              minHeight: reservedFooterHeight,
              justifyContent: 'center',
            }}
            onLayout={event => {
              // A shorter retry footer can clamp the current offset before the new rows mount.
              if (
                data.length &&
                footer &&
                event.nativeEvent.layout.height > footerReserve
              ) {
                setFooterReserve(event.nativeEvent.layout.height);
              }
            }}
          >
            {footer}
          </View>
        ) : undefined
      }
    />
  );
}
