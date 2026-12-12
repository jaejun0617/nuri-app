import React, { memo, useCallback, useMemo } from 'react';
import { Pressable, TouchableOpacity, View } from 'react-native';
import Feather from '../../../components/icons/NuriFeatherIcon';
import { useTheme } from 'styled-components/native';

import AppText from '../../../app/ui/AppText';
import { PRODUCT_CTA } from '../../../app/theme/tokens/productAccent';
import { useCommunityStore } from '../../../store/communityStore';
import type { SubmissionDiscussionRow } from '../../../services/community/submissionDiscussion';
import { formatRelativeTimeFromNow } from '../../../utils/date';
import {
  getCommunityReplyTargetMention,
  getCommunityReplySectionHeaderLabel,
  getVisibleReplies,
  isCommentByPostAuthor,
} from '../utils/commentHelpers';
import {
  COMMENT_ROOT_DIVIDER_COLOR,
  COMMENT_BUBBLE_SURFACES,
  styles,
} from '../CommunityDetailScreen.styles';
import CommentActionRow from './CommentActionRow';
import CommunityDiscussionAvatar, { SubmissionDiscussionAvatar } from './CommunityDiscussionAvatar';
import ReplyPageControls from './ReplyPageControls';
import type { DiscussionSession } from '../discussionSession';
import ReplyCommentItem from './ReplyCommentItem';

const EMPTY_REPLY_IDS: ReadonlyArray<string> = [];
const EMPTY_COMMENT = null;

type Props = {
  session?: DiscussionSession;
  preview?: boolean;
  anchorReplyBody?: boolean;
  previewReplyIds?: ReadonlyArray<string>;
  commentId: string;
  repliesExpanded: boolean;
  currentUserId: string | null;
  postAuthorId: string;
  authorAccentColor: string;
  bestBadgeColor: string;
  highlightedCommentId: string | null;
  protectedThread?: { root: SubmissionDiscussionRow; replies: readonly SubmissionDiscussionRow[] };
  onTargetReady?: (target: React.ComponentRef<typeof View> | null) => void;
  onPressComment?: (commentId: string) => void;
  onToggleLike?: (commentId: string) => void;
  onPressDelete?: (commentId: string) => void;
  onPressReport?: (commentId: string) => void;
  onToggleReplies: (commentId: string) => void;
};

function isBestCommentLikeEligible(
  likeCount: number,
  status: string,
  depth: number,
) {
  return depth === 0 && likeCount >= 5 && status === 'active';
}

