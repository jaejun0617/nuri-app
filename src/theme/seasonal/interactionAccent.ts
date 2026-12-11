import type { SeasonKey } from './season';

const interactionAccents: Readonly<Record<SeasonKey, string>> = {
  spring: '#B74373',
  summer: '#11748F',
  autumn: '#A4522E',
  winter: '#6254B3',
};

export function getInteractionAccent(season: SeasonKey): string {
  return interactionAccents[season];
}
