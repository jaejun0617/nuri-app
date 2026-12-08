import { useCallback, useEffect, useMemo, type SetStateAction } from 'react';
import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';
import type { CommunityComment } from '../../types/community';
import { useCommunityStore } from '../../store/communityStore';
import { readDiscussionDraft, saveDiscussionDraft, type DiscussionDraft } from '../../services/local/discussionDraft';
import { showToast } from '../../store/uiStore';
import { createRequestId } from '../../utils/requestId';
import {
  fetchDiscussionSummary,
  fetchDiscussionThreads,
  fetchDiscussionReplies,
  DiscussionReadError,
  type DiscussionCursor,
  type ReplyPage,
} from '../../services/community/discussionRead';
import type { CommunityCommentSort } from './utils/commentHelpers';

type ReadStatus = 'idle' | 'loading' | 'ready' | 'error';
type ThreadPage = {
  ids: string[];
  previous: DiscussionCursor | null;
  next: DiscussionCursor | null;
};
type DiscussionState = {
  submitting: boolean;
  hasDraft: boolean;
  draftReady: boolean;
  draftResetKey: number;
  selectedId: string | null;
  replyTargetId: string | null;
  unavailableReplyId: string | null;
  expanded: Record<string, boolean>;
  sort: CommunityCommentSort;
  previewIds: string[];
  previewReplyIds: Record<string, string[]>;
  previewCount: number;
  total: number | null;
  summaryStatus: ReadStatus;
  threadStatus: ReadStatus;
  threads: ThreadPage;
  replyPages: Record<string, ReplyPage>;
  replyStatus: Record<string, ReadStatus>;
  error: string | null;
};
const emptyThreads = (): ThreadPage => ({
  ids: [],
  previous: null,
  next: null,
});

