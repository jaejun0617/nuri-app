import { StyleSheet } from 'react-native';

import {
  COMMUNITY_COMMENT_SORT_OPTIONS,
  areCommunityRepliesExpanded,
  getCommunityReplyCreateTarget,
  getCommunityReplyMode,
  getCommunityReplySectionHeaderLabel,
  getCommunityReplyThreadRootId,
  getCommunityReplyTargetMention,
  getVisibleReplies,
  getCommunityCommentSortLabel,
  groupCommentsIntoThreads,
  isCommentByPostAuthor,
  resolveCommunityCommentNavigationTarget,
  sortCommunityCommentIds,
  shouldShowReplyDivider,
  toggleCommunityReplyExpansion,
} from '../src/screens/Community/utils/commentHelpers';
import {
  COMMENT_REPLY_DIVIDER_COLOR,
  COMMENT_REPLY_DIVIDER_WIDTH,
  COMMENT_ROOT_DIVIDER_COLOR,
  styles,
} from '../src/screens/Community/CommunityDetailScreen.styles';
import type { CommunityComment } from '../src/types/community';

function buildComment(
  id: string,
  authorId: string,
  parentCommentId: string | null,
  createdAt = '2026-07-19T00:00:00.000Z',
): CommunityComment {
  return {
    id,
    postId: 'post-1',
    authorId,
    authorNickname: authorId,
    authorAvatarUrl: null,
    parentCommentId,
    replyToCommentId: parentCommentId,
    replyTargetUserId: parentCommentId ? 'target-author' : null,
    replyTargetNickname: parentCommentId ? 'target-author' : null,
    depth: parentCommentId ? 1 : 0,
    replyCount: parentCommentId ? 0 : 1,
    likeCount: 0,
    isLikedByMe: false,
    content: id,
    status: 'active',
    deletedAt: null,
    createdAt,
    updatedAt: createdAt,
  };
}

