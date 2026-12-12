import { POLL_MAX_OPTIONS } from './pollDraft';

type PollOption = { number: number; label: string; votes: number | null };
export type CommunityPoll = {
  question: string;
  selectedOption: number | null;
  totalVotes: number | null;
  options: PollOption[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

export function decodeCommunityPoll(value: unknown): CommunityPoll | null {
  if (value === null) return null;
  if (
    !isRecord(value) ||
    typeof value.question !== 'string' ||
    !value.question.trim() ||
    !Array.isArray(value.options) ||
    value.options.length < 2 ||
    value.options.length > POLL_MAX_OPTIONS
  )
    throw Error('POLL_RESPONSE_INVALID');
  const selected = value.selected_option;
  const total = value.total_votes;
  if (
    selected === null
      ? total !== null
      : !isCount(selected) ||
        selected < 1 ||
        selected > value.options.length ||
        !isCount(total) ||
        total < 1
  )
    throw Error('POLL_RESPONSE_INVALID');
  const rows: unknown[] = value.options;
  const options = rows.map((row, index): PollOption => {
    if (
      !isRecord(row) ||
      row.number !== index + 1 ||
      typeof row.label !== 'string' ||
      !row.label.trim() ||
      (selected === null ? row.votes !== null : !isCount(row.votes))
    ) {
      throw Error('POLL_RESPONSE_INVALID');
    }
    return {
      number: index + 1,
      label: row.label,
      votes: isCount(row.votes) ? row.votes : null,
    };
  });
  if (
    isCount(selected) &&
    (options.reduce((sum, option) => sum + (option.votes ?? 0), 0) !== total ||
      !options[selected - 1].votes)
  )
    throw Error('POLL_RESPONSE_INVALID');
  return {
    question: value.question,
    selectedOption: isCount(selected) ? selected : null,
    totalVotes: isCount(total) ? total : null,
    options,
  };
}
