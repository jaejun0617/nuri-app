import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import TestRenderer from 'react-test-renderer';
import { ThemeProvider } from 'styled-components/native';
import { createTheme } from '../src/app/theme/theme';
import GuideListScreen from '../src/screens/Guides/GuideListScreen';
import { FlatList, Platform, StyleSheet, TouchableOpacity, View } from 'react-native';
import * as seasonPreference from '../src/app/providers/SeasonPreferenceProvider';
import { BlurView } from '@sbaiahmed1/react-native-blur';
import { resolveHomeFrostedMaterial } from '../src/components/home/HomeFrostedGlass';
import GuideListCard from '../src/components/guides/GuideListCard';
import { PET_CARE_GUIDES } from '../src/services/guides/data';
import type { PetCareGuide } from '../src/services/guides/types';

const mockSearch = jest.fn((_options: unknown) => ({ guides: [], source: 'local-seed', loading: false }));
let mockGuides: PetCareGuide[] = [];
let mockCatalogReason: 'remote-error' | 'empty-success' | null = null;
const mockRefresh = jest.fn();
jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ top: 24, bottom: 48, left: 0, right: 0 }),
}));
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ goBack: jest.fn(), reset: jest.fn(), navigate: jest.fn() }),
  useRoute: () => ({ params: {} }),
  useFocusEffect: jest.fn(),
}));
jest.mock('../src/hooks/usePetCareGuideCatalog', () => ({
  usePetCareGuideCatalog: () => ({ guides: mockGuides, source: mockCatalogReason ? 'remote-empty' : 'local-seed',
    sourceReason: mockCatalogReason, loading: false, refresh: mockRefresh }),
}));
jest.mock('../src/hooks/usePetCareGuideSearch', () => ({
  usePetCareGuideSearch: (options: unknown) => mockSearch(options),
}));
jest.mock('../src/hooks/useRecentPetCareGuideSearches', () => ({
  useRecentPetCareGuideSearches: () => ({ searches: [], save: jest.fn(), remove: jest.fn() }),
}));
jest.mock('../src/hooks/useGuidePopularSearches', () => ({
  useGuidePopularSearches: () => ({ keywords: [], loading: false }),
}));

