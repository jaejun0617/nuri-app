import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Keyboard, Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from 'styled-components/native';
import AppText from '../../app/ui/AppText';
import Feather from '../../components/icons/NuriFeatherIcon';
import {
  appendFollowing,
  useFeedTrail,
  type FeedOrigin,
  type FeedTrail,
  type FollowingRow,
} from '../../services/community/feedTrail';
import { fetchCommunityPosts } from '../../services/supabase/community';
import { useAuthStore } from '../../store/authStore';
import { useCommunityStore } from '../../store/communityStore';
import { DEFAULT_COMMUNITY_PAGE_SIZE } from '../../types/community';
import { getCommunityCategoryLabel } from './communityListPresentation';

type Props = {
  origin: FeedOrigin;
  postId: string;
  disabled: boolean;
  open: (id: string, cursor: string | null) => void;
};

export default function FollowingPosts(props: Props) {
  const source = useFeedTrail(state => state.source);
  const owner = useAuthStore(state => state.session?.user.id);
  const revision = useCommunityStore(state => state.feedRevision);
  const [foreground, setForeground] = useState(
    AppState.currentState !== 'background' &&
      AppState.currentState !== 'inactive',
  );
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state =>
      setForeground(state === 'active'),
    );
    return () => subscription.remove();
  }, []);
  if (
    !foreground ||
    !source ||
    source.key !== props.origin.key ||
    source.owner !== owner
  )
    return null;
  if (!source.pages.some(page => page.cursor === props.origin.cursor))
    return null;
  return (
    <FollowingPage
      key={JSON.stringify([source.key, props.postId, revision])}
      {...props}
      source={source}
      revision={revision}
    />
  );
}

function FollowingPage({
  source,
  revision,
  origin,
  postId,
  open,
  disabled,
}: Props & { source: FeedTrail; revision: number }) {
  const { colors } = useTheme();
  const [rows, setRows] = useState<FollowingRow[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>(
    'loading',
  );
  const pageIndex = useRef(
    source.pages.findIndex(page => page.cursor === origin.cursor),
  );
  const firstPageIndex = useRef(pageIndex.current);
  const results = useRef<FollowingRow[]>([]);
  const generation = useRef(0);
  const busy = useRef(false);
  const done = useRef(false);
  const opening = useRef(false);
  const isCurrent = useCallback(
    () =>
      useAuthStore.getState().session?.user.id === source.owner &&
      useFeedTrail.getState().source?.key === source.key &&
      useCommunityStore.getState().feedRevision === revision,
    [revision, source],
  );
  const load = useCallback(
    async (budget: number) => {
      if (busy.current || done.current || !isCurrent()) return;
      busy.current = true;
      const requestGeneration = generation.current;
      setStatus('loading');
      try {
        for (let i = 0; i < budget && !done.current; i++) {
          const page = source.pages[pageIndex.current];
          if (!page) {
            done.current = true;
            break;
          }
          const { items } = await fetchCommunityPosts(
            {
              ...source.query,
              cursor: page.cursor,
              limit: DEFAULT_COMMUNITY_PAGE_SIZE,
            },
            { skipSnapshottedProfileReads: true },
          );
          if (generation.current !== requestGeneration || !isCurrent()) return;
          const next = appendFollowing(
            results.current,
            items,
            page,
            postId,
            pageIndex.current === firstPageIndex.current,
          );
          results.current = next.rows;
          pageIndex.current++;
          done.current = next.done || pageIndex.current >= source.pages.length;
        }
        setRows(results.current);
        setStatus('ready');
      } catch {
        if (generation.current === requestGeneration && isCurrent()) {
          setRows(results.current);
          setStatus('error');
        }
      } finally {
        if (generation.current === requestGeneration) busy.current = false;
      }
    },
    [isCurrent, postId, source],
  );
  const invalidateRequests = useCallback(() => {
    generation.current++;
    busy.current = false;
  }, []);
  useEffect(() => {
    load(2);
    return invalidateRequests;
  }, [invalidateRequests, load]);

  if (status === 'ready' && !rows.length && done.current) return null;
  return (
    <View
      testID="community-following-section"
      style={[styles.section, { borderColor: colors.border }]}
    >
      {rows.length > 0 && (
        <AppText
          preset="unifiedLabel"
          accessibilityRole="header"
          color={colors.textPrimary}
        >
          다음 글
        </AppText>
      )}
      {rows.map(row => {
        const category = row.isNotice
          ? '공지'
          : getCommunityCategoryLabel(row.category);
        return (
          <Pressable
            accessibilityRole="button"
            disabled={disabled}
            key={row.id}
            style={[styles.row, { borderColor: colors.border }]}
            onPress={() => {
              if (disabled || opening.current || !isCurrent()) return;
              if (Keyboard.isVisible()) {
                Keyboard.dismiss();
                return;
              }
              opening.current = true;
              open(row.id, row.cursor);
            }}
          >
            <View style={styles.copy}>
              {category && (
                <AppText
                  preset="caption"
                  color={colors.textSecondary}
                  style={[styles.badge, { backgroundColor: colors.background }]}
                >
                  {category}
                </AppText>
              )}
              <AppText
                preset="unifiedBody"
                color={colors.textPrimary}
                style={styles.title}
              >
                {row.title}
              </AppText>
            </View>
            {row.reportedCommentCount !== undefined && (
              <View
                accessible
                accessibilityLabel={`댓글 ${row.reportedCommentCount}개`}
                style={styles.count}
              >
                <Feather
                  name="message-circle"
                  size={15}
                  color={colors.textSecondary}
                  accessible={false}
                />
                <AppText preset="caption" color={colors.textSecondary}>
                  {row.reportedCommentCount}
                </AppText>
              </View>
            )}
          </Pressable>
        );
      })}
      {status === 'error' && (
        <AppText color={colors.textPrimary}>
          다음 글을 불러오지 못했어요.
        </AppText>
      )}
      {status === 'loading' ? (
        <AppText color={colors.textPrimary}>불러오는 중…</AppText>
      ) : !done.current ? (
        <Pressable
          accessibilityRole="button"
          disabled={disabled}
          style={styles.more}
          onPress={() => {
            load(1);
          }}
        >
          <AppText color={colors.textPrimary}>
            {status === 'error' ? '다시 시도' : '더 확인'}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    marginHorizontal: 16,
    paddingVertical: 12,
    gap: 4,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  row: {
    minHeight: 48,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  copy: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
  },
  badge: { paddingHorizontal: 5, borderRadius: 4, flexShrink: 0 },
  title: { flex: 1, minWidth: 0 },
  count: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 20 },
  more: { minHeight: 48, justifyContent: 'center' },
});
