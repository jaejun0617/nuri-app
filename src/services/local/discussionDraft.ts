import AsyncStorage from '@react-native-async-storage/async-storage';
import { isRequestId } from '../../utils/requestId';

export type DiscussionDraft = { text: string; replyTargetId: string | null; requestId?: string; selection?: { start: number; end: number } };
type DraftSnapshot = DiscussionDraft & { parked?: DiscussionDraft[] };
const key = (viewer: string, post: string) =>
  `nuri.community.commentDraft.v1:${encodeURIComponent(viewer)}:${encodeURIComponent(post)}`;

// A clear after submit/discard must finish after earlier keystrokes, even across remounts.
let pending = Promise.resolve();
export function saveDiscussionDraft(viewer: string, post: string, draft: DraftSnapshot) {
  const id = key(viewer, post);
  const next = pending.then(() => draft.text.length || draft.parked?.length
    ? AsyncStorage.setItem(id, JSON.stringify(draft))
    : AsyncStorage.removeItem(id));
  pending = next.catch(() => {});
  return next;
}

export async function readDiscussionDraft(viewer: string, post: string): Promise<DraftSnapshot | null> {
  await pending;
  const raw = await AsyncStorage.getItem(key(viewer, post));
  if (!raw) return null;
  const row: unknown = JSON.parse(raw);
  const active = parseDraft(row);
  if (!active) return null;
  const parked = row && typeof row === 'object' && 'parked' in row && Array.isArray(row.parked)
    ? row.parked.map(parseDraft).filter((d): d is DiscussionDraft => !!d?.text && d.replyTargetId !== active.replyTargetId)
    : [];
  return parked.length ? { ...active, parked } : active.text ? active : null;
}

function parseDraft(row: unknown): DiscussionDraft | null {
  if (!row || typeof row !== 'object' || !('text' in row) || typeof row.text !== 'string' ||
      row.text.length > 500 || !('replyTargetId' in row) ||
      !(row.replyTargetId === null || (typeof row.replyTargetId === 'string' && row.replyTargetId.length > 0))) {
    return null;
  }
  const range = 'selection' in row ? row.selection : null;
  const selection = range && typeof range === 'object' && 'start' in range && 'end' in range &&
    typeof range.start === 'number' && typeof range.end === 'number' && Number.isInteger(range.start) &&
    Number.isInteger(range.end) && range.start >= 0 && range.end >= range.start && range.end <= row.text.length
    ? { start: range.start, end: range.end } : undefined;
  return { text: row.text, replyTargetId: row.replyTargetId, ...(selection && { selection }),
    ...('requestId' in row && isRequestId(row.requestId) ? { requestId: row.requestId } : {}) };
}
