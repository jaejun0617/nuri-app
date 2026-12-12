import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, TextInput, View } from 'react-native';
import { useIsFocused, useRoute } from '@react-navigation/native';
import { useTheme } from 'styled-components/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReanimatedKeyboardAnimation } from 'react-native-keyboard-controller';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { resolveCommunityDiscussionBottomInset } from './utils/commentViewport';
import AppText from '../../app/ui/AppText';
import CtaButton, { CtaText } from '../../app/ui/CtaButton';
import { useCommunityAuth } from '../../hooks/useCommunityAuth';
import type { RootScreenRoute } from '../../navigation/types';
import { readSubmissionDiscussion, writeSubmissionComment } from '../../services/community/submission';
import CommunityCommentComposer from './components/CommunityCommentComposer';
import { useDiscussionField, useDiscussionSession } from './discussionSession';
import { submissionDiscussionPageSize, type SubmissionDiscussionRow } from '../../services/community/submissionDiscussion';
import CommentThreadItem from './components/CommentThreadItem';
import { styles } from './CommunityDetailScreen.styles';

type Cursor = Pick<SubmissionDiscussionRow, 'id' | 'createdAt'>;
const noRows: SubmissionDiscussionRow[] = [];

function useProtectedPage(owner: string, postId: string, rootId: string | null = null, enabled = true) {
  const [rows, setRows] = useState<SubmissionDiscussionRow[]>(noRows);
  const [after, setAfter] = useState<Cursor | null>(null);
  const [phase, setPhase] = useState<'loading' | 'ready' | 'error' | 'denied'>('loading');
  const [hasMore, setHasMore] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    const request = new AbortController();
    readSubmissionDiscussion(owner, postId, rootId, after, request.signal).then(page => {
      if (request.signal.aborted) return;
      if (page === null) {
        setRows(noRows);
        setHasMore(false);
        setPhase('denied');
        return;
      }
      setRows(old => after ? [...old, ...page] : page);
      setHasMore(page.length === submissionDiscussionPageSize);
      setPhase('ready');
    }, () => {
      if (!request.signal.aborted) setPhase('error');
    });
    return () => request.abort();
  }, [owner, postId, rootId, after, attempt, enabled]);
  return {
    rows, phase, hasMore,
    retry: () => { setPhase('loading'); setAttempt(value => value + 1); },
    refresh: () => { setAfter(null); setPhase('loading'); setAttempt(value => value + 1); },
    reset: () => { setRows(noRows); setAfter(null); setHasMore(false); setPhase('loading'); },
    loadMore: () => {
      const last = rows[rows.length - 1];
      if (!last || phase !== 'ready' || !hasMore) return;
      setPhase('loading');
      setAfter({ id: last.id, createdAt: last.createdAt });
    },
  };
}

function PageControl({ page, reply }: { page: ReturnType<typeof useProtectedPage>; reply?: boolean }) {
  if (page.phase === 'loading') return <ActivityIndicator />;
  if (page.phase === 'denied') return <AppText>이 대화를 볼 수 없어요.</AppText>;
  if (page.phase === 'error') return (
    <CtaButton role="neutral" onPress={page.retry}><CtaText>다시 불러오기</CtaText></CtaButton>
  );
  if (page.hasMore) return (
    <CtaButton role="neutral" onPress={page.loadMore}><CtaText>{reply ? '답글 더 보기' : '댓글 더 보기'}</CtaText></CtaButton>
  );
  return page.rows.length === 0 ? <AppText>{reply ? '아직 답글이 없어요.' : '아직 댓글이 없어요.'}</AppText> : null;
}

function ProtectedThread({ postId, owner, row }: { postId: string; owner: string; row: SubmissionDiscussionRow }) {
  const [expanded, setExpanded] = useState(false);
  const { colors } = useTheme();
  const page = useProtectedPage(owner, postId, row.id, expanded);
  return (
    <View>
      <CommentThreadItem commentId={row.id} currentUserId={owner} highlightedCommentId={null}
        postAuthorId="" authorAccentColor={colors.textSecondary} bestBadgeColor={colors.textSecondary}
        repliesExpanded={expanded} onToggleReplies={() => {
          if (expanded) page.reset();
          setExpanded(!expanded);
        }}
        protectedThread={{ root: row, replies: expanded ? page.rows : noRows }} />
      {expanded ? <PageControl page={page} reply /> : null}
    </View>
  );
}

function ProtectedComments({ owner, postId }: { owner: string; postId: string }) {
  const page = useProtectedPage(owner, postId);
  const session = useDiscussionSession(owner, postId, 'protected-comments');
  const [ready] = useDiscussionField(session, 'draftReady');
  const [sending, setSending] = useDiscussionField(session, 'submitting');
  const [reset, setReset] = useDiscussionField(session, 'draftResetKey');
  const [error, setError] = useState('');
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);
  const mounted = useRef(false);
  const theme = useTheme();
  const { bottom } = useSafeAreaInsets();
  const { height } = useReanimatedKeyboardAnimation();
  const inset = useAnimatedStyle(() => ({
    paddingBottom: resolveCommunityDiscussionBottomInset(bottom, height.value, true),
  }));
  useEffect(() => {
    mounted.current = true;
    session.restoreDraft().catch(() => { if (mounted.current) setError('초안을 다시 열어주세요.'); });
    return () => { mounted.current = false; };
  }, [session]);
  const send = async (body: string) => {
    if (session.submitLock.current || !body.trim() || !ready) return;
    session.submitLock.current = true;
    setSending(true);
    setError('');
    try {
      const requestId = await session.prepareSubmission(body, null);
      await writeSubmissionComment(owner, postId, body, requestId);
      if (!mounted.current) return;
      session.updateDraft('');
      setReset(n => n + 1);
      page.refresh();
    } catch {
      if (mounted.current) setError('댓글을 보내지 못했어요. 입력한 내용을 확인하고 다시 보내주세요.');
    } finally {
      session.submitLock.current = false;
      if (mounted.current) setSending(false);
    }
  };
  return (
    <Animated.View style={[styles.screen, inset]}>
    <FlatList testID="community-protected-comments-list" style={[styles.screen, { backgroundColor: '#FFFFFF' }]}
      data={page.rows} keyExtractor={row => row.id}
      renderItem={({ item }) => <ProtectedThread row={item} owner={owner} postId={postId} />}
      contentContainerStyle={styles.scrollContent}
      ListFooterComponent={<PageControl page={page} />} />
      {error ? <AppText accessibilityLiveRegion="polite">{error}</AppText> : null}
      {ready && page.phase === 'ready' ? <CommunityCommentComposer
        replyTargetId={null} replyTarget={null} currentUserId={owner} commentSubmitting={sending}
        initialDraft={session.draft.current} resetKey={reset} accentColor={theme.colors.textPrimary}
        inputRef={input} onDraftChange={session.updateDraft} onSubmit={send}
        onCancelReply={() => undefined} onNavigateToSignIn={() => undefined} /> : null}
    </Animated.View>
  );
}

export default function CommunityProtectedCommentsContent() {
  const { params } = useRoute<RootScreenRoute<'CommunityComments'>>();
  const { currentUserId } = useCommunityAuth();
  const focused = useIsFocused();
  if (!currentUserId || !focused) return null;
  return <ProtectedComments key={`${currentUserId}:${params.postId}`} owner={currentUserId} postId={params.postId} />;
}