// Screens observe whether a draft exists, not its text or selection.
export function createDiscussionSession(postId: string, viewerId: string | null = null) {
  const store = createStore<DiscussionState>(() => ({
    submitting: false,
    hasDraft: false,
    draftReady: !viewerId,
    draftResetKey: 0,
    selectedId: null,
    replyTargetId: null,
    unavailableReplyId: null,
    expanded: {},
    sort: 'registered',
    previewIds: [],
    previewReplyIds: {},
    previewCount: 0,
    total: null,
    summaryStatus: 'idle',
    threadStatus: 'idle',
    threads: emptyThreads(),
    replyPages: {},
    replyStatus: {},
    error: null,
  }));
  const draft = { current: '' };
  const selection = {
    current: undefined as { start: number; end: number } | undefined,
  };
  const submitLock = { current: false };
  const offsets = { post: 0, comments: 0 };
  const bodyRequest = { current: false };
  const viewAttempted = { current: false };
  let epoch = 0;
  let alive = true;
  let restoring: Promise<void> | null = null;
  let writeWarningShown = false;
  let intent: { text: string; target: string | null; id: string } | null = null;
  const parked = new Map<string | null, DiscussionDraft>();
  function snapshot() {
    return { text: draft.current, replyTargetId: store.getState().replyTargetId,
      selection: selection.current, requestId: intent?.id };
  }
  function restoreDraft() {
    if (!viewerId || store.getState().draftReady) return Promise.resolve();
    if (!restoring) restoring = readDiscussionDraft(viewerId, postId).then(saved => {
      if (!alive) return;
      draft.current = saved?.text ?? '';
      selection.current = saved?.selection;
      for (const item of saved?.parked ?? []) parked.set(item.replyTargetId, item);
      if (saved?.requestId) intent = { text: saved.text, target: saved.replyTargetId, id: saved.requestId };
      store.setState({ draftReady: true, hasDraft: !!saved?.text, replyTargetId: saved?.replyTargetId ?? null });
    }).finally(() => { restoring = null; });
    return restoring;
  }
  function updateDraft(text: string) {
    draft.current = text;
    if (!text || text !== intent?.text || store.getState().replyTargetId !== intent.target) intent = null;
    if (!viewerId || !store.getState().draftReady) return;
    saveDiscussionDraft(viewerId, postId, { ...snapshot(), parked: [...parked.values()] })
      .then(() => { writeWarningShown = false; })
      .catch(() => {
        if (alive && !writeWarningShown) {
          writeWarningShown = true;
          showToast({ tone: 'warning', message: '댓글 초안을 기기에 저장하지 못했어요.' });
        }
      });
  }
  function selectDraft(target: string | null) {
    const old = snapshot();
    if (!alive || !store.getState().draftReady || target === old.replyTargetId) return;
    if (old.text) parked.set(old.replyTargetId, old);
    const next = parked.get(target);
    parked.delete(target);
    selection.current = next?.selection;
    intent = next?.requestId ? { text: next.text, target, id: next.requestId } : null;
    draft.current = next?.text ?? '';
    store.setState(s => ({ replyTargetId: target, hasDraft: !!next?.text, draftResetKey: s.draftResetKey + 1 }));
    updateDraft(draft.current);
  }
  async function prepareSubmission(text: string, target: string | null) {
    if (!viewerId || !store.getState().draftReady || draft.current !== text || store.getState().replyTargetId !== target)
      throw new Error('DRAFT_CHANGED');
    if (!intent || intent.text !== text || intent.target !== target)
      intent = { text, target, id: createRequestId() };
    const id = intent.id;
    // Flush the local draft before sending. The server write contract is unchanged.
    await saveDiscussionDraft(viewerId, postId, { ...snapshot(), parked: [...parked.values()] });
    if (!alive || intent?.id !== id) throw new Error('DRAFT_CHANGED');
    return id;
  }
  const replyRequests = new Map<
    string,
    { cursor: DiscussionCursor | null; anchorId: string | null }
  >();
  const current = (ticket: number) => alive && ticket === epoch;
  const fail = (error: unknown) =>
    error instanceof DiscussionReadError && error.code === 'STALE_CURSOR'
      ? '댓글 목록이 변경됐어요. 새로 불러와 주세요.'
      : '댓글을 불러오지 못했어요. 다시 시도해 주세요.';
  function hideDeniedContent(error: unknown) {
    if (error instanceof DiscussionReadError && error.code === 'FORBIDDEN') {
      store.setState({
        previewIds: [],
        previewReplyIds: {},
        previewCount: 0,
        threads: emptyThreads(),
        total: null,
        replyPages: {},
        selectedId: null,
        unavailableReplyId: store.getState().replyTargetId,
      });
    }
  }
  function merge(comments: CommunityComment[], replaceRoots: string[] = []) {
    useCommunityStore.setState(state => {
      const entities = { ...state.commentEntitiesById };
      const replyIdsByParent = { ...state.replyCommentIdsByParentId };
      for (const root of replaceRoots) replyIdsByParent[root] = [];
      for (const comment of comments) {
        entities[comment.id] = comment;
        if (comment.parentCommentId) {
          const root = comment.parentCommentId;
          replyIdsByParent[root] = Array.from(
            new Set([...(replyIdsByParent[root] ?? []), comment.id]),
          ).sort(
            (a, b) =>
              entities[a].createdAt.localeCompare(entities[b].createdAt) ||
              a.localeCompare(b),
          );
        }
      }
      return {
        commentEntitiesById: entities,
        replyCommentIdsByParentId: replyIdsByParent,
      };
    });
  }
  async function summary(force = false) {
    const status = store.getState().summaryStatus;
    if (!force && (status === 'ready' || status === 'loading')) return;
    const ticket = epoch;
    store.setState({ summaryStatus: 'loading' });
    try {
      const data = await fetchDiscussionSummary(postId);
      if (!current(ticket)) return;
      merge(data.comments);
      // Full-thread pages must never expand the bounded post preview on return.
      const previewReplyIds: Record<string, string[]> = {};
      for (const row of data.comments) {
        if (row.parentCommentId) {
          (previewReplyIds[row.parentCommentId] ??= []).push(row.id);
        }
      }
      store.setState({
        previewIds: data.comments
          .filter(row => !row.parentCommentId)
          .map(row => row.id),
        previewReplyIds,
        previewCount: data.comments.length,
        total: data.total,
        summaryStatus: 'ready',
        error: null,
      });
    } catch (error) {
      if (current(ticket)) {
        hideDeniedContent(error);
        store.setState({ summaryStatus: 'error', error: fail(error) });
      }
    }
  }
  async function replies(
    rootId: string,
    cursor: DiscussionCursor | null = null,
    anchorId: string | null = null,
  ) {
    if (store.getState().replyStatus[rootId] === 'loading') return;
    const ticket = epoch;
    replyRequests.set(rootId, { cursor, anchorId });
    store.setState(state => ({
      replyStatus: { ...state.replyStatus, [rootId]: 'loading' },
    }));
    try {
      const data = await fetchDiscussionReplies(
        postId,
        rootId,
        cursor,
        anchorId,
      );
      if (!current(ticket)) return;
      merge(data.comments, cursor ? [] : [rootId]);
      store.setState(state => ({
        replyStatus: { ...state.replyStatus, [rootId]: 'ready' },
        replyPages: {
          ...state.replyPages,
          [rootId]: {
            rootId,
            total: data.total,
            previous:
              cursor?.direction === 'after'
                ? state.replyPages[rootId]?.previous ?? null
                : data.previous,
            next:
              cursor?.direction === 'before'
                ? state.replyPages[rootId]?.next ?? null
                : data.next,
          },
        },
      }));
    } catch (error) {
      if (current(ticket)) {
        hideDeniedContent(error);
        store.setState(state => ({
          replyStatus: { ...state.replyStatus, [rootId]: 'error' },
          error: fail(error),
        }));
      }
    }
  }
  async function threads(
    cursor: DiscussionCursor | null = null,
    anchorId: string | null = null,
    force = false,
  ) {
    const state = store.getState();
    if (
      state.threadStatus === 'loading' ||
      (!cursor && !force && state.threadStatus === 'ready')
    )
      return;
    const ticket = epoch;
    store.setState({ threadStatus: 'loading', error: null });
    if (anchorId) store.setState({ selectedId: anchorId });
    try {
      const data = await fetchDiscussionThreads(
        postId,
        state.sort,
        cursor,
        anchorId,
      );
      if (!current(ticket)) return;
      merge(
        data.comments,
        data.rootIds.filter(id => !state.replyPages[id]),
      );
      store.setState(previous => ({
        threadStatus:
          anchorId && data.anchorRootId && anchorId !== data.anchorRootId
            ? 'loading'
            : 'ready',
        threads: {
          ids: cursor
            ? Array.from(
                new Set(
                  cursor.direction === 'before'
                    ? [...data.rootIds, ...previous.threads.ids]
                    : [...previous.threads.ids, ...data.rootIds],
                ),
              )
            : data.rootIds,
          previous:
            cursor?.direction === 'after'
              ? previous.threads.previous
              : data.previous,
          next:
            cursor?.direction === 'before' ? previous.threads.next : data.next,
        },
        replyPages: {
          ...previous.replyPages,
          ...Object.fromEntries(
            data.replyPages
              .filter(page => !previous.replyPages[page.rootId])
              .map(page => [page.rootId, page]),
          ),
        },
        error: !data.anchorFound
          ? '선택한 댓글은 삭제되었거나 더 이상 볼 수 없어요.'
          : null,
        unavailableReplyId:
          anchorId && anchorId === previous.replyTargetId
            ? data.anchorFound ? null : anchorId
            : previous.unavailableReplyId,
        selectedId: data.anchorFound ? previous.selectedId : null,
      }));
      if (anchorId && data.anchorRootId && anchorId !== data.anchorRootId) {
        await replies(data.anchorRootId, null, anchorId);
        const anchorRootId = data.anchorRootId;
        if (current(ticket))
          store.setState(previous => ({
            threadStatus:
              previous.replyStatus[anchorRootId] === 'error'
                ? 'error'
                : 'ready',
            expanded: { ...previous.expanded, [anchorRootId]: true },
          }));
      }
    } catch (error) {
      if (current(ticket)) {
        hideDeniedContent(error);
        store.setState({ threadStatus: 'error', error: fail(error) });
      }
    }
  }
  async function changeSort(sort: CommunityCommentSort) {
    epoch += 1;
    store.setState({
      sort,
      threads: emptyThreads(),
      threadStatus: 'idle',
      replyStatus: {},
      summaryStatus:
        store.getState().summaryStatus === 'loading'
          ? 'idle'
          : store.getState().summaryStatus,
    });
    await summary();
    await threads();
  }
  async function refresh(mode: 'post' | 'comments') {
    epoch += 1;
    store.setState({
      summaryStatus: 'idle',
      threadStatus: 'idle',
      replyPages: {},
      replyStatus: {},
    });
    await summary();
    if (mode === 'comments')
      await threads(null, store.getState().selectedId, true);
  }
  return {
    store,
    draft,
    restoreDraft,
    prepareSubmission,
    selectDraft,
    updateDraft,
    selection,
    submitLock,
    offsets,
    bodyRequest,
    viewAttempted,
    summary,
    threads,
    replies,
    changeSort,
    refresh,
    retryReplies(rootId: string) {
      const request = replyRequests.get(rootId);
      return replies(
        rootId,
        request?.cursor ?? null,
        request?.anchorId ?? null,
      );
    },
    dispose() {
      alive = false;
      epoch += 1;
      parked.clear();
      draft.current = '';
      selection.current = undefined;
    },
  };
}
export type DiscussionSession = ReturnType<typeof createDiscussionSession>;
export function useDiscussionField<K extends keyof DiscussionState>(
  session: DiscussionSession,
  key: K,
) {
  const value = useStore(session.store, state => state[key]);
  const setValue = useCallback(
    (next: SetStateAction<DiscussionState[K]>) => {
      const resolved =
        typeof next === 'function'
          ? (next as (previous: DiscussionState[K]) => DiscussionState[K])(
              session.store.getState()[key],
            )
          : next;
      session.store.setState({ [key]: resolved } as Pick<DiscussionState, K>);
    },
    [session, key],
  );
  return [value, setValue] as const;
}
const sessions = new Map<
  string,
  { session: DiscussionSession; owners: number }
>();

export function useDiscussionSession(
  viewerId: string | null,
  postId: string,
  routeSessionId: string,
) {
  const key = `${viewerId ?? 'guest'}:${postId}:${routeSessionId}`;
  const entry = useMemo(() => {
    const existing = sessions.get(key);
    if (existing) return existing;
    const created = { session: createDiscussionSession(postId, viewerId), owners: 0 };
    sessions.set(key, created);
    return created;
  }, [key, postId, viewerId]);
  useEffect(() => {
    entry.owners += 1;
    return () => {
      entry.owners -= 1;
      // Allow a same-stack route replacement to acquire the session first.
      Promise.resolve().then(() => {
        if (entry.owners === 0) {
          entry.session.dispose();
          sessions.delete(key);
        }
      });
    };
  }, [entry, key]);
  return entry.session;
}
