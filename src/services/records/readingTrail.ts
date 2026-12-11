import { create } from 'zustand';

type Trail = { key: string; owner: string; pet: string; ids: readonly string[] };
export const useReadingTrail = create<{ current: Trail | null }>(() => ({ current: null }));

let generation = 0;
export const newTrailKey = () => 'reading-' + ++generation;
export function neighbors(ids: readonly string[], id: string | null) {
  const i = id ? ids.indexOf(id) : -1;
  if (i < 0 || ids.length < 2) return { previous: null, next: null };
  return {
    previous: ids[(i + ids.length - 1) % ids.length],
    next: ids[(i + 1) % ids.length],
  };
}
