// 파일: src/services/supabase/community.ts
// 파일 목적:
// - 커뮤니티 도메인의 읽기 중심 Supabase 조회를 담당한다.
// 어디서 쓰이는지:
// - communityStore와 Community 목록/상세 화면에서 사용된다.
// 핵심 역할:
// - posts/comments raw row를 화면용 domain model로 정규화한다.
// - cursor 기반 페이지네이션과 댓글 조회를 제공한다.
// 수정 시 주의:
// - profiles는 posts에 직접 FK가 없으므로 별도 조회 후 매핑해야 한다.
// - 목록 fetch에서 signed URL 생성을 남발하면 스크롤 성능이 흔들릴 수 있으므로 상세 1건만 해석한다.

import type {
  CommunityComment,
  CommunityCommentRow,
  CommunityCommentStatus,
  CommunityCategory,
  CommunityListFilter,
  CommunityListCursor,
  CommunityPageSize,
  CommunityPetRow,
  CommunityPost,
  CommunityPostCategory,
  CommunityPostRow,
  CommunityPostStatus,
  CommunityPostViewRecordReason,
  CommunityPostViewRecordResult,
  CommunityPostViewViewerType,
  CommunityProfileRow,
  CreateCommunityCommentParams,
  CreateCommunityPostParams,
  CreateCommunityReportParams,
  FetchCommunityPostsParams,
  UpdateCommunityPostParams,
} from '../../types/community';
import { COMMUNITY_LIST_CURSOR_VERSION } from '../../types/community';
import { getErrorMessage, getStableAppErrorCode } from '../app/errors';
import { awardUserActivityXp } from '../activity/xpProgress';
import { getCommunityGuestSessionId } from '../community/guestSession';
import { normalizeCommunitySearchQuery } from '../community/search';
import { formatPetAgeLabelFromBirthDate } from '../pets/age';
import { supabase } from './client';
import { toPublicPetAvatarUrl } from './pets';

const COMMUNITY_PAGE_SIZE: CommunityPageSize = 30;
const UNKNOWN_COMMUNITY_AUTHOR_NICKNAME = '알 수 없는 사용자';
const COMMUNITY_REPORT_RATE_LIMIT_MESSAGE =
  '신고는 10분에 5건, 하루에 20건까지 접수할 수 있어요.';
const COMMUNITY_POST_SELECT_LEGACY =
  'id, user_id, pet_id, visibility, content, image_url, status, category, like_count, comment_count, view_count, is_notice, notice_published_at, deleted_at, created_at, updated_at';
const COMMUNITY_POST_SELECT_TITLE =
  'id, user_id, pet_id, visibility, title, content, image_url, status, category, like_count, comment_count, view_count, is_notice, notice_published_at, deleted_at, created_at, updated_at';
const COMMUNITY_POST_SELECT_SNAPSHOT = `${COMMUNITY_POST_SELECT_TITLE}, image_urls, author_snapshot_nickname, author_snapshot_avatar_url, pet_snapshot_name, pet_snapshot_species, pet_snapshot_breed, pet_snapshot_age_label, pet_snapshot_avatar_path, show_pet_age`;
const COMMUNITY_COMMENT_SELECT =
  'id, post_id, user_id, parent_comment_id, depth, reply_count, like_count, reply_to_comment_id, reply_target_user_id, content, status, deleted_at, created_at, updated_at';

export type CommunityDetailReadErrorCode =
  | 'RETRYABLE_ERROR'
  | 'MALFORMED_RESPONSE';

export class CommunityDetailReadError extends Error {
  readonly code: CommunityDetailReadErrorCode;

  constructor(code: CommunityDetailReadErrorCode) {
    super(code);
    this.name = 'CommunityDetailReadError';
    this.code = code;
  }
}

export type CommunityCommentDeleteErrorCode =
  | 'community_comment_delete_forbidden'
  | 'community_comment_delete_failed';

export class CommunityCommentDeleteError extends Error {
  readonly code: CommunityCommentDeleteErrorCode;

  constructor(code: CommunityCommentDeleteErrorCode) {
    super(
      code === 'community_comment_delete_forbidden'
        ? '이 댓글을 삭제할 권한이 없어요.'
        : '댓글을 삭제하지 못했어요. 잠시 후 다시 시도해 주세요.',
    );
    this.name = 'CommunityCommentDeleteError';
    this.code = code;
  }
}

function isCommunityCommentDeleteForbidden(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const record = error as Record<string, unknown>;
  const code = record.code;
  const message = record.message;
  return (
    code === '42501' &&
    typeof message === 'string' &&
    message.includes('community_comment_delete_forbidden')
  );
}

type CommunityPostViewRecordRow = {
  counted?: boolean | null;
  view_count?: number | null;
  viewer_type?: string | null;
  dedupe_window_start?: string | null;
  reason?: string | null;
};

type CommunityAuthorSnapshot = {
  nickname: string | null;
  avatarUrl: string | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isCommunityListFilter(value: unknown): value is CommunityListFilter {
  return value === 'all' || value === 'popular' || value === 'notice';
}

function isCommunityCategory(value: unknown): value is CommunityCategory {
  return (
    value === 'all' ||
    value === 'question' ||
    value === 'info' ||
    value === 'daily' ||
    value === 'free'
  );
}

function isCommunityPageSize(value: unknown): value is CommunityPageSize {
  return (
    value === 30 ||
    value === 50 ||
    value === 100 ||
    value === 150 ||
    value === 200
  );
}

function isNullableTimestamp(value: unknown): value is string | null {
  return value === null || (typeof value === 'string' && value.length > 0);
}

function hasOnlyCursorKeys(
  value: Record<string, unknown>,
  keys: readonly string[],
) {
  const allowedKeys = new Set(keys);
  return Object.keys(value).every(key => allowedKeys.has(key));
}

function isCommunityListCursor(value: unknown): value is CommunityListCursor {
  if (!isRecord(value) || Array.isArray(value)) return false;
  if (
    value.version !== COMMUNITY_LIST_CURSOR_VERSION ||
    !isCommunityListFilter(value.filter) ||
    !isCommunityCategory(value.category) ||
    !isCommunityPageSize(value.pageSize) ||
    typeof value.createdAt !== 'string' ||
    value.createdAt.length === 0 ||
    typeof value.id !== 'string' ||
    value.id.length === 0
  ) {
    return false;
  }

  const commonKeys = [
    'version',
    'filter',
    'category',
    'pageSize',
    'createdAt',
    'id',
  ] as const;

  if (value.filter === 'popular') {
    return (
      hasOnlyCursorKeys(value, [...commonKeys, 'likeCount']) &&
      typeof value.likeCount === 'number' &&
      Number.isInteger(value.likeCount)
    );
  }

  if (value.filter === 'notice') {
    return (
      value.category === 'all' &&
      hasOnlyCursorKeys(value, [...commonKeys, 'noticePublishedAt']) &&
      isNullableTimestamp(value.noticePublishedAt)
    );
  }

  return (
    hasOnlyCursorKeys(value, [
      ...commonKeys,
      'isNotice',
      'noticePublishedAt',
    ]) &&
    typeof value.isNotice === 'boolean' &&
    isNullableTimestamp(value.noticePublishedAt)
  );
}

function parseCommunityListCursor(value: unknown): CommunityListCursor {
  if (!isRecord(value) || Array.isArray(value)) {
    throw new Error('community_cursor_invalid');
  }
  if (value.version !== COMMUNITY_LIST_CURSOR_VERSION) {
    throw new Error('community_cursor_version_unsupported');
  }
  if (!isCommunityListCursor(value)) {
    throw new Error('community_cursor_invalid');
  }
  return value;
}

function isCommunityPostStatus(value: unknown): value is CommunityPostStatus {
  return (
    value === 'active' ||
    value === 'hidden' ||
    value === 'auto_hidden' ||
    value === 'banned' ||
    value === 'deleted'
  );
}

function isCommunityCommentStatus(
  value: unknown,
): value is CommunityCommentStatus {
  return (
    value === 'active' ||
    value === 'hidden' ||
    value === 'auto_hidden' ||
    value === 'deleted'
  );
}

function isCommunityPostCategory(
  value: unknown,
): value is CommunityPostCategory {
  return (
    value === 'free' ||
    value === 'question' ||
    value === 'info' ||
    value === 'daily'
  );
}

function isCommunityPostRow(value: unknown): value is CommunityPostRow {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.user_id === 'string' &&
    typeof value.content === 'string' &&
    typeof value.created_at === 'string' &&
    typeof value.updated_at === 'string'
  );
}

