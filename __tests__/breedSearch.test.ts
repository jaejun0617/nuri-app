import { buildPetSpeciesSelection } from '../src/services/pets/species';
import {
  customBreedAllowed,
  searchBreeds,
  UNKNOWN_BREED,
} from '../src/services/pets/breedSearch';

it.each([
  'ㅁ',
  'ㅁㅌ',
  'ㅁㅌㅈ',
  '말',
  '말티즈',
  '몰티즈',
  '말티즈'.normalize('NFD'),
])('%s identifies the same dog row once', query => {
  expect(
    searchBreeds('dog', query).filter(item => item.detail === '말티즈'),
  ).toHaveLength(1);
  expect(
    searchBreeds('cat', query).filter(item => item.detail === '말티즈'),
  ).toHaveLength(0);
});
it('preserves specific species and separates unknown from mixed', () => {
  expect(searchBreeds('other', '토끼')).toContainEqual(
    expect.objectContaining({ species: 'RABBIT', detail: '토끼' }),
  );
  for (const [group, label] of [['dog', '믹스견'], ['cat', '믹스묘']] as const) {
    const labels = searchBreeds(group, '').map(row => row.label);
    expect(labels.indexOf(label)).toBeGreaterThan(0);
    expect(labels).not.toContain(UNKNOWN_BREED);
    expect(searchBreeds(group, '믹스').map(row => row.label)).toContain(label);
  }
  expect(searchBreeds('cat', 'ㅍ').map(item => item.detail)).toContain(
    '페르시안',
  );
});
it('keeps a saved free-text choice in its group and keeps the canonical rabbit key', () => {
  const selected = { species: 'DOG' as const, detail: '우리집 믹스' };
  expect(searchBreeds('dog', 'ㅇㄹ', selected)[0]).toEqual({
    ...selected,
    label: '우리집 믹스',
  });
  expect(searchBreeds('other', '우리집', selected)).toHaveLength(0);
  expect(buildPetSpeciesSelection('RABBIT', '토끼')).toMatchObject({
    speciesKey: 'RABBIT',
    speciesDetailKey: 'rabbit',
  });
});
it('offers custom names only for meaningful completed text', () => {
  for (const raw of [
    '',
    '  ',
    'ㅁㅌ',
    'ㅁㅌ'.normalize('NFKC'),
    '누ㄹ',
    '123',
    '...',
  ])
    expect(customBreedAllowed(raw)).toBe(false);
  expect(customBreedAllowed('우리집 믹스')).toBe(true);
});
