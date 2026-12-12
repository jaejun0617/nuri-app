import { decodeSubmissionDiscussion } from '../src/services/community/submissionDiscussion';

const id = '94a05db8-c05a-4d31-8625-2daccc801d61';
const media = '5f100674-7862-4387-b234-28ce0ae6fbdb';
const row = { id, created_at: '2026-12-12T07:00:00+09:00', content: '댓글',
  is_post_author: false, reply_count: 0, reply_to_nickname: null };
const decode = (photo_public: unknown, avatar_media_id: string | null) =>
  decodeSubmissionDiscussion([{ ...row, user_id: media, author: { nickname: '누리 이웃', photo_public, avatar_media_id } }])?.[0];

test('projects explicit privacy without treating unavailable public photos as private', () => {
  expect(decode(false, media)?.avatar).toEqual({ kind: 'private' });
  expect(decode(true, media)?.avatar).toEqual({ kind: 'public', mediaId: media });
  expect(decode(true, null)?.avatar).toEqual({ kind: 'unavailable' });
  expect(decode(undefined, null)?.avatar).toEqual({ kind: 'unavailable' });
  expect(decode(false, media)).not.toHaveProperty('user_id');
  expect(decodeSubmissionDiscussion(null)).toBeNull();
});
