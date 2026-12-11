import {
  planGalleryThumbnails,
  type RecordGalleryRow,
} from '../src/screens/Records/recordGalleryPresentation';

const rows: RecordGalleryRow[] = [
  { type: 'month', key: 'december', title: 'December' },
  { type: 'records', key: 'a', records: [] },
  { type: 'records', key: 'b', records: [] },
  { type: 'month', key: 'november', title: 'November' },
  { type: 'records', key: 'c', records: [] },
  { type: 'records', key: 'd', records: [] },
];

it('starts only the first photo row and one lookahead before layout', () => {
  expect([...planGalleryThumbnails(rows, null)]).toEqual([
    ['a', 'visible'], ['b', 'next'],
  ]);
});

it('prioritizes the actual rows on screen and skips month headings', () => {
  expect([...planGalleryThumbnails(rows, ['b', 'november'])]).toEqual([
    ['b', 'visible'], ['c', 'next'],
  ]);
  expect([...planGalleryThumbnails(rows, ['c', 'd'])]).toEqual([
    ['c', 'visible'], ['d', 'visible'],
  ]);
});

it('does not warm old rows during a fast jump or a stale visibility update', () => {
  expect([...planGalleryThumbnails(rows, ['d', 'former-row'])]).toEqual([
    ['d', 'visible'],
  ]);
  expect([...planGalleryThumbnails(rows, [])]).toEqual([]);
});