export function isCommunityCommentRow(value: unknown): value is CommunityCommentRow {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.post_id === 'string' &&
    typeof value.user_id === 'string' &&
    typeof value.content === 'string' &&
    typeof value.created_at === 'string' &&
    typeof value.updated_at === 'string' &&
    (value.reply_to_comment_id === undefined ||
      typeof value.reply_to_comment_id === 'string' ||
      value.reply_to_comment_id === null) &&
    (value.reply_target_user_id === undefined ||
      typeof value.reply_target_user_id === 'string' ||
      value.reply_target_user_id === null)
  );
}

function toCommentDepth(value: unknown): 0 | 1 {
  return value === 1 ? 1 : 0;
}

function isCommunityProfileRow(value: unknown): value is CommunityProfileRow {
  return (
    isRecord(value) &&
    typeof value.user_id === 'string' &&
    (typeof value.nickname === 'string' || value.nickname === null) &&
    typeof value.nickname_confirmed === 'boolean' &&
    (typeof value.avatar_url === 'string' || value.avatar_url === null)
  );
}

function isCommunityPetRow(value: unknown): value is CommunityPetRow {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    (typeof value.name === 'string' || value.name === null) &&
    (typeof value.breed === 'string' || value.breed === null) &&
    (typeof value.birth_date === 'string' || value.birth_date === null) &&
    (typeof value.profile_image_url === 'string' ||
      value.profile_image_url === null) &&
    (typeof value.species_group === 'string' || value.species_group === null) &&
    (typeof value.species_display_name === 'string' ||
      value.species_display_name === null)
  );
}

function toCommunityPostRows(data: unknown): CommunityPostRow[] {
  if (!Array.isArray(data)) return [];
  return data.filter(isCommunityPostRow);
}

function toCommunityCommentRows(data: unknown): CommunityCommentRow[] {
  if (!Array.isArray(data)) return [];
  return data.filter(isCommunityCommentRow);
}

function toCommunityProfileRows(data: unknown): CommunityProfileRow[] {
  if (!Array.isArray(data)) return [];
  return data.filter(isCommunityProfileRow);
}

function toCommunityPetRows(data: unknown): CommunityPetRow[] {
  if (!Array.isArray(data)) return [];
  return data.filter(isCommunityPetRow);
}

function normalizePostStatus(value: string): CommunityPostStatus {
  return isCommunityPostStatus(value) ? value : 'active';
}

function normalizeCommentStatus(value: string): CommunityCommentStatus {
  return isCommunityCommentStatus(value) ? value : 'active';
}

function normalizeCategory(value: string | null): CommunityPostCategory | null {
  return isCommunityPostCategory(value) ? value : null;
}

function normalizeCountValue(value: unknown) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.max(Math.trunc(value), 0);
  }
  if (typeof value === 'string') {
    const parsed = Number.parseInt(value, 10);
    if (Number.isFinite(parsed)) {
      return Math.max(parsed, 0);
    }
  }
  return 0;
}

function normalizeCommunityPostViewViewerType(
  value: unknown,
): CommunityPostViewViewerType {
  return value === 'guest' ? 'guest' : 'user';
}

function normalizeCommunityPostViewReason(
  value: unknown,
): CommunityPostViewRecordReason {
  switch (value) {
    case 'counted':
    case 'deduped':
    case 'view_limited':
    case 'self_view':
    case 'post_ineligible':
    case 'missing_guest_session':
    case 'post_not_found':
      return value;
    default:
      return 'deduped';
  }
}

function normalizeCommunityPostViewRecordResult(
  value: unknown,
): CommunityPostViewRecordResult {
  const row =
    isRecord(value) && !Array.isArray(value)
      ? (value as CommunityPostViewRecordRow)
      : null;

  return {
    counted: row?.counted === true,
    viewCount: normalizeCountValue(row?.view_count),
    viewerType: normalizeCommunityPostViewViewerType(row?.viewer_type),
    dedupeWindowStart:
      typeof row?.dedupe_window_start === 'string'
        ? row.dedupe_window_start
        : null,
    reason: normalizeCommunityPostViewReason(row?.reason),
  };
}

function looksLikeRemoteUrl(value: string | null | undefined) {
  const raw = `${value ?? ''}`.trim();
  return raw.startsWith('https://') || raw.startsWith('http://');
}

function getConfirmedProfileNickname(
  profile: CommunityProfileRow | null,
): string | null {
  // OAuth provider metadata may seed profiles.nickname, but public community
  // identity must use only the nickname that the user confirmed in NURI.
  if (!profile?.nickname_confirmed) return null;
  return profile.nickname?.trim() || null;
}

function getSnapshotAuthorNickname(row: CommunityPostRow): string | null {
  return row.author_snapshot_nickname?.trim() || null;
}

function normalizeImagePaths(row: CommunityPostRow): string[] {
  const rawPaths = Array.isArray(row.image_urls)
    ? row.image_urls
    : row.image_url
    ? [row.image_url]
    : [];

  return rawPaths
    .map(path => `${path ?? ''}`.trim())
    .filter(path => path.length > 0);
}

