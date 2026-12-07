import {
  PET_CANONICAL_SPECIES,
  getPetSpeciesDefinition,
  type PetSpeciesGroup,
  type PetSpeciesKey,
} from './species';

export const UNKNOWN_BREED = '잘 모르겠어요';
export type BreedChoice = {
  species: PetSpeciesKey;
  detail: string;
  label: string;
};
type Indexed = BreedChoice & { terms: string[] };
const initial = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const normalize = (text: string) =>
  text.normalize('NFKC').normalize('NFC').toLowerCase().replace(/[\s-]/g, '');
const initials = (text: string) =>
  Array.from(text, char => {
    const n = char.charCodeAt(0) - 0xac00;
    return n >= 0 && n < 11172 ? initial[Math.floor(n / 588)] : char;
  }).join('');

const catalog: Record<PetSpeciesGroup, Indexed[]> = {
  dog: [],
  cat: [],
  other: [],
};
for (const def of PET_CANONICAL_SPECIES.filter(item => item.isActive)) {
  const add = (label: string, detail: string, aliases: readonly string[]) => {
    const terms = [label, detail, ...aliases].flatMap(value => [
      normalize(value),
      normalize(initials(value)),
    ]);
    catalog[def.group].push({ species: def.speciesKey, label, detail, terms });
  };
  if (def.group === 'other' && def.speciesKey !== 'OTHER')
    add(def.speciesLabel, def.speciesLabel, def.aliases);
  for (const sub of def.subtypes) {
    if (sub.subtypeKey === 'other') continue;
    const mixed = def.group !== 'other' && sub.subtypeKey.startsWith('mixed-');
    add(sub.subtypeLabel, sub.subtypeLabel, mixed ? [...sub.aliases, '믹스'] : sub.aliases);
  }
}
for (const list of Object.values(catalog))
  list.sort(
    (a, b) => a.label.localeCompare(b.label, 'ko'),
  );

export function searchBreeds(
  group: PetSpeciesGroup,
  query: string,
  selected?: Pick<BreedChoice, 'species' | 'detail'>,
): BreedChoice[] {
  const token = normalize(query);
  const matches = catalog[group].filter(
    item => !token || item.terms.some(term => term.startsWith(token)),
  );
  if (
    selected?.detail && selected.detail !== UNKNOWN_BREED &&
    getPetSpeciesDefinition(selected.species).group === group &&
    !catalog[group].some(
      item =>
        item.species === selected.species && item.detail === selected.detail,
    ) &&
    [normalize(selected.detail), normalize(initials(selected.detail))].some(
      term => term.startsWith(token),
    )
  ) {
    return [{ ...selected, label: selected.detail }, ...matches];
  }
  return matches;
}
export function savedBreedLabel(pet: {
  species?: PetSpeciesGroup | null;
  speciesDisplayName?: string | null;
  speciesDetailKey?: string | null;
  breed?: string | null;
}) {
  const group = pet.species;
  if (group === 'dog' || group === 'cat') {
    const def = getPetSpeciesDefinition(group === 'dog' ? 'DOG' : 'CAT');
    if (
      pet.speciesDetailKey === def.defaultSubtypeKey &&
      pet.speciesDisplayName === def.defaultDisplayName
    ) {
      return pet.breed || '';
    }
  }
  return pet.speciesDisplayName || pet.breed || pet.speciesDetailKey || '';
}
export function customBreedAllowed(query: string) {
  const text = query.trim().normalize('NFC');
  return (
    text.length > 0 &&
    (/[가-힣ぁ-ヿ一-龯]/u.test(text) ||
      text.toLowerCase() !== text.toUpperCase()) &&
    !/[\u1100-\u11ff\u3130-\u318f\ua960-\ua97f\ud7b0-\ud7ff]/u.test(text)
  );
}
