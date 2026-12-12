import React, { memo, useCallback, useMemo } from 'react';
import { Pressable, View } from 'react-native';
import { useTheme } from 'styled-components/native';

import AppText from '../../../app/ui/AppText';
import { PRODUCT_CTA } from '../../../app/theme/tokens/productAccent';
import { useCommunityStore } from '../../../store/communityStore';
import type { SubmissionDiscussionRow } from '../../../services/community/submissionDiscussion';
import { formatRelativeTimeFromNow } from '../../../utils/date';
import {
  getCommunityReplyTargetMention,
  isCommentByPostAuthor,
} from '../utils/commentHelpers';
import {
  COMMENT_BUBBLE_SURFACES,
  styles,
} from '../CommunityDetailScreen.styles';
import CommentActionRow from './CommentActionRow';
import CommunityDiscussionAvatar, { SubmissionDiscussionAvatar } from './CommunityDiscussionAvatar';

const EMPTY_REPLY = null;

type Props = {
  replyId: string;
  currentUserId: string | null;
  postAuthorId: string;
  authorAccentColor: string;
  highlighted: boolean;
  protectedReply?: SubmissionDiscussionRow;
  onTargetReady?: (target: React.ComponentRef<typeof View> | null) => void;
  onPressComment?: (commentId: string) => void;
  onToggleLike?: (commentId: string) => void;
  onPressDelete?: (commentId: string) => void;
  onPressReport?: (commentId: string) => void;
};

function ReplyCommentItemBase({
  replyId,
  currentUserId,
  postAuthorId,
  authorAccentColor,
  highlighted,
  protectedReply,
  onTargetReady,
  onPressComment,
  onToggleLike,
  onPressDelete,
  onPressReport,
}: Props) {
  const theme = useTheme();
  const legacy = useCommunityStore(
    s => protectedReply ? EMPTY_REPLY : s.commentEntitiesById[replyId] ?? EMPTY_REPLY,
  );
  const reply = protectedReply ?? legacy;

  const createdAtLabel = useMemo(
    () => (reply ? formatRelativeTimeFromNow(reply.createdAt) : ''),
    [reply],
  );
  const handlePressComment = useCallback(() => {
    onPressComment?.(replyId);
  }, [onPressComment, replyId]);

  if (!reply) return null;
  const isPostAuthor = protectedReply ? protectedReply.isPostAuthor :
    legacy !== null && isCommentByPostAuthor(legacy.authorId, postAuthorId);

  return (
    <React.Fragment>
      <View
        collapsable={!highlighted}
        ref={highlighted ? onTargetReady : undefined}
        style={[styles.replyRow, { backgroundColor: 'transparent' }]}
      >
        <Pressable
          accessibilityRole={legacy ? 'button' : undefined}
          accessibilityLabel={legacy ? `답글 ${reply.authorNickname}에 답글 남기기` : undefined}
          hitSlop={8}
          style={({ pressed }) => [
            styles.replyMarkerTapTarget,
            protectedReply ? styles.submissionAvatarTapTarget : null,
            pressed ? styles.commentTapPressed : null,
          ]}
          onPress={legacy ? handlePressComment : undefined}
        >
          {protectedReply && currentUserId ? <SubmissionDiscussionAvatar owner={currentUserId}
            photo={protectedReply.avatar} marker="reply" />
            : <CommunityDiscussionAvatar uri={legacy?.authorAvatarUrl ?? null} />}
        </Pressable>
        <View style={styles.replyContentWrap}>
          <Pressable
            accessibilityRole={legacy ? 'button' : undefined}
            accessibilityState={{ selected: highlighted }}
            accessibilityLabel={legacy ? `답글 ${reply.authorNickname} 내용에 직접 답글 남기기` : undefined}
            style={({ pressed }) => [
              styles.replyTapContent,
              pressed ? styles.commentTapPressed : null,
            ]}
            onPress={legacy ? handlePressComment : undefined}
          >
            <View style={[styles.replyMetaRow, protectedReply && styles.submissionAuthorMeta]}>
              <AppText
                preset="caption"
                style={[
                  styles.replyAuthorText,
                  { color: theme.colors.textPrimary },
                ]}
              >
                {reply.authorNickname}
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
              <AppText
                preset="caption"
                style={[
                  styles.replyMetaText,
                  { color: theme.colors.textMuted },
                ]}
              >
                {createdAtLabel}
              </AppText>
            </View>
            <View
              style={[
                styles.replyBubble,
                {
                  backgroundColor: COMMENT_BUBBLE_SURFACES[theme.mode],
                  borderColor: highlighted ? PRODUCT_CTA.primary : 'transparent',
                },
              ]}
            >
              <AppText
                preset="body"
                style={[
                  styles.replyContent,
                  {
                    color: theme.colors.textPrimary,
                  },
                ]}
              >
                {reply.replyTargetNickname ? (
                  <AppText
                    preset="body"
                    style={[styles.replyMention, { color: authorAccentColor }]}
                  >
                    {getCommunityReplyTargetMention(reply.replyTargetNickname)}{' '}
                  </AppText>
                ) : null}
                {reply.content}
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
            rowStyle={styles.replyActionRow}
          /> : null}
        </View>
      </View>
    </React.Fragment>
  );
}

export default memo(ReplyCommentItemBase);
