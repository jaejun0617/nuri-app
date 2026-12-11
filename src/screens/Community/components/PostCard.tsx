import React, { memo, useCallback, useEffect, useMemo } from 'react';
import { Pressable, View } from 'react-native';
import MaterialCommunityIcons from '../../../components/icons/NuriMaterialIcon';

import AppText from '../../../app/ui/AppText';
import type { CommunityPost } from '../../../types/community';
import {
  getCommunityCategoryLabel,
  getCommunityPostAccessibilityLabel,
  getCommunityPostTitleLineCount,
  COMMUNITY_NOTICE_ICON_NAME,
} from '../communityListPresentation';
import { styles } from './PostCard.styles';
import { COMMUNITY_LIST_COLORS, getCategoryBadgeTone, getCommunityCategoryPalette } from '../communityCategoryPalette';
import { useAuthStore } from '../../../store/authStore';
import {
  communityPostReadKey,
  useCommunityReadStore,
} from '../../../store/communityReadStore';

type Props = {
  post: CommunityPost;
  createdAtLabel: string;
  accentColor: string;
  onPressPost: (postId: string) => void;
  useCategoryBadgeTones?: boolean;
};

function trimText(value: string | null | undefined) {
  return `${value ?? ''}`.trim();
}

function resolvePostTitle(post: CommunityPost) {
  const explicitTitle = trimText(post.title);
  if (explicitTitle) return explicitTitle;

  const firstContentLine = post.content
    .replace(/\r/g, '')
    .split('\n')
    .map(line => line.trim())
    .find(Boolean);

  return firstContentLine || '내용이 없는 게시글';
}

function PostCardBase({ post, createdAtLabel, accentColor, onPressPost, useCategoryBadgeTones }: Props) {
  const viewerId = useAuthStore(s => s.session?.user?.id ?? null);
  const readKey = communityPostReadKey(viewerId, post.id);
  const hasRead = useCommunityReadStore(s => s.readKeys[readKey] === true);
  useEffect(() => {
    useCommunityReadStore.getState().hydratePost(viewerId, post.id);
  }, [post.id, viewerId]);
  const title = useMemo(() => resolvePostTitle(post), [post]);
  const categoryLabel = getCommunityCategoryLabel(post.category);
  const categoryPalette = useCategoryBadgeTones
    ? getCategoryBadgeTone(post.category)
    : getCommunityCategoryPalette(post.category);
  const noticeColor = accentColor;
  const accessibilityLabel = getCommunityPostAccessibilityLabel(
    title,
    post.commentCount,
    post.isNotice,
    post.hasImage,
  );

  const handlePress = useCallback(() => {
    onPressPost(post.id);
  }, [onPressPost, post.id]);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        hasRead ? `읽은 게시글, ${accessibilityLabel}` : accessibilityLabel
      }
      android_ripple={{
        color: post.isNotice ? `${noticeColor}18` : `${accentColor}0D`,
      }}
      style={({ pressed }) => [
        styles.row,
        post.isNotice ? styles.noticeRow : null,
        {
          backgroundColor: pressed
            ? post.isNotice
              ? `${noticeColor}18`
              : `${accentColor}08`
            : post.isNotice
            ? `${noticeColor}08`
            : 'transparent',
          borderColor: post.isNotice ? noticeColor : COMMUNITY_LIST_COLORS.divider,
          borderBottomColor: post.isNotice ? noticeColor : COMMUNITY_LIST_COLORS.divider,
        },
      ]}
      onPress={handlePress}
    >
      <View style={styles.content}>
        <View style={styles.titleRow}>
          {post.isNotice ? (
            <View
              style={[
                styles.noticeBadge,
                {
                  backgroundColor: `${noticeColor}18`,
                  borderColor: `${noticeColor}66`,
                },
              ]}
            >
              <MaterialCommunityIcons
                name={COMMUNITY_NOTICE_ICON_NAME}
                size={13}
                color={noticeColor}
                accessibilityElementsHidden
              />
              <AppText
                preset="caption"
                style={[styles.noticeBadgeText, { color: noticeColor }]}
              >
                공지
              </AppText>
            </View>
          ) : (
            <View
              testID="community-post-category-badge"
              style={[
                styles.categoryBadge,
                { backgroundColor: categoryPalette.subtle },
              ]}
            >
              <AppText
                preset="caption"
                style={[
                  styles.categoryBadgeText,
                  { color: categoryPalette.text },
                ]}
              >
                {categoryLabel}
              </AppText>
            </View>
          )}
          {post.hasImage ? (
            <View
              testID="community-post-image-indicator"
              style={styles.imageTypeIcon}
            >
              <MaterialCommunityIcons
                name="image-outline"
                size={15}
                color="#566271"
                accessibilityElementsHidden
              />
            </View>
          ) : null}
          <AppText
            testID="community-post-title"
            preset="body"
            numberOfLines={getCommunityPostTitleLineCount(post.isNotice)}
            style={[
              styles.title,
              { color: hasRead ? COMMUNITY_LIST_COLORS.readTitle : COMMUNITY_LIST_COLORS.title },
            ]}
          >
            {title}
          </AppText>
        </View>

        <View style={styles.metaRow}>
          <View style={styles.metaByline}>
            <AppText preset="caption" numberOfLines={1} style={[styles.metaText, styles.metaAuthor]}>
              {post.authorNickname}
            </AppText>
            <AppText testID="community-post-created-at" preset="caption" style={styles.metaText}>
              {createdAtLabel}
            </AppText>
          </View>
          <AppText preset="caption" style={styles.metaText}>
            {`조회 ${post.viewCount.toLocaleString()}  |  추천 ${post.likeCount.toLocaleString()}`}
          </AppText>
        </View>
      </View>

      <View
        style={[
          styles.commentRail,
          {
            backgroundColor: post.isNotice ? `${noticeColor}0D` : COMMUNITY_LIST_COLORS.railFill,
            borderLeftColor: COMMUNITY_LIST_COLORS.divider,
          },
        ]}
      >
        <AppText
          preset="body"
          testID="community-post-comment-count"
          style={[styles.commentCount, { color: COMMUNITY_LIST_COLORS.secondary }]}
        >
          {post.commentCount.toLocaleString()}
        </AppText>
      </View>
    </Pressable>
  );
}

const areEqual = (prev: Props, next: Props) =>
  prev.post.id === next.post.id &&
  prev.post.authorNickname === next.post.authorNickname &&
  prev.post.category === next.post.category &&
  prev.post.isNotice === next.post.isNotice &&
  prev.post.noticePublishedAt === next.post.noticePublishedAt &&
  prev.post.title === next.post.title &&
  prev.post.content === next.post.content &&
  prev.post.hasImage === next.post.hasImage &&
  prev.post.viewCount === next.post.viewCount &&
  prev.post.likeCount === next.post.likeCount &&
  prev.post.commentCount === next.post.commentCount &&
  prev.post.createdAt === next.post.createdAt &&
  prev.createdAtLabel === next.createdAtLabel &&
  prev.accentColor === next.accentColor &&
  prev.useCategoryBadgeTones === next.useCategoryBadgeTones &&
  prev.onPressPost === next.onPressPost;

export default memo(PostCardBase, areEqual);