function normalizePost(
  row: CommunityPostRow,
  profilesByUserId: Map<string, CommunityProfileRow>,
  petsById: Map<string, CommunityPetRow>,
  likedPostIds: Set<string>,
  resolvedImageUrls?: Array<string | null>,
): CommunityPost {
  const profile = profilesByUserId.get(row.user_id) ?? null;
  const pet = row.pet_id ? petsById.get(row.pet_id) ?? null : null;
  const normalizedStatus = normalizePostStatus(row.status);
  const canExposeImages =
    normalizedStatus === 'active' && row.deleted_at === null;
  const imagePaths = normalizeImagePaths(row);
  const rawImage = imagePaths[0] ?? `${row.image_url ?? ''}`.trim();
  const inlineRemoteImageUrls = imagePaths.filter(path =>
    looksLikeRemoteUrl(path),
  );
  const inlineRemoteImageUrl = inlineRemoteImageUrls[0] ?? null;
  const snapshotAuthorNickname = getSnapshotAuthorNickname(row);
  const snapshotName = `${row.pet_snapshot_name ?? ''}`.trim() || null;
  const snapshotSpecies = `${row.pet_snapshot_species ?? ''}`.trim() || null;
  const snapshotBreed = `${row.pet_snapshot_breed ?? ''}`.trim() || null;
  const snapshotAgeLabel = `${row.pet_snapshot_age_label ?? ''}`.trim() || null;
  const snapshotAvatarPath =
    `${row.pet_snapshot_avatar_path ?? ''}`.trim() || null;
  const showPetAge = row.show_pet_age !== false;
  const liveAvatarUrl = toPublicPetAvatarUrl(
    pet?.profile_image_url?.replace(/^\/+/, '') ?? null,
  );
  const snapshotAvatarUrl = toPublicPetAvatarUrl(snapshotAvatarPath);

  return {
    id: row.id,
    authorId: row.user_id,
    authorNickname:
      snapshotAuthorNickname ??
      getConfirmedProfileNickname(profile) ??
      '알 수 없는 사용자',
    // NURI does not yet expose user avatar editing, so provider avatar_url is
    // intentionally not surfaced on public community cards in V1.0.
    authorAvatarUrl: null,
    petId: row.pet_id ?? null,
    petName: snapshotName ?? pet?.name?.trim() ?? null,
    petBreed: snapshotBreed ?? pet?.breed?.trim() ?? null,
    petSpecies:
      snapshotSpecies ??
      pet?.species_display_name?.trim() ??
      pet?.species_group?.trim() ??
      null,
    petAgeLabel: showPetAge
      ? snapshotAgeLabel ??
        formatPetAgeLabelFromBirthDate(pet?.birth_date ?? null)
      : null,
    petAvatarUrl: snapshotAvatarUrl ?? liveAvatarUrl,
    showPetAge,
    title: `${row.title ?? ''}`.trim() || null,
    content: row.content,
    imagePath: rawImage || null,
    imageUrl: canExposeImages
      ? resolvedImageUrls
        ? resolvedImageUrls[0] ?? null
        : inlineRemoteImageUrl
      : null,
    imagePaths,
    imageSlots: canExposeImages && resolvedImageUrls
      ? imagePaths.map((path, index) => ({
          path,
          url: resolvedImageUrls[index] ?? null,
        }))
      : undefined,
    imageUrls: canExposeImages
      ? resolvedImageUrls
        ? resolvedImageUrls.filter(
            (value): value is string =>
              typeof value === 'string' && value.length > 0,
          )
        : inlineRemoteImageUrls
      : [],
    hasImage: canExposeImages && rawImage.length > 0,
    status: normalizedStatus,
    category: normalizeCategory(row.category),
    // The list RPC and posts projection own the server-maintained count.
    // Do not reconstruct it from client-visible likes rows.
    likeCount: normalizeCountValue(row.like_count),
    commentCount: normalizeCountValue(row.comment_count),
    reportedCommentCount: typeof row.comment_count === 'number' &&
      Number.isSafeInteger(row.comment_count) && row.comment_count >= 0
      ? row.comment_count
      : undefined,
    viewCount: normalizeCountValue(row.view_count),
    isNotice: row.is_notice === true,
    noticePublishedAt: row.notice_published_at ?? null,
    isLikedByMe: likedPostIds.has(row.id),
    deletedAt: row.deleted_at ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function normalizeComment(
  row: CommunityCommentRow,
  authorNickname: string | null,
  profilesByUserId: Map<string, CommunityProfileRow>,
  authorSnapshotsByUserId: Map<string, CommunityAuthorSnapshot>,
  likedCommentIds: Set<string>,
  likeCountsByCommentId: Map<string, number>,
): CommunityComment {
  const replyTargetProfile = row.reply_target_user_id
    ? profilesByUserId.get(row.reply_target_user_id) ?? null
    : null;
  const replyTargetSnapshot = row.reply_target_user_id
    ? authorSnapshotsByUserId.get(row.reply_target_user_id) ?? null
    : null;
  const replyTargetNickname =
    getConfirmedProfileNickname(replyTargetProfile) ??
    replyTargetSnapshot?.nickname ??
    null;
  return {
    id: row.id,
    postId: row.post_id,
    authorId: row.user_id,
    authorNickname: authorNickname ?? UNKNOWN_COMMUNITY_AUTHOR_NICKNAME,
    // Keep provider avatar_url out of comment identity until user-owned avatar
    // editing becomes a first-class profile feature.
    authorAvatarUrl: null,
    parentCommentId: row.parent_comment_id ?? null,
    replyToCommentId: row.reply_to_comment_id ?? null,
    replyTargetUserId: row.reply_target_user_id ?? null,
    replyTargetNickname,
    depth: toCommentDepth(row.depth),
    replyCount:
      typeof row.reply_count === 'number' ? Math.max(row.reply_count, 0) : 0,
    likeCount:
      likeCountsByCommentId.get(row.id) ??
      (typeof row.like_count === 'number' ? Math.max(row.like_count, 0) : 0),
    isLikedByMe: likedCommentIds.has(row.id),
    content: row.content,
    status: normalizeCommentStatus(row.status),
    deletedAt: row.deleted_at ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function fetchCommentAuthorNicknames(commentIds: string[]) {
  const ids = [...new Set(commentIds)];
  const names = new Map<string, string>();
  for (let offset = 0; offset < ids.length; offset += 100) {
    const batch = ids.slice(offset, offset + 100);
    const { data, error } = await supabase.rpc(
      'community_get_comment_author_nicknames_v1',
      { p_comment_ids: batch },
    );
    if (error) throw error;
    if (!Array.isArray(data))
      throw new CommunityDetailReadError('MALFORMED_RESPONSE');
    for (const row of data) {
      if (
        !isRecord(row) ||
        typeof row.comment_id !== 'string' ||
        !batch.includes(row.comment_id) ||
        typeof row.nickname !== 'string'
      ) continue;
      const nickname = row.nickname.trim();
      if (nickname) names.set(row.comment_id, nickname);
    }
  }
  return names;
}

async function fetchProfilesByUserIds(userIds: string[]) {
  const ids = Array.from(new Set(userIds.filter(Boolean)));
  if (ids.length === 0) return new Map<string, CommunityProfileRow>();

  const { data, error } = await supabase
    .from('profiles')
    .select('user_id, nickname, nickname_confirmed, avatar_url')
    .in('user_id', ids);

  if (error) throw error;

  return new Map(
    toCommunityProfileRows(data).map(row => [row.user_id, row] as const),
  );
}

async function fetchPublicPostAuthorSnapshotsByUserIds(userIds: string[]) {
  const ids = Array.from(new Set(userIds.filter(Boolean)));
  if (ids.length === 0) return new Map<string, CommunityAuthorSnapshot>();

  const { data, error } = await supabase
    .from('posts')
    .select(
      'id, user_id, author_snapshot_nickname, author_snapshot_avatar_url, created_at',
    )
    .in('user_id', ids)
    .eq('visibility', 'public')
    .eq('status', 'active')
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false });

  if (error) throw error;

  const snapshotsByUserId = new Map<string, CommunityAuthorSnapshot>();

  (Array.isArray(data) ? data : []).forEach(item => {
    if (!isRecord(item) || typeof item.user_id !== 'string') return;
    if (snapshotsByUserId.has(item.user_id)) return;

    const nickname =
      typeof item.author_snapshot_nickname === 'string'
        ? item.author_snapshot_nickname.trim() || null
        : null;
    const avatarUrl = null;

    if (!nickname && !avatarUrl) return;
    snapshotsByUserId.set(item.user_id, { nickname, avatarUrl });
  });

  return snapshotsByUserId;
}

async function fetchPetsByIds(petIds: string[]) {
  const ids = Array.from(new Set(petIds.filter(Boolean)));
  if (ids.length === 0) return new Map<string, CommunityPetRow>();

  const { data, error } = await supabase
    .from('pets')
    .select(
      'id, name, breed, birth_date, profile_image_url, species_group, species_display_name',
    )
    .in('id', ids);

  if (error) throw error;

  return new Map(toCommunityPetRows(data).map(row => [row.id, row] as const));
}

async function resolveCommunityImageUrl(imagePath: string | null) {
  const raw = `${imagePath ?? ''}`.trim();
  if (!raw) return null;
  if (looksLikeRemoteUrl(raw)) return raw;

  try {
    const { data, error } = await supabase.storage
      .from('community-images')
      .createSignedUrl(raw, 60 * 60);
    return error ? null : data?.signedUrl ?? null;
  } catch {
    return null;
  }
}

async function getCommunityCurrentUserId() {
  const { data } = await supabase.auth.getSession();
  return data.session?.user?.id ?? null;
}

async function measureCommunityListStage<T>(task: () => Promise<T>) {
  const startedAt = Date.now();
  const value = await task();
  return {
    value,
    elapsedMs: Date.now() - startedAt,
  };
}

async function fetchLikeMetaForPosts(
  postIds: string[],
  currentUserId: string | null,
): Promise<Set<string>> {
  const ids = Array.from(new Set(postIds.filter(Boolean)));
  if (ids.length === 0 || !currentUserId) return new Set<string>();

  const { data, error } = await supabase
    .from('likes')
    .select('post_id')
    .in('post_id', ids)
    .eq('user_id', currentUserId);

  if (error) throw error;

  const likedPostIds = new Set<string>();

  (Array.isArray(data) ? data : []).forEach(item => {
    if (!isRecord(item) || typeof item.post_id !== 'string') return;
    likedPostIds.add(item.post_id);
  });

  return likedPostIds;
}

async function fetchLikeMetaForComments(
  commentIds: string[],
  currentUserId: string | null,
): Promise<{
  likedCommentIds: Set<string>;
  likeCountsByCommentId: Map<string, number>;
}> {
  const ids = Array.from(new Set(commentIds.filter(Boolean)));
  if (ids.length === 0) {
    return {
      likedCommentIds: new Set<string>(),
      likeCountsByCommentId: new Map<string, number>(),
    };
  }

  const { data, error } = await supabase
    .from('comment_likes')
    .select('comment_id, user_id')
    .in('comment_id', ids);

  if (error) {
    const code = `${error.code ?? ''}`.toUpperCase();
    const message = `${error.message ?? ''}`.toLowerCase();
    if (
      code === '42P01' ||
      code === 'PGRST205' ||
      message.includes('comment_likes')
    ) {
      return {
        likedCommentIds: new Set<string>(),
        likeCountsByCommentId: new Map<string, number>(),
      };
    }
    throw error;
  }

  const likeCountsByCommentId = new Map<string, number>();
  const likedCommentIds = new Set<string>();

  (Array.isArray(data) ? data : []).forEach(item => {
    if (!isRecord(item) || typeof item.comment_id !== 'string') return;
    likeCountsByCommentId.set(
      item.comment_id,
      (likeCountsByCommentId.get(item.comment_id) ?? 0) + 1,
    );

    if (currentUserId && item.user_id === currentUserId) {
      likedCommentIds.add(item.comment_id);
    }
  });

  return { likedCommentIds, likeCountsByCommentId };
}

export function decodeCommunityListCursor(
  cursor: string | null | undefined,
): CommunityListCursor | null {
  const raw = `${cursor ?? ''}`.trim();
  if (!raw) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('community_cursor_invalid');
  }

  return parseCommunityListCursor(parsed);
}

export function encodeCommunityListCursor(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  return JSON.stringify(parseCommunityListCursor(value));
}

export type CommunityListCursorErrorCode =
  | 'community_cursor_invalid'
  | 'community_cursor_version_unsupported';

export type CommunityListErrorCode =
  | CommunityListCursorErrorCode
  | 'community_notice_category_unsupported';

export function getCommunityListErrorCode(
  error: unknown,
): CommunityListErrorCode | null {
  const stableCode = getStableAppErrorCode(error);
  if (
    stableCode === 'community_cursor_invalid' ||
    stableCode === 'community_cursor_version_unsupported' ||
    stableCode === 'community_notice_category_unsupported'
  ) {
    return stableCode;
  }

  const message = getErrorMessage(error);
  if (message.includes('community_cursor_invalid')) {
    return 'community_cursor_invalid';
  }
  if (message.includes('community_cursor_version_unsupported')) {
    return 'community_cursor_version_unsupported';
  }
  if (message.includes('community_notice_category_unsupported')) {
    return 'community_notice_category_unsupported';
  }
  return null;
}

export function getCommunityListCursorErrorCode(
  error: unknown,
): CommunityListCursorErrorCode | null {
  const code = getCommunityListErrorCode(error);
  return code === 'community_cursor_invalid' ||
    code === 'community_cursor_version_unsupported'
    ? code
    : null;
}

export function getCommunityListErrorMessage(error: unknown): string {
  switch (getCommunityListErrorCode(error)) {
    case 'community_cursor_invalid':
      return '목록 페이지 정보가 만료되어 첫 페이지부터 다시 불러왔어요.';
    case 'community_cursor_version_unsupported':
      return '목록 페이지 정보가 변경되었어요. 첫 페이지부터 다시 시도해 주세요.';
    case 'community_notice_category_unsupported':
      return '공지 목록에서는 카테고리를 선택할 수 없어요.';
    default:
      return getErrorMessage(error);
  }
}

function isMissingSnapshotColumnsError(error: unknown) {
  if (!isRecord(error)) return false;
  const message = `${error.message ?? ''}`.toLowerCase();
  const code = `${error.code ?? ''}`.toUpperCase();
  return (
    code === '42703' ||
    code === 'PGRST204' ||
    message.includes('title') ||
    message.includes('author_snapshot_') ||
    message.includes('pet_snapshot_') ||
    message.includes('show_pet_age')
  );
}

function isMissingCommentColumnsError(error: unknown) {
  if (!isRecord(error)) return false;
  const message = `${error.message ?? ''}`.toLowerCase();
  const code = `${error.code ?? ''}`.toUpperCase();
  return (
    code === '42703' ||
    code === 'PGRST204' ||
    message.includes('parent_comment_id') ||
    message.includes('reply_count') ||
    message.includes('like_count') ||
    message.includes('updated_at') ||
    message.includes('deleted_at') ||
    message.includes('comment_likes') ||
    message.includes('depth') ||
    message.includes('reply_to_comment_id') ||
    message.includes('reply_target_user_id')
  );
}

function normalizeLegacyCommentRow(data: unknown): CommunityCommentRow | null {
  if (!isRecord(data)) return null;
  if (
    typeof data.id !== 'string' ||
    typeof data.post_id !== 'string' ||
    typeof data.user_id !== 'string' ||
    typeof data.content !== 'string' ||
    typeof data.created_at !== 'string'
  ) {
    return null;
  }

  return {
    id: data.id,
    post_id: data.post_id,
    user_id: data.user_id,
    parent_comment_id: null,
    reply_to_comment_id: null,
    reply_target_user_id: null,
    depth: 0,
    reply_count: 0,
    like_count: 0,
    content: data.content,
    status:
      typeof data.status === 'string' && data.status.trim().length > 0
        ? data.status
        : 'active',
    deleted_at: typeof data.deleted_at === 'string' ? data.deleted_at : null,
    created_at: data.created_at,
    updated_at:
      typeof data.updated_at === 'string' && data.updated_at.trim().length > 0
        ? data.updated_at
        : data.created_at,
  };
}

async function fetchCurrentAuthorSnapshot(userId: string) {
  const { data, error } = await supabase
    .from('profiles')
    .select('nickname, nickname_confirmed')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    return { nickname: null, avatarUrl: null };
  }

  const nickname =
    data?.nickname_confirmed === true && typeof data.nickname === 'string'
      ? data.nickname.trim() || null
      : null;
  const avatarUrl = null;

  return { nickname, avatarUrl };
}

