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

const supportingColors = {
  spring: { point: '#AFC996', sub: '#FCECF3' },
  summer: { point: '#F5D36D', sub: '#E4F6FA' },
  autumn: { point: '#E7B16C', sub: '#FAEBDD' },
  winter: { point: '#D7EFFF', sub: '#EEEFFA' },
} as const;

export function getSeasonActionColors(season: SeasonKey) {
  return { main: getInteractionAccent(season), ...supportingColors[season] };
}
