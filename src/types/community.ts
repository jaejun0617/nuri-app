// 파일: src/types/community.ts
// 파일 목적:
// - 커뮤니티 도메인의 타입 source of truth를 정의한다.
// 어디서 쓰이는지:
// - community service, communityStore, Community 화면에서 공통으로 사용된다.
// 핵심 역할:
// - Supabase raw row와 UI domain model을 분리해 nullable 안전성과 화면 모델 일관성을 보장한다.
// 수정 시 주의:
// - status/category 집합이 바뀌면 SQL check constraint와 함께 맞춰야 한다.

export type CommunityPostStatus =
  | 'active'
  | 'hidden'
  | 'auto_hidden'
  | 'banned'
  | 'deleted';

export type CommunityPostCategory = 'free' | 'question' | 'info' | 'daily';

/**
 * 사용자에게 노출되는 목록 category 집합이다. `all`은 DB category 값이
 * 아니며, 목록 RPC에서 category 조건을 적용하지 않는다는 뜻으로만 쓴다.
 */
export type CommunityCategory = 'all' | CommunityPostCategory;

export type CommunityListFilter = 'all' | 'popular' | 'notice';
export type CommunityPageSize = 30 | 50 | 100 | 150 | 200;
export const COMMUNITY_PAGE_SIZE_OPTIONS: readonly CommunityPageSize[] = [
  30, 50, 100, 150, 200,
];
export const DEFAULT_COMMUNITY_PAGE_SIZE: CommunityPageSize = 30;
export const COMMUNITY_LIST_CURSOR_VERSION = 4 as const;

type CommunityListCursorCommon = {
  version: typeof COMMUNITY_LIST_CURSOR_VERSION;
  category: CommunityCategory;
  pageSize: CommunityPageSize;
  createdAt: string;
  id: string;
};

export type CommunityAllListCursor = CommunityListCursorCommon & {
  filter: 'all';
  isNotice: boolean;
  noticePublishedAt: string | null;
};

export type CommunityPopularListCursor = CommunityListCursorCommon & {
  filter: 'popular';
  likeCount: number;
};

export type CommunityNoticeListCursor = CommunityListCursorCommon & {
  filter: 'notice';
  category: 'all';
  noticePublishedAt: string | null;
};

export type CommunityListCursor =
  | CommunityAllListCursor
  | CommunityPopularListCursor
  | CommunityNoticeListCursor;

export type CommunityCommentStatus =
  | 'active'
  | 'hidden'
  | 'auto_hidden'
  | 'deleted';
export type CommunityReportReasonCategory =
  | 'spam'
  | 'hate'
  | 'advertising'
  | 'misinformation'
  | 'personal_info'
  | 'other';
export type CommunityReportTargetType = 'post' | 'comment';
export type CommunityContentPolicyTargetField = 'title' | 'content';
export type CommunityContentPolicyMatchSource = 'term' | 'pattern';
export type CommunityMutationErrorCode =
  | 'community_content_policy_violation'
  | 'community_post_rate_limited'
  | 'community_post_duplicate_recent'
  | 'community_post_write_forbidden'
  | 'community_comment_rate_limited'
  | 'community_comment_duplicate_recent'
  | 'community_comment_write_forbidden';
export type CommunityMutationErrorDetail = {
  app_code: CommunityMutationErrorCode;
  target_type?: CommunityReportTargetType | null;
  target_field?: CommunityContentPolicyTargetField | null;
  match_source?: CommunityContentPolicyMatchSource | null;
};

export type CommunityPostViewViewerType = 'user' | 'guest';
export type CommunityPostViewRecordReason =
  | 'counted'
  | 'deduped'
  | 'view_limited'
  | 'self_view'
  | 'post_ineligible'
  | 'missing_guest_session'
  | 'post_not_found';
export type CommunityPostViewRecordResult = {
  counted: boolean;
  viewCount: number;
  viewerType: CommunityPostViewViewerType;
  dedupeWindowStart: string | null;
  reason: CommunityPostViewRecordReason;
};

export type CommunityPostRow = {
  id: string;
  user_id: string;
  pet_id: string | null;
  visibility: 'public' | 'private';
  title?: string | null;
  content: string;
  image_url: string | null;
  image_urls?: string[] | null;
  status: string;
  category: string | null;
  like_count: number | null;
  comment_count: number | null;
  view_count?: number | null;
  is_notice?: boolean | null;
  notice_published_at?: string | null;
  author_snapshot_nickname?: string | null;
  author_snapshot_avatar_url?: string | null;
  pet_snapshot_name?: string | null;
  pet_snapshot_species?: string | null;
  pet_snapshot_breed?: string | null;
  pet_snapshot_age_label?: string | null;
  pet_snapshot_avatar_path?: string | null;
  show_pet_age?: boolean | null;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
};