function parseCommunityDetailResponse(data: unknown): CommunityPostRow | null {
  if (!isRecord(data) || !Object.prototype.hasOwnProperty.call(data, 'item')) {
    throw new CommunityDetailReadError('MALFORMED_RESPONSE');
  }

  if (data.item === null) return null;
  if (!isCommunityPostRow(data.item)) {
    throw new CommunityDetailReadError('MALFORMED_RESPONSE');
  }

  return data.item;
}

export async function fetchCommunityPosts(
  params: FetchCommunityPostsParams,
  options?: { skipSnapshottedProfileReads?: boolean },
): Promise<{
  items: CommunityPost[];
  nextCursor: string | null;
  hasMore: boolean;
}> {
  const totalStartedAt = Date.now();
  const filter: CommunityListFilter = params.filter ?? 'all';
  const category: CommunityCategory = params.category ?? 'all';
  const limit = params.limit ?? COMMUNITY_PAGE_SIZE;
  const query = normalizeCommunitySearchQuery(params.query ?? '');
  let rawCursor: unknown = null;
  if (query && params.cursor) {
    try {
      rawCursor = JSON.parse(params.cursor) as unknown;
    } catch {
      throw new Error('community_cursor_invalid');
    }
    if (
      !isRecord(rawCursor) ||
      rawCursor.query !== query ||
      !isRecord(rawCursor.position)
    ) {
      throw new Error('community_cursor_invalid');
    }
  }
  const cursor = decodeCommunityListCursor(
    query && isRecord(rawCursor)
      ? JSON.stringify(rawCursor.position)
      : params.cursor ?? null,
  );
  if (
    cursor &&
    (cursor.filter !== filter ||
      cursor.category !== category ||
      cursor.pageSize !== limit)
  ) {
    throw new Error('community_cursor_invalid');
  }
  const rpcStartedAt = Date.now();
  const rpcArgs = {
    p_filter: filter,
    p_category: category,
    p_limit: limit,
    p_cursor: cursor,
  };
  const { data, error } = query
    ? await supabase.rpc('community_search_posts_v1', {
        ...rpcArgs,
        p_query: query,
        p_cursor: cursor ? { query, position: cursor } : null,
      })
    : await supabase.rpc('community_list_posts_v3', rpcArgs);
  const rpcElapsedMs = Date.now() - rpcStartedAt;

  if (error) throw error;
  if (!isRecord(data)) {
    throw new Error('게시글 목록 응답을 읽지 못했어요.');
  }
  if (data.cursorVersion !== COMMUNITY_LIST_CURSOR_VERSION) {
    throw new Error('community_cursor_version_unsupported');
  }
  if (
    data.filter !== filter ||
    data.category !== category ||
    data.pageSize !== limit ||
    (query && data.query !== query)
  ) {
    throw new Error('community_cursor_invalid');
  }

  const pageRows = toCommunityPostRows(data.items);
  const hasMore = data.hasMore === true;
  const searchNext = data.nextCursor;
  if (
    query &&
    searchNext != null &&
    (!isRecord(searchNext) ||
      searchNext.query !== query ||
      !isRecord(searchNext.position))
  ) {
    throw new Error('community_cursor_invalid');
  }
  const encodedPosition = encodeCommunityListCursor(
    query && isRecord(searchNext) ? searchNext.position : searchNext,
  );
  const nextCursor =
    query && encodedPosition
      ? JSON.stringify({
          query,
          position: JSON.parse(encodedPosition) as unknown,
        })
      : encodedPosition;
  if (hasMore && encodedPosition === null) {
    throw new Error('게시글 목록 페이지 정보가 올바르지 않아요.');
  }
  if (nextCursor) {
    const decodedNextCursor = decodeCommunityListCursor(encodedPosition);
    if (
      !decodedNextCursor ||
      decodedNextCursor.filter !== filter ||
      decodedNextCursor.category !== category ||
      decodedNextCursor.pageSize !== limit
    ) {
      throw new Error('community_cursor_invalid');
    }
  }

  const profileRows = options?.skipSnapshottedProfileReads
    ? pageRows.filter(row => !getSnapshotAuthorNickname(row))
    : pageRows;
  const [profilesStage, petsStage, currentUserStage] = await Promise.all([
    measureCommunityListStage(() =>
      fetchProfilesByUserIds(profileRows.map(row => row.user_id)),
    ),
    measureCommunityListStage(() =>
      fetchPetsByIds(pageRows.map(row => row.pet_id ?? '').filter(Boolean)),
    ),
    measureCommunityListStage(() => getCommunityCurrentUserId()),
  ]);
  const likedPostsStage = await measureCommunityListStage(() =>
    fetchLikeMetaForPosts(
      pageRows.map(row => row.id),
      currentUserStage.value,
    ),
  );

  const normalizationStartedAt = Date.now();
  const items = pageRows.map(row =>
    normalizePost(
      row,
      profilesStage.value,
      petsStage.value,
      likedPostsStage.value,
    ),
  );
  const normalizationElapsedMs = Date.now() - normalizationStartedAt;

  if (__DEV__) {
    console.info('[NURI-PERF] community-list', {
      filter,
      category,
      limit,
      itemCount: items.length,
      rpcMs: rpcElapsedMs,
      profilesBatchMs: profilesStage.elapsedMs,
      petsBatchMs: petsStage.elapsedMs,
      currentUserMs: currentUserStage.elapsedMs,
      likesBatchMs: likedPostsStage.elapsedMs,
      normalizationMs: normalizationElapsedMs,
      totalMs: Date.now() - totalStartedAt,
    });
  }

  return {
    items,
    nextCursor,
    hasMore,
  };
}

