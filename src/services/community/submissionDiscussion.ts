import { isRequestId } from '../../utils/requestId';

export type SubmissionAvatar =
  | { kind: 'private' }
  | { kind: 'public'; mediaId: string }
  | { kind: 'unavailable' };
export type SubmissionDiscussionRow = {
  id: string;
  createdAt: string;
  content: string;
  authorNickname: string;
  avatar: SubmissionAvatar;
  isPostAuthor: boolean;
  replyCount: number;
  replyTargetNickname: string | null;
};
export const submissionDiscussionPageSize = 20;

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

export function decodeSubmissionDiscussion(raw: unknown): SubmissionDiscussionRow[] | null {
  if (raw === null) return null;
  if (!Array.isArray(raw) || raw.length > submissionDiscussionPageSize) throw Error('SUBMISSION_DISCUSSION_INVALID');
  return raw.map(value => {
    if (!record(value) || !isRequestId(value.id) || typeof value.content !== 'string' ||
        typeof value.created_at !== 'string' || !Number.isFinite(Date.parse(value.created_at)) ||
        typeof value.is_post_author !== 'boolean' || typeof value.reply_count !== 'number' ||
        !Number.isSafeInteger(value.reply_count) || value.reply_count < 0 ||
        (value.reply_to_nickname !== null && typeof value.reply_to_nickname !== 'string') ||
        !record(value.author) || typeof value.author.nickname !== 'string') {
      throw Error('SUBMISSION_DISCUSSION_INVALID');
    }
    const author = value.author;
    const avatar: SubmissionAvatar = author.photo_public === false ? { kind: 'private' }
      : author.photo_public === true && isRequestId(author.avatar_media_id)
        ? { kind: 'public', mediaId: author.avatar_media_id } : { kind: 'unavailable' };
    return {
      id: value.id, createdAt: value.created_at, content: value.content,
      authorNickname: value.author.nickname, avatar, isPostAuthor: value.is_post_author,
      replyCount: value.reply_count, replyTargetNickname: value.reply_to_nickname,
    };
  });
}
