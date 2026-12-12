import RNBlobUtil from 'react-native-blob-util';
import { useAuthStore } from '../src/store/authStore';
import { readFileAsBase64 } from '../src/services/files/readFileAsBase64';
import { submitCommunityPostV1 } from '../src/services/community/submission';

jest.mock('../src/services/supabase/config', () => ({
  SUPABASE_URL: 'https://fixture.invalid', SUPABASE_ANON_KEY: 'test-client',
}));
jest.mock('../src/services/supabase/client', () => ({ supabase: {} }));
jest.mock('../src/services/community/submissionPolicy', () => ({ communitySubmissionEnabled: true }));
jest.mock('../src/store/authStore', () => ({ useAuthStore: { getState: jest.fn() } }));
jest.mock('../src/services/files/readFileAsBase64', () => ({ readFileAsBase64: jest.fn() }));
jest.mock('react-native-blob-util', () => ({ fs: { stat: jest.fn() } }));

const requestId = '7029134d-7ad7-4cb3-a6fc-4b6499ee4560';
const asset = { uri: 'file:///fixture.jpg', mimeType: 'image/jpeg', fileName: 'fixture.jpg' };

test('retries the combined submission with the same receipt and only consented media', async () => {
  jest.spyOn(useAuthStore, 'getState').mockImplementation(() =>
    ({ session: { user: { id: 'owner' }, access_token: 'token' } } as ReturnType<typeof useAuthStore.getState>));
  jest.mocked(RNBlobUtil.fs.stat).mockImplementation(async () =>
    ({ size: 4 } as Awaited<ReturnType<typeof RNBlobUtil.fs.stat>>));
  jest.mocked(readFileAsBase64).mockResolvedValue('dGVzdA==');
  const fakeFetch = jest.spyOn(global, 'fetch')
    .mockRejectedValueOnce(new Error('lost response'))
    .mockResolvedValueOnce({
      ok: true, status: 200, json: async () => ({ post_id: requestId }),
    } as Response);
  const submit = () => submitCommunityPostV1('owner', requestId, {
    title: '산책', content: '산책 경로를 골라요.', category: 'question',
    visibility: { publishNickname: true, publishPhoto: false }, avatar: asset, attachments: [asset],
    poll: { requestId, question: '어디로 갈까요?', options: ['공원', '하천'] },
  });
  try {
    await expect(submit()).rejects.toMatchObject({ kind: 'retry' });
    await expect(submit()).resolves.toBe(requestId);
    const first = fakeFetch.mock.calls[0];
    const retry = fakeFetch.mock.calls[1];
    expect(first[0]).toEqual('https://fixture.invalid/functions/v1/community-submit-post-v1');
    expect(first[1]?.body).toBe(retry[1]?.body);
    expect(typeof first[1]?.body).toBe('string');
    expect(JSON.parse(String(first[1]?.body))).toMatchObject({
      requestId, publishNickname: true, publishPhoto: false, avatar: null,
      attachments: [{ type: 'image/jpeg', bytes: 'dGVzdA==' }],
      poll: { question: '어디로 갈까요?', options: ['공원', '하천'] },
    });
    expect(readFileAsBase64).toHaveBeenCalledTimes(2);
  } finally {
    jest.restoreAllMocks();
  }
});