async function fetchVisibleCommunityPostRow(postId: string) {
  const { data, error } = await supabase.rpc('community_get_post_detail_v1', {
    p_post_id: postId,
  });

  // A null item is the backend's privacy-preserving unavailable result. It
  // must never be rechecked through a direct posts read because that would
  // bypass the mutual block/detail visibility contract.
  if (error) {
    throw new CommunityDetailReadError('RETRYABLE_ERROR');
  }

  const post = parseCommunityDetailResponse(data);
  if (!post) return null;

  if (
    post.id !== postId ||
    post.visibility !== 'public' ||
    post.status !== 'active' ||
    post.deleted_at !== null
  ) {
    return null;
  }
  return post;
}

export async function refreshCommunityPostImage(
  postId: string,
  index: number,
  expectedPath: string,
  expectedViewerId: string | null,
): Promise<string | null> {
  const isSameViewer = async () => {
    const { data, error } = await supabase.auth.getSession();
    return !error && (data.session?.user.id ?? null) === expectedViewerId;
  };
  if (!(await isSameViewer())) return null;
  const post = await fetchVisibleCommunityPostRow(postId);
  // The original slot can have been removed or replaced while the detail was open.
  if (!post || normalizeImagePaths(post)[index] !== expectedPath) return null;
  if (!(await isSameViewer())) return null;
  const url = await resolveCommunityImageUrl(expectedPath);
  return (await isSameViewer()) ? url : null;
}