describe('community comment presentation', () => {
  it('identifies both comments and replies written by the post author', () => {
    expect(isCommentByPostAuthor('author-1', 'author-1')).toBe(true);
    expect(isCommentByPostAuthor('reader-1', 'author-1')).toBe(false);
    expect(isCommentByPostAuthor('', '')).toBe(false);
  });

  it('groups one-level replies under their top-level comment', () => {
    const comments = [
      buildComment('parent-1', 'reader-1', null),
      buildComment('reply-1', 'author-1', 'parent-1'),
      buildComment('parent-2', 'author-1', null),
    ];

    expect(groupCommentsIntoThreads(comments)).toMatchObject({
      topLevelCommentIds: ['parent-1', 'parent-2'],
      replyCommentIdsByParentId: { 'parent-1': ['reply-1'] },
    });
  });

  it('renders every loaded reply when expanded and none when collapsed', () => {
    for (const replyCount of [1, 3, 6, 12, 20, 50]) {
      const replyIds = Array.from({ length: replyCount }, (_, index) =>
        String(index + 1),
      );

      expect(getVisibleReplies(replyIds, false)).toEqual([]);
      expect(getVisibleReplies(replyIds, true)).toEqual(replyIds);
    }
  });

  it('keeps collapse state independent per root and expanded by default', () => {
    const collapsedRoot = toggleCommunityReplyExpansion({}, 'root-a');

    expect(areCommunityRepliesExpanded({}, 'root-a')).toBe(true);
    expect(areCommunityRepliesExpanded(collapsedRoot, 'root-a')).toBe(false);
    expect(areCommunityRepliesExpanded(collapsedRoot, 'root-b')).toBe(true);
    expect(toggleCommunityReplyExpansion(collapsedRoot, 'root-a')).toEqual({
      'root-a': true,
    });
  });

  it('resolves a notification target to the containing comment thread', () => {
    const comments = [
      buildComment('parent-1', 'reader-1', null),
      buildComment('reply-1', 'author-1', 'parent-1'),
      buildComment('parent-2', 'author-1', null),
    ];
    const grouped = groupCommentsIntoThreads(comments);

    expect(
      resolveCommunityCommentNavigationTarget(
        'reply-1',
        grouped.commentEntitiesById,
        grouped.topLevelCommentIds,
      ),
    ).toEqual({
      targetCommentId: 'reply-1',
      threadCommentId: 'parent-1',
      threadIndex: 0,
      isReply: true,
    });
    expect(
      resolveCommunityCommentNavigationTarget(
        'missing-comment',
        grouped.commentEntitiesById,
        grouped.topLevelCommentIds,
      ),
    ).toBeNull();
  });

  it('sorts registered roots oldest first and preserves replies under their root', () => {
    const comments = [
      buildComment('root-2', 'reader-2', null, '2026-07-19T00:00:02.000Z'),
      buildComment('reply-2', 'reader-3', 'root-2', '2026-07-19T00:00:03.000Z'),
      buildComment('root-1', 'reader-1', null, '2026-07-19T00:00:01.000Z'),
    ];
    const grouped = groupCommentsIntoThreads(comments);

    expect(
      sortCommunityCommentIds(
        grouped.topLevelCommentIds,
        grouped.commentEntitiesById,
        grouped.replyCommentIdsByParentId,
        'registered',
      ),
    ).toEqual(['root-1', 'root-2']);
    expect(grouped.replyCommentIdsByParentId).toEqual({
      'root-2': ['reply-2'],
    });
  });

  it('sorts latest roots by created time and stable id', () => {
    const comments = [
      buildComment('older-z', 'reader-1', null, '2026-07-19T00:00:01.000Z'),
      buildComment('newer-a', 'reader-2', null, '2026-07-19T00:00:03.000Z'),
      buildComment('newer-b', 'reader-3', null, '2026-07-19T00:00:03.000Z'),
    ];
    const grouped = groupCommentsIntoThreads(comments);

    expect(
      sortCommunityCommentIds(
        grouped.topLevelCommentIds,
        grouped.commentEntitiesById,
        grouped.replyCommentIdsByParentId,
        'latest',
      ),
    ).toEqual(['newer-b', 'newer-a', 'older-z']);
  });

  it('sorts reply mode by visible reply count, then oldest root', () => {
    const comments = [
      buildComment('root-c', 'reader-3', null, '2026-07-19T00:00:03.000Z'),
      buildComment('root-a', 'reader-1', null, '2026-07-19T00:00:01.000Z'),
      buildComment('root-b', 'reader-2', null, '2026-07-19T00:00:02.000Z'),
    ];
    const grouped = groupCommentsIntoThreads(comments);
    const entitiesWithDifferentStoredCounts = {
      ...grouped.commentEntitiesById,
      'root-a': { ...grouped.commentEntitiesById['root-a'], replyCount: 0 },
      'root-b': { ...grouped.commentEntitiesById['root-b'], replyCount: 99 },
    };

    expect(
      sortCommunityCommentIds(
        grouped.topLevelCommentIds,
        entitiesWithDifferentStoredCounts,
        {
          'root-a': ['reply-a-1', 'reply-a-2'],
          'root-b': ['reply-b-1'],
          'root-c': ['reply-c-1', 'reply-c-2'],
        },
        'replies',
      ),
    ).toEqual(['root-a', 'root-c', 'root-b']);
  });

  it('exposes exactly the three session-only sort options', () => {
    expect(COMMUNITY_COMMENT_SORT_OPTIONS.map(option => option.label)).toEqual([
      '등록순',
      '최신순',
      '답글순',
    ]);
    expect(getCommunityCommentSortLabel('latest')).toBe('최신순');
  });

  it('formats reply targets as presentation-only mentions', () => {
    expect(getCommunityReplyTargetMention('adminQA')).toBe('@adminQA');
    expect(getCommunityReplyTargetMention('  adminQA  ')).toBe('@adminQA');
    expect(getCommunityReplyTargetMention(null)).toBeNull();
  });

  it('maps root taps to untargeted thread replies and reply taps to direct replies', () => {
    const root = buildComment('root-a', 'author-a', null);
    const reply = buildComment('reply-b', 'author-b', 'root-a');
    const replyToReply = buildComment('reply-c', 'author-c', 'root-a');

    expect(getCommunityReplyMode(root)).toBe('thread');
    expect(getCommunityReplyCreateTarget(root)).toEqual({
      parentCommentId: 'root-a',
      replyToCommentId: null,
    });

    expect(getCommunityReplyMode(reply)).toBe('direct');
    expect(getCommunityReplyCreateTarget(reply)).toEqual({
      parentCommentId: 'root-a',
      replyToCommentId: 'reply-b',
    });
    expect(getCommunityReplyCreateTarget(replyToReply)).toEqual({
      parentCommentId: 'root-a',
      replyToCommentId: 'reply-c',
    });
  });

  it('resolves root and reply taps to the same thread root for auto-expansion', () => {
    const root = buildComment('root-a', 'author-a', null);
    const reply = buildComment('reply-b', 'author-b', 'root-a');

    expect(getCommunityReplyThreadRootId(root)).toBe('root-a');
    expect(getCommunityReplyThreadRootId(reply)).toBe('root-a');
    expect(getCommunityReplyThreadRootId(null)).toBeNull();
  });

  it('shows the reply section header only when visible replies exist', () => {
    expect(getCommunityReplySectionHeaderLabel(3)).toBe('답글 3');
    expect(getCommunityReplySectionHeaderLabel(0)).toBeNull();
  });

  it('adds internal dividers only between multiple replies', () => {
    expect(shouldShowReplyDivider(0, 3)).toBe(true);
    expect(shouldShowReplyDivider(1, 3)).toBe(true);
    expect(shouldShowReplyDivider(2, 3)).toBe(false);
    expect(shouldShowReplyDivider(0, 1)).toBe(false);
  });

  it('keeps comment presentation compact while preserving thread hierarchy and touch sizing', () => {
    const threadStyle = StyleSheet.flatten(styles.commentThreadWrap)!;
    const rootContentStyle = StyleSheet.flatten(styles.commentRootContent)!;
    const commentBubbleStyle = StyleSheet.flatten(styles.commentBubble)!;
    const commentRowStyle = StyleSheet.flatten(styles.commentRow)!;
    const replyListStyle = StyleSheet.flatten(styles.replyListWrap)!;
    const replyRowStyle = StyleSheet.flatten(styles.replyRow)!;
    const replyDividerStyle = StyleSheet.flatten(styles.replyDivider)!;
    const replyBubbleStyle = StyleSheet.flatten(styles.replyBubble)!;

    expect(threadStyle.paddingHorizontal).toBe(0);
    expect(threadStyle.paddingVertical).toBe(0);
    expect(threadStyle.marginBottom).toBe(8);
    expect(threadStyle.borderBottomWidth).toBe(0);
    expect(rootContentStyle.paddingHorizontal).toBe(12);
    expect(rootContentStyle.paddingTop).toBe(6);
    expect(rootContentStyle.paddingBottom).toBe(2);
    expect(COMMENT_ROOT_DIVIDER_COLOR).toBe('rgba(0, 0, 0, 0.08)');
    expect(commentBubbleStyle.paddingHorizontal).toBe(10);
    expect(commentBubbleStyle.paddingVertical).toBe(6);
    expect(commentBubbleStyle.borderRadius).toBe(8);
    expect(commentBubbleStyle.borderWidth).toBe(1);
    expect(commentBubbleStyle.alignSelf).toBe('stretch');
    expect(replyListStyle.alignSelf).toBe('stretch');
    expect(replyListStyle.marginLeft).toBe(0);
    expect(replyListStyle.marginRight).toBe(0);
    expect(replyListStyle.paddingLeft).toBe(0);
    expect(replyListStyle.paddingRight).toBe(0);
    expect(replyListStyle.marginTop).toBe(0);
    expect(replyListStyle.paddingTop).toBe(0);
    expect('borderLeftWidth' in replyListStyle).toBe(false);
    expect('borderLeftColor' in replyListStyle).toBe(false);
    expect('borderTopWidth' in replyListStyle).toBe(false);
    expect(styles.commentAvatar).toMatchObject({
      width: 32,
      height: 32,
      borderRadius: 16,
    });
    expect(styles.commentAvatarFallback).toMatchObject({
      width: 32,
      height: 32,
      borderRadius: 16,
    });
    expect('replyMarker' in styles).toBe(false);
    expect(replyDividerStyle.height).toBe(COMMENT_REPLY_DIVIDER_WIDTH);
    expect(replyDividerStyle.alignSelf).toBe('stretch');
    expect(COMMENT_REPLY_DIVIDER_COLOR).toBe('rgba(0, 0, 0, 0.04)');
    expect(replyDividerStyle.backgroundColor).toBe(COMMENT_REPLY_DIVIDER_COLOR);
    expect('borderBottomWidth' in replyRowStyle).toBe(false);
    expect(replyRowStyle.alignSelf).toBe('stretch');
    expect(replyRowStyle.gap).toBe(8);
    expect(replyRowStyle.paddingLeft).toBe(48);
    expect(replyRowStyle.paddingRight).toBe(12);
    expect(replyRowStyle.backgroundColor).toBe('transparent');
    expect(replyRowStyle.paddingTop).toBe(4);
    expect(replyRowStyle.paddingBottom).toBe(0);
    expect('borderRadius' in replyRowStyle).toBe(false);
    expect(styles.replySectionHeader.backgroundColor).toBe('transparent');
    expect(styles.replySectionHeader.minHeight).toBe(48);
    expect(styles.replySectionHeader.paddingLeft).toBe(48);
    expect(styles.replySectionHeader.paddingRight).toBe(12);
    expect(styles.replySectionHeaderText.fontWeight).toBe('600');
    expect(replyBubbleStyle.paddingHorizontal).toBe(10);
    expect(replyBubbleStyle.paddingVertical).toBe(6);
    expect(replyBubbleStyle.borderWidth).toBe(1);
    expect(replyBubbleStyle.alignSelf).toBe('stretch');
    expect(styles.commentAvatar.marginTop).toBe(0);
    expect(styles.commentAvatarFallback.marginTop).toBe(0);
    expect(styles.replyMarkerTapTarget.width).toBe(styles.commentAvatar.width);
    expect(styles.replyMarkerTapTarget.height).toBe(styles.commentAvatar.height);
    expect(styles.replyMarkerTapTarget.marginTop).toBe(2);
    expect(styles.commentTapPressed.opacity).toBe(0.76);
    expect(commentRowStyle.gap).toBe(replyRowStyle.gap);
    expect(styles.replyContent).toMatchObject(styles.commentContent);
    expect(commentRowStyle.alignItems).toBe('flex-start');
    expect(replyRowStyle.alignItems).toBe('flex-start');
    expect(styles.commentContent).toMatchObject({
      fontSize: 16,
      lineHeight: 25,
    });
    expect(styles.commentActionTouchTarget).toMatchObject({
      minWidth: 48,
      minHeight: 48,
    });
    expect(styles.commentActionFace).not.toHaveProperty('borderWidth');
    expect(styles.commentActionRow.marginTop).toBe(0);
    expect(styles.replyActionRow.marginTop).toBe(0);
    expect('height' in rootContentStyle).toBe(false);
    expect('height' in replyRowStyle).toBe(false);
    expect('targetCommentThread' in styles).toBe(false);
    expect('targetReplyRow' in styles).toBe(false);
  });

  it('uses the same readable size for post, comments, replies, authors and mentions', () => {
    for (const style of [
      styles.postContent,
      styles.commentContent,
      styles.replyContent,
      styles.authorName,
      styles.commentAuthorText,
      styles.replyAuthorText,
      styles.commentMention,
      styles.replyMention,
    ]) {
      expect(style).toMatchObject({ fontSize: 16, lineHeight: 25 });
    }
    expect(styles.commentMetaText.fontSize).toBeLessThan(
      styles.commentContent.fontSize,
    );
    expect(styles.postTitle.fontSize).toBeGreaterThan(
      styles.postContent.fontSize,
    );
  });
});