describe('Guide controlled search composition contract', () => {
  let tree: TestRenderer.ReactTestRenderer;
  beforeEach(() => { jest.clearAllMocks(); mockGuides = []; mockCatalogReason = null; });
  it('offers retry for a failed read, but not for a successful empty catalog', async () => {
    const render = () => <ThemeProvider theme={createTheme('light')}><GuideListScreen /></ThemeProvider>;
    mockCatalogReason = 'remote-error';
    await TestRenderer.act(async () => { tree = TestRenderer.create(render()); });
    const retry = tree.root.findAllByType(TouchableOpacity).find(n => n.props.onPress === mockRefresh);
    expect(retry).toBeDefined();
    retry?.props.onPress();
    expect(mockRefresh).toHaveBeenCalledTimes(1);
    mockCatalogReason = 'empty-success';
    await TestRenderer.act(async () => tree.update(render()));
    expect(tree.root.findAllByProps({ children: '공개된 가이드가 아직 없어요' }).length).toBeGreaterThan(0);
    expect(tree.root.findAllByType(TouchableOpacity).some(n => n.props.onPress === mockRefresh)).toBe(false);
  });
  afterEach(() => { TestRenderer.act(() => tree?.unmount()); jest.restoreAllMocks(); });

  it.each(['autumn', 'winter', 'spring', 'summer'] as const)(
    'uses the uniform background with reflective %s glass and unchanged list/search contracts',
    async season => {
      jest.replaceProperty(Platform, 'OS', 'android');
      jest.spyOn(seasonPreference, 'useEffectiveSeason').mockReturnValue(season);
      const render = () => <ThemeProvider theme={createTheme('light')}><GuideListScreen /></ThemeProvider>;
      await TestRenderer.act(async () => { tree = TestRenderer.create(render()); });
      const background = tree.root.findAllByType(View).find(
        node => node.props.testID === 'seasonal-ambient-background',
      );
      expect(StyleSheet.flatten(background?.props.style).backgroundColor).toBe(
        '#F1F5F8',
      );
      expect(background?.props.pointerEvents).toBe('none');
      expect(tree.root.findAllByType(BlurView)).toHaveLength(0);
      expect(tree.root.findAll(node => node.type === View && node.props.testID === 'home-reflective-fill')).toHaveLength(1);
      expect(tree.root.findAllByProps({ accessibilityLabel: '가이드 검색 열기' })).toHaveLength(0);
      await TestRenderer.act(async () => tree.root.findByProps({ placeholder: '집사꿀팁 검색' }).props.onFocus());
      expect(tree.root.findAllByType(BlurView)).toHaveLength(0);
      const fills = tree.root.findAll(node => node.type === View && node.props.testID === 'home-reflective-fill');
      expect(fills).toHaveLength(3);
      for (const tint of fills) {
        expect(StyleSheet.flatten(tint.props.style).backgroundColor).toBe(
          resolveHomeFrostedMaterial(season).backgroundColor,
        );
        // Horizontal margins must not be added to the shared glass's 100% width.
        expect(StyleSheet.flatten(tint.parent?.props.style).width).toBeUndefined();
        expect(StyleSheet.flatten(tint.parent?.props.style).alignSelf).toBe('stretch');
      }
      mockGuides = [PET_CARE_GUIDES[0]];
      await TestRenderer.act(async () => tree.update(render()));
      await TestRenderer.act(async () => tree.root.findAllByProps({ accessibilityLabel: '가이드 검색 닫기' })[0].props.onPress());
      const list = tree.root.findByType(FlatList);
      expect(list.props.data).toEqual(mockGuides);
      expect(list.props.keyExtractor(mockGuides[0])).toBe(mockGuides[0].id);
      expect(list.props.keyboardShouldPersistTaps).toBe('handled');
      expect(list.props.keyboardDismissMode).toBe('on-drag');
      expect(list.props.renderItem({ item: mockGuides[0] }).props.season).toBe(season);
    },
  );

  it('keeps guide content and the full-row navigation action inside one glass layer', async () => {
    const onPress = jest.fn();
    const guide = PET_CARE_GUIDES[0];
    await TestRenderer.act(async () => {
      tree = TestRenderer.create(<ThemeProvider theme={createTheme('light')}>
        <GuideListCard guide={guide} season="summer" onPress={onPress} />
      </ThemeProvider>);
    });
    expect(tree.root.findAllByType(BlurView)).toHaveLength(0);
    expect(tree.root.findAll(node => node.type === View && node.props.testID === 'home-reflective-fill')).toHaveLength(1);
    const button = tree.root.findByType(TouchableOpacity);
    expect(button.props.accessibilityLabel).toBe(`${guide.title}, 가이드 상세 보기`);
    button.props.onPress();
    expect(onPress).toHaveBeenCalledWith(guide.id);
    expect(tree.root.findAllByProps({ children: `“${guide.title}”` }).length).toBeGreaterThan(0);
    expect(tree.root.findAllByProps({ children: guide.summary }).length).toBeGreaterThan(0);
  });

  it('keeps the same input and reflects every composed value, then clears and reopens', async () => {
    await TestRenderer.act(async () => {
      tree = TestRenderer.create(<ThemeProvider theme={createTheme('light')}><GuideListScreen /></ThemeProvider>);
    });
    const input = tree.root.findByProps({ placeholder: '집사꿀팁 검색' });
    await TestRenderer.act(async () => input.props.onFocus());
    for (const value of ['ㅌ', '테', '테ㅅ', '테스', '테스트', '강아지 건강 관리', 'test', '123']) {
      await TestRenderer.act(async () => input.props.onChangeText(value));
      expect(input.props.value).toBe(value);
      expect(tree.root.findByProps({ placeholder: input.props.placeholder })).toBe(input);
      expect(mockSearch).toHaveBeenLastCalledWith(expect.objectContaining({ query: value }));
    }
    await TestRenderer.act(async () => tree.root.findAllByProps({ accessibilityLabel: '가이드 검색어 지우기' })[0].props.onPress());
    expect(input.props.value).toBe('');
    await TestRenderer.act(async () => tree.root.findAllByProps({ accessibilityLabel: '가이드 검색 닫기' })[0].props.onPress());
    expect(mockSearch).toHaveBeenLastCalledWith(expect.objectContaining({ query: '', enabled: false }));
    await TestRenderer.act(async () => input.props.onFocus());
    expect(input.props.value).toBe('');
  });

  it('never schedules controlled-value setters in a transition; only derived search is deferred', () => {
    const text = fs.readFileSync(path.join(process.cwd(), 'src/screens/Guides/GuideListScreen.tsx'), 'utf8');
    const source = ts.createSourceFile('GuideListScreen.tsx', text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const transitions: ts.CallExpression[] = [];
    function visit(node: ts.Node) {
      if (ts.isCallExpression(node) && node.expression.getText(source) === 'startTransition') transitions.push(node);
      ts.forEachChild(node, visit);
    }
    visit(source);
    for (const transition of transitions) expect(transition.getText(source)).not.toContain('setSearchQuery');
    expect(text).toContain('onChangeText={setSearchQuery}');
    expect(text).toContain('useDeferredValue(searchQuery)');
    expect(text).toContain('query: trimmedSearchQuery');
    expect(text).toContain('filterPetCareGuidesForListAudience');
    expect(text).toContain('rankPetCareGuidesForList');
  });
});
