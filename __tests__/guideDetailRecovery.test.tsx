import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { Text } from 'react-native';
import { ThemeProvider } from 'styled-components/native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createTheme } from '../src/app/theme/theme';
import GuideDetailScreen from '../src/screens/Guides/GuideDetailScreen';
import CtaButton from '../src/app/ui/CtaButton';
import { PET_CARE_GUIDES } from '../src/services/guides/data';
import { fetchPublishedPetCareGuideDetail, insertPetCareGuideEvents } from '../src/services/supabase/guides';

const mockId = '19dd9875-dfaf-45ad-aa99-88ef9379f2d3';
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useRoute: () => ({ params: { guideId: mockId } }),
  useNavigation: () => ({ goBack: jest.fn() }),
}));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('../src/components/common/SeasonalAmbientBackground', () => () => null);
jest.mock('../src/app/providers/SeasonPreferenceProvider', () => ({ useEffectiveSeason: () => 'autumn' }));
jest.mock('../src/services/supabase/guides', () => ({
  fetchPublishedPetCareGuideDetail: jest.fn(),
  insertPetCareGuideEvents: jest.fn().mockResolvedValue(undefined),
}));

const read = jest.mocked(fetchPublishedPetCareGuideDetail);
let tree: TestRenderer.ReactTestRenderer;
let client: QueryClient;
async function open() {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await act(async () => {
    tree = TestRenderer.create(<QueryClientProvider client={client}>
      <ThemeProvider theme={createTheme('light')}><GuideDetailScreen /></ThemeProvider>
    </QueryClientProvider>);
  });
}
function texts() { return tree.root.findAllByType(Text).map(n => n.props.children); }
async function untilText(label: string) {
  for (let i = 0; i < 30 && !texts().includes(label); i++) {
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 10)); });
  }
  expect(texts()).toContain(label);
}
afterEach(async () => {
  await act(async () => tree.unmount());
  client.clear();
  read.mockReset();
  jest.clearAllMocks();
});

it('keeps a failed read distinct and retries the same article without navigating away', async () => {
  const article = { ...PET_CARE_GUIDES[0], id: mockId };
  read.mockRejectedValueOnce({ code: '503', message: 'private upstream message' }).mockResolvedValueOnce(article);
  await open();
  await untilText('가이드를 불러오지 못했어요');
  expect(texts()).not.toContain('가이드를 찾지 못했어요');
  expect(texts()).not.toContain('private upstream message');
  expect(insertPetCareGuideEvents).not.toHaveBeenCalled();
  const retry = tree.root.findByType(CtaButton);
  expect(retry.props.variant).toBe('seasonAccent');
  expect(retry.props.role).toBe('primary');
  await act(async () => { await retry.props.onPress(); });
  await untilText(article.contentBlocks[0].body);
  expect(read.mock.calls).toEqual([[mockId], [mockId]]);
  expect(texts()).not.toContain('다시 불러오기');
});

it('only shows the missing article notice for a successful empty read', async () => {
  read.mockResolvedValueOnce(null);
  await open();
  await untilText('가이드를 찾지 못했어요');
  expect(texts()).not.toContain('다시 불러오기');
  expect(texts()).not.toContain('가이드를 불러오지 못했어요');
  expect(insertPetCareGuideEvents).not.toHaveBeenCalled();
});