export async function fetchCommunityPostById(postId: string) {
  const post = await fetchVisibleCommunityPostRow(postId);
  if (!post) return null;
  const imagePaths = normalizeImagePaths(post);

  const [profilesByUserId, petsById, resolvedImageUrls] = await Promise.all([
    fetchProfilesByUserIds([post.user_id]),
    fetchPetsByIds([post.pet_id ?? ''].filter(Boolean)),
    Promise.all(imagePaths.map(resolveCommunityImageUrl)),
  ]);
  const currentUserId = await getCommunityCurrentUserId();
  const likedPostIds = await fetchLikeMetaForPosts([post.id], currentUserId);

  return normalizePost(
    post,
    profilesByUserId,
    petsById,
    likedPostIds,
    resolvedImageUrls,
  );
}

export async function recordCommunityPostView(
  postId: string,
): Promise<CommunityPostViewRecordResult> {
  const currentUserId = await getCommunityCurrentUserId();
  const guestSessionId = currentUserId
    ? null
    : await getCommunityGuestSessionId();

  const { data, error } = await supabase.rpc('record_community_post_view', {
    p_post_id: postId,
    p_guest_session_id: guestSessionId,
  });

  if (error) throw error;

  const row = Array.isArray(data) ? data[0] ?? null : data;
  return normalizeCommunityPostViewRecordResult(row);
}

export async function fetchCommunityComments(postId: string) {
  const primary = await supabase
    .from('comments')
    .select(COMMUNITY_COMMENT_SELECT)
    .eq('post_id', postId)
    .eq('status', 'active')
    .is('deleted_at', null)
    .order('created_at', { ascending: true })
    .order('id', { ascending: true });

  let rows = toCommunityCommentRows(primary.data);

  if (primary.error) {
    if (!isMissingCommentColumnsError(primary.error)) {
      throw primary.error;
    }

    const fallback = await supabase
      .from('comments')
      .select('id, post_id, user_id, content, created_at, status, deleted_at')
      .eq('post_id', postId)
      .order('created_at', { ascending: true })
      .order('id', { ascending: true });

    if (fallback.error) throw fallback.error;
    rows = (Array.isArray(fallback.data) ? fallback.data : [])
      .map(normalizeLegacyCommentRow)
      .filter((row): row is CommunityCommentRow => row !== null)
      .filter(row => row.deleted_at === null && row.status === 'active');
  }

  return hydrateCommunityCommentRows(rows);
}

