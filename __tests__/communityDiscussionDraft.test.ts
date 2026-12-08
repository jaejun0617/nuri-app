import AsyncStorage from '@react-native-async-storage/async-storage';
import { createDiscussionSession } from '../src/screens/Community/discussionSession';
import { readDiscussionDraft, saveDiscussionDraft } from '../src/services/local/discussionDraft';

beforeEach(() => {
  const rows = new Map<string, string>();
  jest.mocked(AsyncStorage.getItem).mockImplementation(async key => rows.get(key) ?? null);
  jest.mocked(AsyncStorage.setItem).mockImplementation(async (key, val) => { rows.set(key, val); });
  jest.mocked(AsyncStorage.removeItem).mockImplementation(async key => { rows.delete(key); });
});

test('a cold reader sees the latest text and exact target only for the same viewer and post', async () => {
  const payload = { text: '새 초안', replyTargetId: 'root-A' };
  void saveDiscussionDraft('A', 'post', { ...payload, text: '새' });
  void saveDiscussionDraft('A', 'post', payload);
  expect(await readDiscussionDraft('B', 'post')).toBeNull();
  expect(await readDiscussionDraft('A', 'other')).toBeNull();
  expect(await readDiscussionDraft('A', 'post')).toEqual(payload);
});

test('discard wins over queued edits without deleting another post draft', async () => {
  const draft = { text: '답글', replyTargetId: 'root' };
  void saveDiscussionDraft('A', 'keep', draft);
  void saveDiscussionDraft('A', 'clear', draft);
  void saveDiscussionDraft('A', 'clear', { text: '', replyTargetId: null });
  expect(await readDiscussionDraft('A', 'clear')).toBeNull();
  expect(await readDiscussionDraft('A', 'keep')).toEqual(draft);
});

test('malformed reply targets are not restored as top-level comments', async () => {
  jest.mocked(AsyncStorage.getItem).mockResolvedValueOnce('{"text":"초안"}');
  expect(await readDiscussionDraft('A', 'post')).toBeNull();
});

test('switching between new and two replies keeps text, selection and retry ID across a cold read', async () => {
  const s = createDiscussionSession('post', 'A');
  await s.restoreDraft();
  s.updateDraft('새 댓글');
  s.selectDraft('a');
  s.updateDraft('첫 답글');
  s.selection.current = { start: 1, end: 2 };
  const id = await s.prepareSubmission('첫 답글', 'a');
  s.selectDraft('b');
  s.updateDraft('둘째 답글');
  s.selectDraft(null);
  expect(s.draft.current).toBe('새 댓글');
  s.updateDraft('');
  s.dispose();
  const next = createDiscussionSession('post', 'A');
  await next.restoreDraft();
  expect(next.draft.current).toBe('');
  next.selectDraft('a');
  expect(next.draft.current).toBe('첫 답글');
  expect(next.selection.current).toEqual({ start: 1, end: 2 });
  expect(await next.prepareSubmission('첫 답글', 'a')).toBe(id);
  next.selectDraft('b');
  expect(next.draft.current).toBe('둘째 답글');
  expect(await readDiscussionDraft('B', 'post')).toBeNull();
});

test('a cold retry uses the original intent; an edited or newly started draft does not', async () => {
  const first = createDiscussionSession('post', 'A');
  await first.restoreDraft();
  first.store.setState({ replyTargetId: 'root' });
  first.updateDraft('reply');
  const id = await first.prepareSubmission('reply', 'root');
  first.dispose();
  const next = createDiscussionSession('post', 'A');
  await next.restoreDraft();
  expect(await next.prepareSubmission('reply', 'root')).toBe(id);
  next.updateDraft('edited');
  const edited = await next.prepareSubmission('edited', 'root');
  expect(edited).not.toBe(id);
  next.updateDraft('');
  next.updateDraft('edited');
  expect(await next.prepareSubmission('edited', 'root')).not.toBe(edited);
});
