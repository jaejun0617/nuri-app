import { isRequestId } from '../../utils/requestId';
import type { CommunityPollDraft } from '../../types/community';

export const POLL_MAX_OPTIONS = 5;
export const POLL_TEXT_LIMIT = 80;

export function decodePollDraft(value: unknown): CommunityPollDraft | null {
  if (!value || typeof value !== 'object') return null;
  if (!('requestId' in value) || !isRequestId(value.requestId)) return null;
  if (!('question' in value) || typeof value.question !== 'string' ||
      value.question.length > POLL_TEXT_LIMIT) return null;
  if (!('options' in value) || !Array.isArray(value.options) ||
      value.options.length < 2 || value.options.length > POLL_MAX_OPTIONS) return null;
  const options: unknown[] = value.options;
  if (!options.every((option): option is string =>
    typeof option === 'string' && option.length <= POLL_TEXT_LIMIT)) return null;
  return { requestId: value.requestId, question: value.question, options };
}

export function isCompletePollDraft(draft: CommunityPollDraft): boolean {
  const clean = draft.options.map(option =>
    option.trim().toLowerCase().replace(/\s+/g, ' '),
  );
  return Boolean(draft.question.trim()) && clean.every(Boolean) &&
    clean.length >= 2 && clean.length <= POLL_MAX_OPTIONS &&
    new Set(clean).size === clean.length;
}