function CommentThreadItemBase({
  session,
  preview = false,
  anchorReplyBody = false,
  previewReplyIds = EMPTY_REPLY_IDS,
  commentId,
  repliesExpanded,
  currentUserId,
  postAuthorId,
  authorAccentColor,
  bestBadgeColor,
  highlightedCommentId,
  protectedThread,
  onTargetReady,
  onPressComment,
  onToggleLike,
  onPressDelete,
  onPressReport,
  onToggleReplies,
}: Props) {
  const theme = useTheme();
  const legacy = useCommunityStore(
    s => protectedThread ? EMPTY_COMMENT : s.commentEntitiesById[commentId] ?? EMPTY_COMMENT,
  );
  const replyIds = useCommunityStore(
    s => protectedThread ? EMPTY_REPLY_IDS : s.replyCommentIdsByParentId[commentId] ?? EMPTY_REPLY_IDS,
  );
  const comment = protectedThread?.root ?? legacy;

  const createdAtLabel = useMemo(
    () => (comment ? formatRelativeTimeFromNow(comment.createdAt) : ''),
    [comment],
  );
  const visibleReplyIds = useMemo(
    () =>
      getVisibleReplies(preview ? previewReplyIds : replyIds, repliesExpanded),
    [preview, previewReplyIds, repliesExpanded, replyIds],
  );
  const handleToggleReplies = useCallback(() => {
    onToggleReplies(commentId);
  }, [commentId, onToggleReplies]);
  const handlePressComment = useCallback(() => {
    onPressComment?.(commentId);
  }, [commentId, onPressComment]);

  if (!comment) return null;
  const isPostAuthor = protectedThread ? protectedThread.root.isPostAuthor :
    legacy !== null && isCommentByPostAuthor(legacy.authorId, postAuthorId);
  const isHighlighted = highlightedCommentId === comment.id;

  return (
    <View
      style={[
        styles.commentThreadWrap,
        {
          borderBottomColor: COMMENT_ROOT_DIVIDER_COLOR,
        },
      ]}
    >
      <View
        collapsable={!isHighlighted || anchorReplyBody}
        ref={isHighlighted && !anchorReplyBody ? onTargetReady : undefined}
        style={styles.commentRootContent}
      >
        <View style={styles.commentRow}>
          <Pressable
            accessibilityRole={legacy ? 'button' : undefined}
            accessibilityLabel={legacy ? `댓글 ${comment.authorNickname}에 답글 남기기` : undefined}
            hitSlop={8}
            style={({ pressed }) => [
              styles.commentAvatarTapTarget,
              pressed ? styles.commentTapPressed : null,
            ]}
            onPress={legacy ? handlePressComment : undefined}
          >
            {protectedThread && currentUserId ? <SubmissionDiscussionAvatar owner={currentUserId}
              photo={protectedThread.root.avatar} marker="comment" />
              : <CommunityDiscussionAvatar uri={legacy?.authorAvatarUrl ?? null} />}
          </Pressable>

          <View style={styles.commentBodyWrap}>
            <Pressable
              accessibilityRole={legacy ? 'button' : undefined}
              accessibilityState={{ selected: isHighlighted }}
              accessibilityLabel={legacy ? `댓글 ${comment.authorNickname} 내용에 답글 남기기` : undefined}
              style={({ pressed }) => [
                styles.commentTapContent,
                pressed ? styles.commentTapPressed : null,
              ]}
              onPress={legacy ? handlePressComment : undefined}
            >
              <View style={[styles.commentMetaRow, protectedThread && styles.submissionCommentMeta]}>
                <View style={styles.commentMetaInline}>
                  <AppText
                    preset="caption"
                    style={[
                      styles.commentAuthorText,
                      { color: theme.colors.textPrimary },
                    ]}
                  >
                    {comment.authorNickname}
                  </AppText>
                  {isPostAuthor ? (
                    <View
                      style={[
                        styles.authorBadge,
                        {
                          backgroundColor: 'transparent',
                          borderColor: authorAccentColor,
                        },
                      ]}
                    >
                      <AppText
                        preset="caption"
                        style={[
                          styles.authorBadgeText,
                          { color: authorAccentColor },
                        ]}
                      >
                        글쓴이
                      </AppText>
                    </View>
                  ) : null}
                  {legacy && isBestCommentLikeEligible(
                    legacy.likeCount,
                    legacy.status,
                    legacy.depth,
                  ) ? (
                    <View
                      style={[
                        styles.bestBadge,
                        { backgroundColor: `${bestBadgeColor}12` },
                      ]}
                    >
                      <AppText
                        preset="caption"
                        style={[
                          styles.bestBadgeText,
                          { color: bestBadgeColor },
                        ]}
                      >
                        인기
                      </AppText>
                    </View>
                  ) : null}
                  <AppText
                    preset="caption"
                    style={[
                      styles.commentMetaText,
                      { color: theme.colors.textMuted },
                    ]}
                  >
                    {createdAtLabel}
                  </AppText>
                </View>
              </View>

              <View
                collapsable={!isHighlighted || !anchorReplyBody}
                ref={isHighlighted && anchorReplyBody ? onTargetReady : undefined}
                style={[
                  styles.commentBubble,
                  {
                    backgroundColor: COMMENT_BUBBLE_SURFACES[theme.mode],
                    borderColor: isHighlighted ? PRODUCT_CTA.primary : 'transparent',
                  },
                ]}
              >
                <AppText
                  preset="body"
                  style={[
                    styles.commentContent,
                    {
                      color: theme.colors.textPrimary,
                    },
                  ]}
                >
                  {comment.replyTargetNickname ? (
                    <AppText
                      preset="body"
                      style={[
                        styles.commentMention,
                        { color: authorAccentColor },
                      ]}
                    >
                      {getCommunityReplyTargetMention(
                        comment.replyTargetNickname,
                      )}{' '}
                    </AppText>
                  ) : null}
                  {comment.content}
                </AppText>
              </View>
            </Pressable>

            {legacy && onPressComment && onToggleLike && onPressDelete && onPressReport ? <CommentActionRow
              commentId={legacy.id}
              authorId={legacy.authorId}
              currentUserId={currentUserId}
              isLikedByMe={legacy.isLikedByMe}
              likeCount={legacy.likeCount}
              onPressReply={onPressComment}
              onToggleLike={onToggleLike}
              onPressDelete={onPressDelete}
              onPressReport={onPressReport}
            /> : null}
          </View>
        </View>
      </View>

      {(
        preview
          ? previewReplyIds.length > 0
          : comment.replyCount > 0 || replyIds.length > 0
      ) ? (
        <View style={styles.replyListWrap}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityState={{ expanded: repliesExpanded }}
            accessibilityLabel={`답글 ${comment.replyCount}, ${
              repliesExpanded ? '접기' : '펼치기'
            }`}
            activeOpacity={0.88}
            hitSlop={4}
            style={styles.replySectionHeader}
            onPress={handleToggleReplies}
          >
            <AppText
              preset="caption"
              style={[
                styles.replySectionHeaderText,
                { color: theme.colors.textSecondary },
              ]}
            >
              {getCommunityReplySectionHeaderLabel(comment.replyCount)}
            </AppText>
            <Feather
              name={repliesExpanded ? 'chevron-up' : 'chevron-down'}
              size={15}
              color={theme.colors.textSecondary}
            />
          </TouchableOpacity>
          {session && repliesExpanded && !preview ? (
            <ReplyPageControls
              session={session}
              rootId={commentId}
              edge="before"
            />
          ) : null}
          {repliesExpanded
            ? (protectedThread?.replies.map(reply => reply.id) ?? visibleReplyIds).map((replyId, index) => (
                <React.Fragment key={replyId}>
                  <ReplyCommentItem
                    replyId={replyId}
                    protectedReply={protectedThread?.replies[index]}
                    currentUserId={currentUserId}
                    postAuthorId={postAuthorId}
                    authorAccentColor={authorAccentColor}
                    highlighted={highlightedCommentId === replyId}
                    onTargetReady={onTargetReady}
                    onPressComment={onPressComment}
                    onToggleLike={onToggleLike}
                    onPressDelete={onPressDelete}
                    onPressReport={onPressReport}
                  />
                </React.Fragment>
              ))
            : null}
          {session && repliesExpanded && !preview ? (
            <ReplyPageControls
              session={session}
              rootId={commentId}
              edge="after"
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

export default memo(CommentThreadItemBase);
