import {
  communitySubmissionEnabled,
  decodeAuthorVisibility,
} from '../src/services/community/submissionPolicy';
import {
  communitySubmissionImage,
  readCommunitySubmissionV1,
} from '../src/services/community/submission';
import { supabase } from '../src/services/supabase/client';

jest.mock('../src/services/supabase/client', () => ({
  supabase: { rpc: jest.fn() },
}));
jest.mock('../src/store/authStore', () => ({
  useAuthStore: {
    getState: () => ({
      session: { user: { id: 'viewer' }, access_token: 'session' },
    }),
  },
}));

test('a valid session cannot open the new server contract before rollout', async () => {
  expect(communitySubmissionEnabled).toBe(false);
  expect(
    communitySubmissionImage('viewer', '7029134d-7ad7-4cb3-a6fc-4b6499ee4560'),
  ).toBeNull();
  await expect(
    readCommunitySubmissionV1('viewer', 'post', new AbortController().signal),
  ).rejects.toMatchObject({ kind: 'rejected' });
  expect(supabase.rpc).not.toHaveBeenCalled();
});
test('visibility requires two independent boolean consents', () => {
  expect(
    decodeAuthorVisibility({ publishPhoto: 'true', publishNickname: false }),
  ).toBeNull();
  expect(
    decodeAuthorVisibility({ publishPhoto: true, publishNickname: false }),
  ).toEqual({ publishPhoto: true, publishNickname: false });
});