// Bounded discussion RPCs reuse the same comment-scoped identity projection.
export async function hydrateCommunityCommentRows(rows: CommunityCommentRow[]) {
  if (rows.length === 0) return [];
  const currentUserId = await getCommunityCurrentUserId();
  const commentIds = rows.map(row => row.id);
  const replyTargetIds = rows.flatMap(row =>
    row.reply_target_user_id ? [row.reply_target_user_id] : [],
  );
  const [
    authorNicknames,
    profilesByUserId,
    authorSnapshotsByUserId,
    { likedCommentIds, likeCountsByCommentId },
  ] = await Promise.all([
    fetchCommentAuthorNicknames(commentIds),
    fetchProfilesByUserIds(replyTargetIds),
    fetchPublicPostAuthorSnapshotsByUserIds(replyTargetIds),
    fetchLikeMetaForComments(commentIds, currentUserId),
  ]);
  return rows.map(row =>
    normalizeComment(
      row,
      authorNicknames.get(row.id) ?? null,
      profilesByUserId,
      authorSnapshotsByUserId,
      likedCommentIds,
      likeCountsByCommentId,
    ),
  );
}

export async function fetchLatestCommunityCommentPreview(postId: string) {
  const primary = await supabase
    .from('comments')
    .select(COMMUNITY_COMMENT_SELECT)
    .eq('post_id', postId)
    .eq('status', 'active')
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(1)
    .maybeSingle();

  let row: CommunityCommentRow | null = null;

  if (!primary.error) {
    row = isCommunityCommentRow(primary.data) ? primary.data : null;
  } else if (isMissingCommentColumnsError(primary.error)) {
    const fallback = await supabase
      .from('comments')
      .select('id, post_id, user_id, content, created_at, status, deleted_at')
      .eq('post_id', postId)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (fallback.error) throw fallback.error;
    row = normalizeLegacyCommentRow(fallback.data);
  } else {
    throw primary.error;
  }

  if (row && (row.deleted_at !== null || row.status !== 'active')) {
    row = null;
  }

  if (!row) return null;

  const replyTargetIds = row.reply_target_user_id
    ? [row.reply_target_user_id]
    : [];
  const [authorNicknames, profilesByUserId] = await Promise.all([
    fetchCommentAuthorNicknames([row.id]),
    fetchProfilesByUserIds(replyTargetIds),
  ]);
  const targetProfile = row.reply_target_user_id
    ? profilesByUserId.get(row.reply_target_user_id) ?? null
    : null;
  const needsTargetSnapshot =
    !!row.reply_target_user_id && !getConfirmedProfileNickname(targetProfile);
  const authorSnapshotsByUserId =
    needsTargetSnapshot
      ? await fetchPublicPostAuthorSnapshotsByUserIds(replyTargetIds)
      : new Map<string, CommunityAuthorSnapshot>();

  return normalizeComment(
    row,
    authorNicknames.get(row.id) ?? null,
    profilesByUserId,
    authorSnapshotsByUserId,
    new Set<string>(),
    new Map<string, number>(),
  );
}

export function buildCommunityRegularPostInsertPayload(
  params: CreateCommunityPostParams,
  userId: string,
) {
  const paths = resolveCommunityImageWritePaths(params) ?? [];
  return {
    user_id: userId,
    pet_id: params.petId ?? null,
    visibility: 'public' as const,
    title: params.title.trim(),
    content: params.content.trim(),
    image_url: paths[0] ?? null,
    image_urls: paths,
    category: params.category,
    status: 'active' as const,
  };
}

export function resolveCommunityImageWritePaths(
  params: Pick<UpdateCommunityPostParams, 'imagePaths' | 'imagePath'>,
): string[] | undefined {
  if (params.imagePaths === undefined && params.imagePath === undefined) {
    return undefined;
  }
  const paths = params.imagePaths ?? (params.imagePath ? [params.imagePath] : []);
  return [...new Set(paths.map(path => path.trim()).filter(Boolean))];
}

export function buildCommunityRegularPostUpdatePatch(
  params: UpdateCommunityPostParams,
): Record<string, unknown> {
  const patch: Record<string, unknown> = {};
  if (params.title !== undefined) patch.title = params.title.trim();
  if (params.content !== undefined) patch.content = params.content.trim();
  if (params.category !== undefined) patch.category = params.category;
  if (params.petId !== undefined) patch.pet_id = params.petId;
  const paths = resolveCommunityImageWritePaths(params);
  if (paths !== undefined) {
    patch.image_url = paths[0] ?? null;
    patch.image_urls = paths;
  }
  if (params.petSnapshot !== undefined) {
    patch.pet_snapshot_name = params.petSnapshot?.name ?? null;
    patch.pet_snapshot_species = params.petSnapshot?.species ?? null;
    patch.pet_snapshot_breed = params.petSnapshot?.breed ?? null;
    patch.pet_snapshot_age_label = params.petSnapshot?.ageLabel ?? null;
    patch.pet_snapshot_avatar_path = params.petSnapshot?.avatarPath ?? null;
    patch.show_pet_age = params.petSnapshot?.showPetAge ?? true;
  }
  return patch;
}

export async function createCommunityPost(
  params: CreateCommunityPostParams,
  userId: string,
) {
  const authorSnapshot =
    params.authorSnapshot ?? (await fetchCurrentAuthorSnapshot(userId));

  const basePayload = buildCommunityRegularPostInsertPayload(params, userId);
  const snapshotPayload = params.petSnapshot
    ? {
        author_snapshot_nickname: authorSnapshot.nickname,
        author_snapshot_avatar_url: authorSnapshot.avatarUrl,
        pet_snapshot_name: params.petSnapshot.name,
        pet_snapshot_species: params.petSnapshot.species,
        pet_snapshot_breed: params.petSnapshot.breed,
        pet_snapshot_age_label: params.petSnapshot.ageLabel,
        pet_snapshot_avatar_path: params.petSnapshot.avatarPath,
        show_pet_age: params.petSnapshot.showPetAge,
      }
    : {
        author_snapshot_nickname: authorSnapshot.nickname,
        author_snapshot_avatar_url: authorSnapshot.avatarUrl,
      };

  let data: unknown = null;
  let error: unknown = null;

  const primary = await supabase
    .from('posts')
    .insert({
      ...basePayload,
      ...snapshotPayload,
    })
    .select(COMMUNITY_POST_SELECT_SNAPSHOT)
    .single();

  if (!primary.error) {
    data = primary.data;
  } else if (isMissingSnapshotColumnsError(primary.error)) {
    const fallbackPayload: Record<string, unknown> = { ...basePayload };
    delete fallbackPayload.title;
    const fallback = await supabase
      .from('posts')
      .insert(fallbackPayload)
      .select(COMMUNITY_POST_SELECT_LEGACY)
      .single();
    data = fallback.data;
    error = fallback.error;
  } else {
    error = primary.error;
  }

  if (error) throw error;
  if (!isCommunityPostRow(data)) {
    throw new Error('게시글 저장 결과를 읽지 못했어요.');
  }

  // 커뮤니티 활동은 특정 펫에 귀속하지 않는 user-level 공통 XP로만 기록한다.
  awardUserActivityXp({
    petId: null,
    eventType: 'community_post',
    sourceType: 'community_post',
    sourceId: data.id,
  }).catch(() => undefined);

  const [profilesByUserId, petsById] = await Promise.all([
    fetchProfilesByUserIds([data.user_id]),
    fetchPetsByIds([data.pet_id ?? ''].filter(Boolean)),
  ]);

  return normalizePost(data, profilesByUserId, petsById, new Set());
}

