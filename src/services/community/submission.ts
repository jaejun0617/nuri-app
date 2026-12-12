import RNBlobUtil from 'react-native-blob-util';
import { useAuthStore } from '../../store/authStore';
import type { CommunityPollDraft, CommunityPostCategory } from '../../types/community';
import { isRequestId } from '../../utils/requestId';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '../supabase/config';
import { supabase } from '../supabase/client';
import { readFileAsBase64 } from '../files/readFileAsBase64';
import type { PickedPhotoAsset } from '../media/photoPicker';
import { decodeCommunityPoll } from './poll';
import { decodeSubmissionDiscussion, type SubmissionDiscussionRow } from './submissionDiscussion';

import { communitySubmissionEnabled as enabled } from './submissionPolicy';
const origin = SUPABASE_URL.replace(/\/$/, '');
const bucketLimit = 5 * 1024 * 1024;
const totalLimit = 18 * 1024 * 1024;

export class SubmissionError extends Error {
  constructor(readonly kind: 'media' | 'retry' | 'conflict' | 'rejected') {
    super('COMMUNITY_SUBMISSION_' + kind.toUpperCase());
  }
}

function session(owner: string) {
  const active = useAuthStore.getState().session;
  if (!enabled || active?.user.id !== owner || !active.access_token) throw new SubmissionError('rejected');
  return active;
}

async function image(asset: PickedPhotoAsset) {
  const type = asset.mimeType;
  if (!/^(?:file|content):\/\//.test(asset.uri) ||
      (type !== 'image/jpeg' && type !== 'image/png' && type !== 'image/webp')) throw new SubmissionError('media');
  try {
    const stat = await RNBlobUtil.fs.stat(asset.uri.replace(/^file:\/\//, ''));
    const size = Number(stat.size);
    if (!(size > 0 && size <= bucketLimit)) throw new SubmissionError('media');
    return { size, type, bytes: await readFileAsBase64(asset.uri) };
  } catch {
    throw new SubmissionError('media');
  }
}

export async function submitCommunityPostV1(owner: string, requestId: string, input: {
  title: string; content: string; category: CommunityPostCategory;
  visibility: { publishNickname: boolean; publishPhoto: boolean };
  avatar: PickedPhotoAsset | null; attachments: PickedPhotoAsset[]; poll: CommunityPollDraft | null;
}) {
  session(owner);
  const avatar = input.visibility.publishPhoto && input.avatar ? await image(input.avatar) : null;
  if (input.visibility.publishPhoto && !avatar) throw new SubmissionError('media');
  const attachments = [];
  let total = avatar?.size ?? 0;
  for (const item of input.attachments) {
    session(owner);
    const file = await image(item);
    total += file.size;
    if (total > totalLimit) throw new SubmissionError('media');
    attachments.push({ type: file.type, bytes: file.bytes });
  }
  const token = session(owner).access_token;
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), 60000);
  try {
    const response = await fetch(origin + '/functions/v1/community-submit-post-v1', {
      method: 'POST', signal: timeout.signal,
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + token, 'content-type': 'application/json' },
      body: JSON.stringify({
        requestId, title: input.title, body: input.content, category: input.category, ...input.visibility,
        avatar: avatar ? { type: avatar.type, bytes: avatar.bytes } : null, attachments,
        poll: input.poll ? { question: input.poll.question, options: input.poll.options } : null,
      }),
    });
    session(owner);
    if (response.status === 409) throw new SubmissionError('conflict');
    if (!response.ok) {
      if (response.status >= 500) throw new SubmissionError('retry');
      const error: unknown = await response.json().catch(() => null);
      if (error && typeof error === 'object' && 'code' in error && error.code === 'community_submission_invalid_media') {
        throw new SubmissionError('media');
      }
      throw new SubmissionError('rejected');
    }
    const value: unknown = await response.json();
    if (!value || typeof value !== 'object' || !('post_id' in value) ||
        !isRequestId(value.post_id) || value.post_id !== requestId) throw new SubmissionError('retry');
    return value.post_id;
  } catch (error) {
    if (error instanceof SubmissionError) throw error;
    throw new SubmissionError('retry');
  } finally {
    clearTimeout(timer);
  }
}

export async function readCommunitySubmissionV1(owner: string, id: string, signal: AbortSignal) {
  session(owner);
  const { data, error } = await supabase.rpc('community_read_submission_v1', { p_id: id }).abortSignal(signal);
  session(owner);
  if (error) throw error;
  if (data === null) return null;
  if (data?.id !== id || typeof data.title !== 'string' || typeof data.content !== 'string' ||
    typeof data.author?.nickname !== 'string' || !Array.isArray(data.attachments) ||
    data.attachments.length > 5 || !data.attachments.every(isRequestId)) throw new SubmissionError('rejected');
  const avatar: SubmissionDiscussionRow['avatar'] = data.author.photo_public === false ? {kind:'private'}
    : data.author.photo_public === true && isRequestId(data.author.avatar_media_id)
      ? {kind:'public', mediaId:data.author.avatar_media_id} : {kind:'unavailable'};
  return {id, title:String(data.title), content:String(data.content), nickname:String(data.author.nickname),
    avatar, attachments:data.attachments as string[]};
}

export async function readCommunitySubmissionPollV1(id: string, owner: string, signal: AbortSignal) {
  session(owner);
  const { data, error } = await supabase.rpc('community_get_submission_poll_v1', { p_id: id }).abortSignal(signal);
  session(owner);
  if (error) throw error;
  return decodeCommunityPoll(data);
}

export async function castCommunitySubmissionVoteV1(id: string, option: number, owner: string, signal: AbortSignal) {
  session(owner);
  const { data, error } = await supabase.rpc('community_vote_submission_v1', { p_id: id, p_option: option }).abortSignal(signal);
  session(owner);
  if (error) throw error;
  return decodeCommunityPoll(data);
}

export function communitySubmissionImage(owner: string, id: string) {
  const active = useAuthStore.getState().session;
  if (!enabled || active?.user.id !== owner || !active.access_token || !isRequestId(id)) return null;
  return {
    uri: origin + '/functions/v1/community-submission-media-v1/' + id,
    headers: { Authorization: 'Bearer ' + active.access_token },
  };
}

export async function writeSubmissionComment(owner: string, postId: string, body: string, requestId: string) {
  session(owner);
  const { data, error } = await supabase.rpc('community_create_product_comment_v1', {
    p_request_id: requestId, p_post_id: postId, p_body: body,
  });
  session(owner);
  if (error) throw error;
  if (!data || typeof data !== 'object' || !isRequestId(data.id)) throw new SubmissionError('retry');
  return data.id as string;
}

export async function readSubmissionDiscussion(owner: string, postId: string, rootId: string | null,
  after: Pick<SubmissionDiscussionRow, 'id' | 'createdAt'> | null, signal: AbortSignal) {
  session(owner);
  const { data, error } = await supabase.rpc('community_product_discussion_v1', {
    p_post_id: postId, p_root_id: rootId, p_after_at: after?.createdAt ?? null, p_after_id: after?.id ?? null,
  }).abortSignal(signal);
  session(owner);
  if (error) throw error;
  return decodeSubmissionDiscussion(data);
}
