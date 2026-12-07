import { readActivityPage } from '../src/services/community/myActivity';

let mockOwner = 'fixture-a';
jest.mock('../src/store/authStore', () => ({
  useAuthStore: { getState: () => ({ session: { user: { id: mockOwner }, access_token: 'fixture-token' } }) },
}));
jest.mock('../src/services/supabase/config', () => ({ SUPABASE_URL: 'http://127.0.0.1:56325', SUPABASE_ANON_KEY: 'fixture-key' }));
jest.mock('../src/services/community/myActivityBuild', () => ({ myActivityEnabled: true }));

const realFetch = global.fetch;
const id = '12345678-1234-4234-a234-123456789abc';
const at = '2026-12-04T08:00:00+00:00';
afterEach(() => { global.fetch = realFetch; mockOwner = 'fixture-a'; });

it('uses the visible owner, a read-only view and an encoded stable cursor', async () => {
  global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => [{ post_id: id, title: 'fixture', created_at: at }] });
  const signal = new AbortController().signal;
  const result = await readActivityPage(mockOwner, 'commented', { id, at }, signal);
  const [url, options] = global.fetch.mock.calls[0];
  expect(url.split('?')[0]).toBe('http://127.0.0.1:56325/rest/v1/community_my_commented_posts_v1');
  expect(decodeURIComponent(url)).toContain('order=created_at.desc,post_id.desc');
  expect(decodeURIComponent(url)).toContain('or=(created_at.lt.' + at + ',and(created_at.eq.' + at + ',post_id.lt.' + id + '))');
  expect(options).toMatchObject({ method: 'GET', headers: { Authorization: 'Bearer fixture-token', apikey: 'fixture-key' } });
  expect(result).toEqual({ more: false, rows: [{ id, postId: id, title: 'fixture', at, comment: null }] });
});

it('refuses a different owner before fetch and drops data after an identity change', async () => {
  const signal = new AbortController().signal;
  global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => { mockOwner = 'fixture-b'; return []; } });
  await expect(readActivityPage('fixture-b', 'comments', null, signal)).rejects.toThrow('ACTIVITY_SESSION_CHANGED');
  expect(global.fetch).not.toHaveBeenCalled();
  await expect(readActivityPage('fixture-a', 'comments', null, signal)).rejects.toThrow('ACTIVITY_SESSION_CHANGED');
});