export async function updateCommunityPost(
  postId: string,
  params: UpdateCommunityPostParams,
) {
  const patch = buildCommunityRegularPostUpdatePatch(params);

  if (Object.keys(patch).length === 0) return;

  const paths = resolveCommunityImageWritePaths(params);
  const update = supabase.from('posts').update(patch).eq('id', postId);
  if (paths !== undefined) {
    const { data: row, error } = await update
      .select('id,image_url,image_urls')
      .maybeSingle();
    if (error) throw error;
    if (
      !isRecord(row) ||
      row.id !== postId ||
      row.image_url !== (paths[0] ?? null) ||
      !Array.isArray(row.image_urls) ||
      row.image_urls.length !== paths.length ||
      row.image_urls.some((path: unknown, index: number) => path !== paths[index])
    ) {
      throw new Error('community_post_update_unconfirmed');
    }
    return;
  }
  const primary = await update;
  if (!primary.error) {
    return;
  }

  if (
    (params.petSnapshot !== undefined || params.title !== undefined) &&
    isMissingSnapshotColumnsError(primary.error)
  ) {
    const fallbackPatch = { ...patch };
    delete fallbackPatch.title;
    delete fallbackPatch.pet_snapshot_name;
    delete fallbackPatch.pet_snapshot_species;
    delete fallbackPatch.pet_snapshot_breed;
    delete fallbackPatch.pet_snapshot_age_label;
    delete fallbackPatch.pet_snapshot_avatar_path;
    delete fallbackPatch.show_pet_age;
    const fallback = await supabase
      .from('posts')
      .update(fallbackPatch)
      .eq('id', postId);
    if (fallback.error) throw fallback.error;
    return;
  }

  throw primary.error;
}

export async function deleteCommunityPost(postId: string) {
  const deletedAt = new Date().toISOString();
  const { error } = await supabase
    .from('posts')
    .update({ status: 'deleted', deleted_at: deletedAt })
    .eq('id', postId);

  if (error) throw error;
  return deletedAt;
}

export async function toggleCommunityPostLike(
  postId: string,
  userId: string,
  isLikedByMe: boolean,
) {
  if (isLikedByMe) {
    const { error } = await supabase
      .from('likes')
      .delete()
      .eq('post_id', postId)
      .eq('user_id', userId);
    if (error) throw error;
    return;
  }

  const { error } = await supabase
    .from('likes')
    .insert({ post_id: postId, user_id: userId });
  if (error && error.code !== '23505') throw error;
}

export async function createCommunityComment(
  params: CreateCommunityCommentParams,
) {
  const { data: response, error } = await supabase.rpc(
    'community_create_comment_v1',
    {
      p_post_id: params.postId,
      p_content: params.content.trim(),
      p_parent_comment_id: params.parentCommentId ?? null,
      p_reply_to_comment_id: params.replyToCommentId ?? null,
    },
  );

  if (error) throw error;
  if (
    !isRecord(response) ||
    !Object.prototype.hasOwnProperty.call(response, 'item')
  ) {
    throw new Error('댓글 저장 결과를 읽지 못했어요.');
  }

  const data = isCommunityCommentRow(response.item) ? response.item : null;
  if (!data) {
    throw new Error('댓글 저장 결과를 읽지 못했어요.');
  }

  // 댓글 역시 pet별 카드에 중복 합산하지 않는 user-level 공통 XP다.
  awardUserActivityXp({
    petId: null,
    eventType: 'comment',
    sourceType: 'community_comment',
    sourceId: data.id,
  }).catch(() => undefined);

  const commentUserIds = [data.user_id, data.reply_target_user_id ?? ''].filter(
    Boolean,
  );
  const profilesByUserId = await fetchProfilesByUserIds(commentUserIds);
  const targetProfile = data.reply_target_user_id
    ? profilesByUserId.get(data.reply_target_user_id) ?? null
    : null;
  const authorSnapshotsByUserId =
    data.reply_target_user_id && !getConfirmedProfileNickname(targetProfile)
      ? await fetchPublicPostAuthorSnapshotsByUserIds([
          data.reply_target_user_id,
        ])
      : new Map<string, CommunityAuthorSnapshot>();
  return normalizeComment(
    data,
    getConfirmedProfileNickname(profilesByUserId.get(data.user_id) ?? null),
    profilesByUserId,
    authorSnapshotsByUserId,
    new Set<string>(),
    new Map<string, number>(),
  );
}

export async function deleteCommunityComment(commentId: string): Promise<true> {
  const { data, error } = await supabase.rpc(
    'community_soft_delete_comment_v1',
    { p_comment_id: commentId },
  );

  if (error) {
    throw new CommunityCommentDeleteError(
      isCommunityCommentDeleteForbidden(error)
        ? 'community_comment_delete_forbidden'
        : 'community_comment_delete_failed',
    );
  }

  if (data !== true) {
    throw new CommunityCommentDeleteError('community_comment_delete_failed');
  }

  return true;
}

export async function toggleCommunityCommentLike(
  commentId: string,
  userId: string,
  isLikedByMe: boolean,
) {
  if (isLikedByMe) {
    const { error } = await supabase
      .from('comment_likes')
      .delete()
      .eq('comment_id', commentId)
      .eq('user_id', userId);

    if (error) throw error;
    return;
  }

  const { error } = await supabase
    .from('comment_likes')
    .insert({ comment_id: commentId, user_id: userId });
  if (error && error.code !== '23505') throw error;
}

export async function createCommunityReport(
  params: CreateCommunityReportParams,
  _reporterId: string,
) {
  // The server derives the reporter from the session and persists rejection traces.
  const { data, error } = await supabase.rpc('community_submit_report_v1', {
    p_target_type: params.targetType,
    p_target_id: params.targetId,
    p_reason_category: params.reasonCategory,
    p_reason: params.reason.trim(),
  });
  if (error) throw error;
  if (isRecord(data)) {
    if (data.status === 'created') return 'created' as const;
    if (data.status === 'duplicate') return 'duplicate' as const;
    if (data.code === 'COMMUNITY_REPORT_RATE_LIMITED') {
      throw Object.assign(new Error(COMMUNITY_REPORT_RATE_LIMIT_MESSAGE), {
        code: 'COMMUNITY_REPORT_RATE_LIMITED',
      });
    }
  }
  throw Object.assign(new Error('신고 처리 결과를 확인하지 못했어요. 다시 시도해 주세요.'), {
    code: 'COMMUNITY_REPORT_INVALID_RESPONSE',
  });
}