export type CommunityCommentRow = {
  id: string;
  post_id: string;
  user_id: string;
  parent_comment_id?: string | null;
  reply_to_comment_id?: string | null;
  reply_target_user_id?: string | null;
  depth?: number | null;
  reply_count?: number | null;
  like_count?: number | null;
  content: string;
  status: string;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
};

export type CommunityProfileRow = {
  user_id: string;
  nickname: string | null;
  nickname_confirmed: boolean;
  avatar_url: string | null;
};

export type CommunityPetRow = {
  id: string;
  name: string | null;
  breed: string | null;
  birth_date: string | null;
  profile_image_url: string | null;
  species_group: string | null;
  species_display_name: string | null;
};

export type CommunityPostImageSlot = { path: string; url: string | null };

export type CommunityPost = {
  id: string;
  authorId: string;
  authorNickname: string;
  authorAvatarUrl: string | null;
  petId: string | null;
  petName: string | null;
  petBreed: string | null;
  petSpecies: string | null;
  petAgeLabel: string | null;
  petAvatarUrl: string | null;
  showPetAge: boolean;
  title: string | null;
  content: string;
  imagePath: string | null;
  imageUrl: string | null;
  imagePaths?: string[];
  imageUrls?: string[];
  imageSlots?: CommunityPostImageSlot[];
  hasImage: boolean;
  status: CommunityPostStatus;
  category: CommunityPostCategory | null;
  likeCount: number;
  commentCount: number;
  reportedCommentCount?: number;
  viewCount: number;
  isNotice: boolean;
  noticePublishedAt: string | null;
  isLikedByMe: boolean;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type CommunityComment = {
  id: string;
  postId: string;
  authorId: string;
  authorNickname: string;
  authorAvatarUrl: string | null;
  parentCommentId: string | null;
  replyToCommentId: string | null;
  replyTargetUserId: string | null;
  replyTargetNickname: string | null;
  depth: 0 | 1;
  replyCount: number;
  likeCount: number;
  isLikedByMe: boolean;
  content: string;
  status: CommunityCommentStatus;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type CommunityListStatus =
  | 'idle'
  | 'loading'
  | 'ready'
  | 'refreshing'
  | 'loadingMore'
  | 'error';

export type CommunityBlockedUser = {
  userId: string;
  nickname: string;
  blockedAt: string;
};

export type CommunityDetailStatus =
  | 'idle'
  | 'loading'
  | 'ready'
  | 'error'
  | 'not_found'
  | 'deleted'
  | 'moderated';

export type FetchCommunityPostsParams = {
  query?: string;
  filter?: CommunityListFilter;
  category?: CommunityCategory;
  cursor?: string | null;
  limit?: CommunityPageSize;
};

export type CommunityPollDraft = {
  requestId: string;
  question: string;
  options: string[];
};

export type CreateCommunityPostParams = {
  title: string;
  content: string;
  category: CommunityPostCategory;
  poll?: CommunityPollDraft;
  petId?: string | null;
  imagePath?: string | null;
  imagePaths?: string[];
  authorSnapshot?: {
    nickname: string | null;
    avatarUrl: string | null;
  } | null;
  petSnapshot?: {
    name: string | null;
    species: string | null;
    breed: string | null;
    ageLabel: string | null;
    avatarPath: string | null;
    showPetAge: boolean;
  } | null;
};

export type UpdateCommunityPostParams = {
  title?: string;
  content?: string;
  category?: CommunityPostCategory;
  petId?: string | null;
  imagePath?: string | null;
  imagePaths?: string[];
  petSnapshot?: {
    name: string | null;
    species: string | null;
    breed: string | null;
    ageLabel: string | null;
    avatarPath: string | null;
    showPetAge: boolean;
  } | null;
};

export type CreateCommunityCommentParams = {
  postId: string;
  content: string;
  parentCommentId?: string | null;
  replyToCommentId?: string | null;
};

export type CreateCommunityReportParams = {
  targetType: CommunityReportTargetType;
  targetId: string;
  reasonCategory: CommunityReportReasonCategory;
  reason: string;
};
