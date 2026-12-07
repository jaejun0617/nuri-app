import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import ReactNative from 'react-native';
import { StyleSheet, Text, View, type ViewStyle } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';
import { ThemeProvider } from 'styled-components/native';
import NativeFeather from 'react-native-vector-icons/Feather';

import { createTheme } from '../src/app/theme/theme';
import MarkerText from '../src/app/ui/MarkerText';
import NuriIcon from '../src/components/icons/NuriIcon';
import NuriSemanticIcon from '../src/components/icons/NuriSemanticIcon';
import {
  HomeSectionHeader,
  isHomeSectionConfirmedEmpty,
} from '../src/components/home/HomeSectionHeader';
import { HOME_SECTION_ROOT_STYLE } from '../src/components/home/HomeSectionGlass';
import {
  HOME_FLOATING_WIDGET_MATERIAL,
  HOME_FLOATING_WIDGET_REFLECTION,
  HOME_WIDGET_MATERIAL,
} from '../src/components/home/HomeWidgetMaterial';
import { HomeSeasonProvider } from '../src/components/home/HomeSeasonContext';
import { HomeReflectiveGlass } from '../src/components/home/HomeReflectiveGlass';
import { FrequentRecordsSection } from '../src/components/records/FrequentRecordsSection';
import { styles as frequentStyles } from '../src/components/records/FrequentRecordsSection.styles';
import type { SeasonKey } from '../src/theme/seasonal/season';
import {
  styles as homeStyles,
  HOME_LOWER_SECTION_GAP,
} from '../src/screens/Main/components/LoggedInHome/LoggedInHome.styles';
import { styles as actionStyles } from '../src/app/ui/SectionHeaderAction.styles';
import { styles as summaryStyles } from '../src/screens/Main/components/LoggedInHome/TotalSummarySection';
import { buildPetThemePalette } from '../src/services/pets/themePalette';

jest.unmock('react-native-vector-icons/Feather');
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useIsFocused: () => true,
}));

const source = fs.readFileSync(
  path.join(
    __dirname,
    '../src/screens/Main/components/LoggedInHome/LoggedInHome.tsx',
  ),
  'utf8',
);

describe('Home section rhythm and material', () => {
  it('removes the seasonal profile copy while preserving the notification action and hero profile', () => {
    const header = source.slice(source.indexOf('const HomeHeaderSection'), source.indexOf('const HeroProfileAccordion'));
    expect(header).not.toContain('home-hero-season-copy');
    expect(header).not.toContain('getHomeHeroSeasonCopy');
    expect(header).toContain('onPress={onPressNotifications}');
    expect(source).toContain('profilePetName={profilePetName}');
  });
  it('removes recommendation artwork and its reserved layout while retaining the original card gap', () => {
    const section = source.slice(source.indexOf('const RecommendationTipsSection'), source.indexOf('const TodayRecordsSection'));
    expect(section).not.toContain('emphasisArtwork');
    expect(section).not.toContain('HomeRecommendationTipArtwork');
    expect(homeStyles.section.gap).toBe(20);
    expect(section).toContain('`${petName}의 돌봄 팁`');
    expect(section).toContain("'일상에서 바로 써볼 수 있는 방법을 모았어요.'");
    expect(section).toContain("accessibilityLabel: '돌봄 팁 전체 보기'");
    expect(section).not.toContain('guideDebugBadge');
  });

  it('keeps recommendation fetching intact without the developer data-source badge', () => {
    const section = source.slice(source.indexOf('const RecommendationTipsSection'), source.indexOf('const TodayRecordsSection'));
    expect(section).not.toContain('debugSourceLabel');
    expect(section).not.toContain('styles.guideDebugBadge');
    expect(section).toContain('sourceReason');
    expect(section).toContain('getGuideDataSourceDescription');
    expect(section).toContain('guides.map(guide =>');
  });

  it('places recommendation artwork beside the emphasis copy below the independent action', async () => {
    let renderer!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <ThemeProvider theme={createTheme('light')}>
          <HomeSectionHeader
            title="누리를 위한"
            color="#243044"
            emphasis={{ title: '추천 팁', color: '#2563EB' }}
            description={'아이의 건강한 하루를 위한\n맞춤형 팁을 확인해보세요.'}
            emphasisArtwork={<View testID="recommendation-art-test" />}
            action={{ onPress: jest.fn(), accessibilityLabel: '추천 팁 전체 보기' }}
          />
        </ThemeProvider>,
      );
    });
    expect(renderer.root.findAllByProps({ testID: 'recommendation-art-test' }).length).toBeGreaterThan(0);
    const row = renderer.root.findByProps({ testID: 'home-section-emphasis-with-artwork' });
    expect(StyleSheet.flatten(row.props.style)).toMatchObject({ flexDirection: 'row', gap: 12 });
    expect(row.findAll(node => node.props.accessibilityLabel === '추천 팁 전체 보기')).toHaveLength(0);
    await act(async () => renderer.unmount());
  });

  it.each(['frequent', 'summary', 'recent', 'community', 'recommendation', 'schedule', 'health', 'diary'])(
    'removes the previous ornament backdrop from the %s card',
    zone => {
      const boundary = `<View onLayout={ambientSectionLayoutHandlers.${zone}}>`;
      const body = source.slice(source.indexOf(boundary), source.indexOf('</View>', source.indexOf(boundary)));
      expect(body.includes('<HomeSectionBackdrop')).toBe(false);
    },
  );
  it.each(['frequent', 'summary', 'recent', 'community', 'recommendation', 'schedule', 'health', 'diary'])(
    'keeps the existing %s section free of repeated background ornaments',
    zone => {
      expect(source.includes(`<HomeSectionDecorations season={ambientSeason} zone="${zone}" />`)).toBe(false);
    },
  );

  beforeEach(() => {
    jest.spyOn(ReactNative, 'useWindowDimensions').mockReturnValue({
      width: 384, height: 800, scale: 3, fontScale: 1,
    });
  });
  afterEach(() => jest.restoreAllMocks());

  it('retains the bell alignment and photo-aware contrast without the removed caption', () => {
    const header = source.slice(source.indexOf('const HomeHeaderSection'), source.indexOf('const HeroProfileAccordion'));
    expect(header).toContain("const foreground = photoReady ? '#FFFFFF' : HOME_HERO_COLORS.ink");
    expect(header).toContain('color={foreground}');
    expect(header).not.toContain('styles.heroSeasonCopy');
    expect(header).not.toContain('styles.brandWordmark');
    expect(header).not.toContain('name="heart"');
    expect(source).toContain('photoReady={heroPhotoReady}');
    expect(source).toContain('onPhotoStatusChange={handleHeroPhotoStatusChange}');
    expect(homeStyles.header).toMatchObject({ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 8 });
    expect(homeStyles.seasonalHeader.paddingTop).toBe(8);
    expect(homeStyles.brandContentStack).toMatchObject({ flex: 1, minWidth: 0, alignItems: 'flex-start' });
    expect(homeStyles.notificationAnchor).toMatchObject({ flexShrink: 0 });
    expect(homeStyles.notificationAnchor).not.toHaveProperty('position');
    expect(homeStyles.notificationAnchor).not.toHaveProperty('top');
    expect(homeStyles.notificationAnchor).not.toHaveProperty('marginTop');
  });

  it('removes notification glass while preserving the contrast-aware icon, target and badge', () => {
    const header = source.slice(
      source.indexOf('const HomeHeaderSection'),
      source.indexOf('const HeroProfileAccordion'),
    );
    expect(homeStyles.headerIconBtn).toMatchObject({
      width: 48,
      height: 48,
      backgroundColor: 'transparent',
      borderWidth: 0,
      alignItems: 'center',
      justifyContent: 'center',
    });
    expect(header).toContain('style={[styles.headerIconBtn, photoReady ? styles.headerIconOnPhoto : null]}');
    expect(homeStyles.headerIconOnPhoto).toEqual({ backgroundColor: 'rgba(25, 23, 37, 0.54)' });
    expect(header).not.toContain('styles.autumnHeaderIconBtn');
    expect(header).not.toContain('styles.winterHeaderIconBtn');
    expect(header).not.toContain('home-notification-glass');
    expect(header).not.toContain('HomeFloatingWidgetSurface');
    expect(header).not.toContain('HOME_FLOATING_WIDGET_MATERIAL');
    expect(header).toContain('onPress={onPressNotifications}');
    expect(header).toContain('accessibilityLabel={notificationAccessibilityLabel}');
    expect(header).toContain('accessibilityRole="button"');
    expect(header).toMatch(/<NuriIcon\s+testID="home-notification-icon"\s+name="bell"\s+size=\{26\}\s+color=\{foreground\}\s+colorMode="theme"\s+variant="outline"/);
    expect(header).toContain('<HomeNotificationBadge count={notificationUnreadCount} />');
    const openInbox = source.slice(source.indexOf('const openHomeNotifications'), source.indexOf('const closeHomeNotifications'));
    expect(openInbox).toContain("navigation.navigate('UserNotifications', { entrySource: 'home' })");
    expect(openInbox).not.toContain('setNotificationModalVisible(true)');
  });

  it('renders the existing notification glyph in white without its original palette', async () => {
    let renderer!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = TestRenderer.create(<NuriIcon name="bell" size={18} color="#FFFFFF" colorMode="theme" variant="outline" />);
    });
    const glyphs = renderer.root.findAllByType(Text).filter(node => StyleSheet.flatten(node.props.style).fontFamily === 'NuriIcons');
    expect(glyphs.length).toBeGreaterThan(0);
    for (const glyph of glyphs) expect(StyleSheet.flatten(glyph.props.style).color).toBe('#FFFFFF');
    await act(async () => renderer.unmount());
  });

  it('uses a black profile-sheet close icon without changing its close action or hit slop', async () => {
    const sheet = source.slice(
      source.indexOf('const ProfileInfoBottomSheet'),
      source.indexOf('const RecommendationTipsSection'),
    );
    expect(sheet).toContain('<HomePetSheetHeader');
    expect(sheet).toContain('closeLabel="프로필 상세 닫기"');
    expect(sheet).toContain('onClose={() => requestClose()}');
    expect(sheet).not.toContain('onEdit=');
    expect(sheet).not.toContain('onPressPetProfileEdit');
    expect(sheet).toContain('if (finished) onCloseComplete();');

    let renderer!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <NuriSemanticIcon family="feather" preserveOriginal name="x" size={19} color="#000000" />,
      );
    });
    expect(renderer.root.findAllByType(NuriIcon)).toHaveLength(0);
    expect(renderer.root.findByType(NativeFeather).props.color).toBe('#000000');
    const glyph = renderer.root.findAllByType(Text).find(
      node => StyleSheet.flatten(node.props.style).fontFamily === 'Feather',
    );
    expect(glyph).toBeDefined();
    expect(StyleSheet.flatten(glyph?.props.style).color).toBe('#000000');
    await act(async () => renderer.unmount());
  });

  it.each([360, 384, 400, 430].flatMap(width =>
    [1, 1.3, 1.5].map(fontScale => ({ width, fontScale })),
  ))('gives header actions room at $width dp and font scale $fontScale', async ({ width, fontScale }) => {
    jest.spyOn(ReactNative, 'useWindowDimensions').mockReturnValue({
      width, height: 800, scale: 3, fontScale,
    });
    let renderer!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <ThemeProvider theme={createTheme('light')}>
          <HomeSectionHeader title="반려인들이 주목한 이야기" color="#2563EB"
            action={{ onPress: jest.fn(), accessibilityLabel: '커뮤니티 전체 보기' }} />
        </ThemeProvider>,
      );
    });
    const header = renderer.root.findAllByType(View).find(
      node => node.props.testID === 'home-section-header',
    );
    const button = renderer.root.findAll(node =>
      node.props.accessibilityLabel === '커뮤니티 전체 보기' && !!node.props.style,
    )[0];
    const buttonStyle = StyleSheet.flatten(
      typeof button.props.style === 'function'
        ? button.props.style({ pressed: false }) : button.props.style,
    );
    expect(buttonStyle.width).toBeUndefined();
    expect(buttonStyle.minHeight).toBe(48);
    expect(buttonStyle.borderWidth).toBe(0);
    expect(buttonStyle.maxWidth).toBe('100%');
    expect(StyleSheet.flatten(header?.props.style).flexDirection).toBe(
      fontScale >= 1.3 ? 'column' : 'row',
    );
    expect(button.props.accessibilityLabel).toBe('커뮤니티 전체 보기');
    await act(async () => renderer.unmount());
  });

  it('preserves the photo geometry and profile actions without the Hero record connection', () => {
    expect(source).toContain('frameWidth={heroFrameWidth}');
    expect(source).not.toContain('heroPhoto.aspectRatio');
    expect(source).toContain('getHomeHeroMinimumHeight(');
    expect(source).toContain('<HomeHeroInfoPanel');
    expect(source).toContain('onPressPetProfileEdit={onPressPetProfileEdit}');
    expect(source).toContain('onPressProfileInfo={openProfileInfoSheet}');
    const hero = source.slice(source.indexOf('const HeroProfileSection'), source.indexOf('const RecommendationTipsSection'));
    expect(hero).not.toContain('heroMemoryChip');
    const info = source.slice(source.indexOf('<HomeHeroInfoPanel'), source.indexOf('<FixedTypographyBoundary>', source.indexOf('<HomeHeroInfoPanel')));
    expect(info).not.toContain('heroMemoryChip=');
    expect(info).not.toContain('onPressMemoryChip=');
    expect(info).not.toContain('onPressCreateMemory=');
    expect(source).toContain('onPressRecordItem={onPressRecordItem}');
    expect(source).toContain('onPressCategory={onPressFrequentRecord}');
  });

  it('reserves the measured toolbar outside the Home scroll viewport without resizing the photo', () => {
    const screen = source.slice(source.indexOf('export default function LoggedInHome'));
    const scroll = screen.slice(screen.indexOf('testID="logged-in-home-scroll"'), screen.indexOf('testID="home-hero-fold"'));
    expect(screen).toMatch(/onLayout=\{handleHomeViewportLayout\}[\s\S]*?<ScrollView[\s\S]*?testID="logged-in-home-scroll"/);
    expect(scroll).toContain('marginBottom: bottomTabBarHeight');
    expect(scroll).not.toContain('onLayout={handleHomeViewportLayout}');
    expect(screen).toMatch(/<HomeHeroPhotoBackground\s+uri=\{selectedAvatarUri\}\s+frameWidth=\{heroFrameWidth\}/);
    expect(screen).toContain('<HomeHeroInfoPanel');
    expect(screen).toContain('containerWidth={heroFrameWidth}');
  });

  it('opens past walk records instead of starting GPS in memorial mode', async () => {
    const history = jest.fn();
    const category = jest.fn();
    let renderer!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <ThemeProvider theme={createTheme('light')}>
          <FrequentRecordsSection walkStartsGps onOpenWalkHistory={history}
            petTheme={buildPetThemePalette('#2563EB')} records={[]} recordStatus="ready"
            onPressCategory={category} onPressAll={jest.fn()} />
        </ThemeProvider>,
      );
    });
    expect(renderer.root.findAllByProps({ testID: 'home-first-walk' })).toHaveLength(0);
    renderer.root.findAll(n => n.props.accessibilityLabel === '산책 기록 보기' && typeof n.props.onPress === 'function')[0].props.onPress();
    expect(history).toHaveBeenCalledTimes(1);
    expect(category).not.toHaveBeenCalled();
    await act(async () => renderer.unmount());
  });

  it('shows an open affordance only on the four existing record actions', async () => {
    const onCategory = jest.fn();
    let renderer!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <ThemeProvider theme={createTheme('light')}>
          <FrequentRecordsSection walkStartsGps petTheme={buildPetThemePalette('#2563EB')}
            records={[]} recordStatus="ready" onPressCategory={onCategory} onPressAll={jest.fn()}
            footer={<View testID="walk-metrics-footer" />} />
        </ThemeProvider>,
      );
    });
    const walk = renderer.root.findAll(node => node.props.testID === 'home-first-walk' && typeof node.props.onPress === 'function')[0];
    expect(walk.props.accessibilityLabel).toBe('산책 시작 화면 열기');
    const cards = [walk, ...['식사', '건강', '미용'].map(label =>
      renderer.root.findAll(node => String(node.props.accessibilityLabel).startsWith(`${label} 기록하기`) && typeof node.props.onPress === 'function')[0],
    )];
    for (const [index, card] of cards.entries()) {
      expect(card.props.accessibilityRole).toBe('button');
      const indicator = card.findAll(node => node.type === View && node.props.testID === 'frequent-record-open-indicator')[0];
      expect(indicator.props).toMatchObject({ pointerEvents: 'none', importantForAccessibility: 'no-hide-descendants' });
      expect(StyleSheet.flatten(indicator.props.style)).toMatchObject({ position: 'absolute' });
      const arrow = indicator.findAll(node => node.props.name === 'arrow-up-right')[0];
      const title = card.findAll(node => node.props.children === ['산책', '식사', '건강', '미용'][index] && node.props.preset === 'unifiedLabel')[0];
      expect(arrow.props.color).toBe(StyleSheet.flatten(title.props.style).color);
      act(() => card.props.onPress());
    }
    const footer = renderer.root.findAll(node => node.type === View && node.props.testID === 'walk-metrics-footer')[0];
    expect(footer.findAllByProps({ testID: 'frequent-record-open-indicator' })).toHaveLength(0);
    expect(onCategory.mock.calls).toEqual([['walk'], ['meal'], ['health'], ['grooming']]);
    expect(source).toContain("if (category === 'walk')");
    expect(source).toContain("navigation.navigate('WalkProduct', { petId: activePetId })");
    expect(source).toContain("navigation.navigate('RecordCreate', {");
    await act(async () => renderer.unmount());
  });

  it('keeps the approved fixed identity palette above the transparent seasonal lower panel', () => {
    const panel = fs.readFileSync(path.join(__dirname, '../src/screens/Main/components/LoggedInHome/HomeHeroInfoPanel.tsx'), 'utf8');
    expect(panel).toContain("sheetBody: { width: '100%', paddingHorizontal: 16, backgroundColor: 'transparent' }");
    expect(panel).not.toContain('HomeFrostedGlass');
    expect(homeStyles.heroSeasonCopy.color).toBe('#FFFFFF');
    expect(panel).not.toContain('color={petTheme.primary}');
    expect(panel).not.toContain('color: petTheme.primary');
    expect(panel).toContain('color: colors.ink');
    expect(panel).toContain('color={HOME_HERO_ACCENT.primary}');
    expect(panel).toContain('onPress={onPressProfileInfo}');
    expect(panel).toContain('name="chevron-right"');
    expect(panel).toContain('name="chevron-down"');
    expect(panel).toContain("textAlign: 'center'");
  });

  it('lets record tiles grow with enlarged copy instead of painting outside a square', async () => {
    jest.spyOn(ReactNative, 'useWindowDimensions').mockReturnValue({
      width: 360, height: 800, scale: 3, fontScale: 1.5,
    });
    let renderer!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <ThemeProvider theme={createTheme('light')}>
          <FrequentRecordsSection petTheme={buildPetThemePalette('#2563EB')}
            records={[]} recordStatus="ready" now={new Date('2026-10-04T03:00:00Z')}
            onPressCategory={jest.fn()} onPressAll={jest.fn()} />
        </ThemeProvider>,
      );
    });
    const tiles = renderer.root.findAll(node =>
      String(node.props.accessibilityLabel).includes('기록하기') && !!node.props.style,
    ).filter(node => typeof node.props.style === 'function');
    expect(tiles).toHaveLength(4);
    for (const tile of tiles) {
      expect(StyleSheet.flatten(tile.props.style({ pressed: false }))).toMatchObject({
        aspectRatio: undefined, minHeight: 156,
      });
    }
    await act(async () => renderer.unmount());
  });

  it('preserves the requested populated preview limits and diary month filter', () => {
    expect(source).toContain('const HOME_RECENT_RECORDS_MAX = 3;');
    expect(source).not.toContain('scheduleItems.slice(0, 7)');
    expect(source).toContain('items={scheduleItems}');
    expect(source).toContain('activityItems.slice(0, 5)');
    expect(source).toMatch(/getMonthKeyFromYmd\(getRecordDisplayYmd\(item\)\) === currentMonthKey[\s\S]*?\.slice\(0, 7\)/);
  });

  it('lets touches cross the transparent overlapping Weather and lower-content wrappers', () => {
    expect(homeStyles.seasonalWeatherSection.marginTop).toBe(-64);
    expect(homeStyles.seasonalWeatherSection.paddingTop).toBe(48);
    expect(source).toMatch(
      /styles\.seasonalWeatherSection,[\s\S]*?fontScale > 1 \? \{ marginTop: 0 \} : null,[\s\S]*?pointerEvents="box-none"/,
    );
    expect(homeStyles.heroConnectedWeatherSection).toEqual({ marginTop: 0, paddingTop: 52, paddingBottom: 0 });
    expect(source).toContain('connectedToHero ? styles.heroConnectedWeatherSection : null');
    expect(source).toMatch(
      /<Animated\.View[\s\S]*?onLayout=\{handleAmbientContentLayout\}[\s\S]*?pointerEvents="box-none"/,
    );
  });

  it('keeps a uniform 52 dp card-to-card gap from standalone weather onward', () => {
    expect(HOME_LOWER_SECTION_GAP).toBe(40);
    expect(homeStyles.lowerHomeSectionList.gap).toBe(
      homeStyles.seasonalWeatherSection.paddingBottom,
    );
    // Existing glass-root margin contributes to the visible panel-to-panel gap.
    expect(HOME_SECTION_ROOT_STYLE.marginTop).toBe(12);
    expect(
      HOME_LOWER_SECTION_GAP + Number(HOME_SECTION_ROOT_STYLE.marginTop),
    ).toBe(52);
    const lowerList = {
      ...homeStyles.lowerHomeSectionList,
      ...homeStyles.heroConnectedLowerSectionList,
    };
    expect(lowerList.paddingTop).toBe(HOME_LOWER_SECTION_GAP);
    expect(
      homeStyles.heroConnectedWeatherSection.paddingBottom +
      Number(lowerList.paddingTop) +
      Number(HOME_SECTION_ROOT_STYLE.marginTop),
    ).toBe(52);
    expect(Number(lowerList.gap) + Number(HOME_SECTION_ROOT_STYLE.marginTop)).toBe(52);
    expect(source).toContain('styles.lowerHomeSectionList, styles.heroConnectedLowerSectionList');
    for (const section of [
      homeStyles.section,
      summaryStyles.section,
      frequentStyles.section,
    ]) {
      expect(section.paddingHorizontal).toBe(14);
      expect(section.paddingTop).toBe(18);
    }
  });

  it('aligns weather and the lower cards to the same full-width column with 16 dp gutters', async () => {
    const gutter = homeStyles.scrollContent.paddingHorizontal;
    expect(gutter).toBe(16);
    for (const wrapper of [homeStyles.seasonalWeatherSection, homeStyles.lowerHomeRoot]) {
      expect(wrapper.marginHorizontal).toBe(-gutter);
      expect(wrapper.paddingHorizontal).toBe(gutter);
    }
    const referenceCards: ViewStyle[] = [HOME_SECTION_ROOT_STYLE, frequentStyles.section];
    for (const card of referenceCards) {
      expect(card.width).toBe('100%');
      expect(card.marginHorizontal ?? 0).toBe(0);
    }
    const remainingCards: ViewStyle[] = [homeStyles.section, summaryStyles.section];
    for (const card of remainingCards) {
      expect(card.marginHorizontal ?? 0).toBe(0);
      expect(card.width).toBeUndefined();
    }
    let renderer!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <HomeReflectiveGlass testID="home-calendar-column" style={{ padding: 14 }} />,
      );
    });
    const calendarRoot = renderer.root.findAll(node => node.type === View && node.props.testID === 'home-calendar-column')[0];
    const calendarStyle = StyleSheet.flatten(calendarRoot.props.style);
    expect(calendarStyle.width).toBe('100%');
    expect(calendarStyle.marginTop).toBe(HOME_SECTION_ROOT_STYLE.marginTop);
    await act(async () => renderer.unmount());
  });

  it('unifies summary and quick-record glass without changing guide material or panel geometry', () => {
    for (const style of [
      summaryStyles.metric,
      summaryStyles.insight,
    ]) {
      expect(style).toMatchObject(HOME_FLOATING_WIDGET_MATERIAL);
      expect(style.elevation).toBe(0);
      expect(style.shadowOpacity).toBe(0);
    }
    expect(frequentStyles.recordCard.aspectRatio).toBe(1);
    expect(frequentStyles.recordCard).toMatchObject(
      HOME_FLOATING_WIDGET_MATERIAL,
    );
    expect(HOME_FLOATING_WIDGET_MATERIAL).toMatchObject({
      backgroundColor: 'rgba(255, 255, 255, 0.26)',
      borderTopColor: 'rgba(255, 255, 255, 0.98)',
      borderWidth: 1,
      elevation: 0,
      shadowOpacity: 0,
    });
    expect(summaryStyles.metric.height).toBeUndefined();
    expect(summaryStyles.metric.minHeight).toBe(108);
    expect(HOME_WIDGET_MATERIAL.backgroundColor).toBe(
      'rgba(255, 253, 250, 0.60)',
    );
    // A uniform white rim must not imitate a dark bottom shadow.
    expect(HOME_WIDGET_MATERIAL.borderBottomColor).toBeUndefined();
    expect(HOME_FLOATING_WIDGET_MATERIAL.borderBottomColor).toBeUndefined();
  });

  it.each(
    (['autumn', 'winter', 'spring', 'summer'] as SeasonKey[]).flatMap(season =>
      [360, 384, 400, 430].flatMap(width =>
        [1, 1.3, 1.5].map(fontScale => ({ season, width, fontScale })),
      ),
    ),
  )(
    'keeps four untouchable glass decorations and record targets at $season $width dp font $fontScale',
    async ({ season, width, fontScale }) => {
      jest.spyOn(ReactNative, 'useWindowDimensions').mockReturnValue({
        width, height: 800, scale: 3, fontScale,
      });
      const onPressCategory = jest.fn();
      const onPressAll = jest.fn();
      let renderer!: TestRenderer.ReactTestRenderer;
      await act(async () => {
        renderer = TestRenderer.create(
          <ThemeProvider theme={createTheme('light')}>
            <HomeSeasonProvider season={season}>
              <FrequentRecordsSection
                petTheme={buildPetThemePalette('#2563EB')}
                records={[]}
                recordStatus="ready"
                now={new Date('2026-10-04T03:00:00Z')}
                onPressCategory={onPressCategory}
                onPressAll={onPressAll}
              />
            </HomeSeasonProvider>
          </ThemeProvider>,
        );
      });
      const tiles = renderer.root.findAll(node =>
        typeof node.props.style === 'function' &&
        String(node.props.accessibilityLabel).includes('기록하기'),
      );
      expect(tiles).toHaveLength(4);
      for (const tile of tiles) {
        const style = StyleSheet.flatten(tile.props.style({ pressed: false }));
        expect(style).toMatchObject({
          ...HOME_FLOATING_WIDGET_MATERIAL,
          width: '48%',
          borderRadius: 12,
          paddingHorizontal: 8,
          paddingVertical: 8,
          aspectRatio: fontScale > 1 ? undefined : 1,
        });
        expect(style.opacity).toBeUndefined();
        if (fontScale > 1) expect(style.minHeight).toBe(156);
        expect(StyleSheet.flatten(tile.props.style({ pressed: true }))).toMatchObject({
          opacity: 0.93, transform: [{ scale: 0.985 }],
        });
        tile.props.onPress();
      }
      expect(onPressCategory.mock.calls.map(call => call[0])).toEqual([
        'walk', 'meal', 'health', 'grooming',
      ]);
      expect(onPressAll).not.toHaveBeenCalled();
      const iconSlots = renderer.root.findAll(node =>
        node.type === View &&
        StyleSheet.flatten(node.props.style)?.width === 40 &&
        StyleSheet.flatten(node.props.style)?.height === 40,
      );
      expect(iconSlots).toHaveLength(4);
      for (const slot of iconSlots) {
        expect(StyleSheet.flatten(slot.props.style).backgroundColor).toBeUndefined();
      }
      const outerGlass = renderer.root.findAll(node =>
        node.type === View && node.props.testID === 'home-reflective-fill',
      )[0];
      expect(StyleSheet.flatten(outerGlass.props.style).backgroundColor).toBe(
        HOME_FLOATING_WIDGET_MATERIAL.backgroundColor,
      );
      for (const id of ['reflection', 'glint']) {
        const decorations = renderer.root.findAll(node =>
          node.props.testID === `frequent-record-glass-${id}` && node.props.colors,
        );
        expect(decorations).toHaveLength(4);
        for (const decoration of decorations) {
          expect(decoration.props.pointerEvents).toBe('none');
          expect(decoration.props.accessible).toBe(false);
          expect(decoration.props.importantForAccessibility).toBe('no-hide-descendants');
          expect(StyleSheet.flatten(decoration.props.style).position).toBe('absolute');
        }
      }
      const reflection = renderer.root.findAll(node =>
        node.props.testID === 'frequent-record-glass-reflection' && node.props.colors,
      )[0];
      expect(reflection.props.colors).toEqual(HOME_FLOATING_WIDGET_REFLECTION.colors);
      expect(reflection.props.locations).toEqual(HOME_FLOATING_WIDGET_REFLECTION.locations);
      expect(renderer.root.findAll(node =>
        node.props.testID === 'frequent-record-glass-contact-shadow',
      )).toHaveLength(0);
      expect(frequentStyles.grid.rowGap).toBe(10);
      await act(async () => renderer.unmount());
    },
  );

  it('limits the oversized title treatment to the recommendation heading', async () => {
    let renderer: TestRenderer.ReactTestRenderer | undefined;
    await act(async () => {
      renderer = TestRenderer.create(
        <ThemeProvider theme={createTheme('light')}>
          <HomeSectionHeader
            title="우리 아이를 위한"
            emphasis={{ title: '추천 팁', color: '#2563EB' }}
            description={'아이의 건강한 하루를 위한\n맞춤형 팁을 확인해보세요.'}
            color="#174BA8"
            action={{
              onPress: jest.fn(),
              accessibilityLabel: '추천 팁 전체 보기',
            }}
          />
        </ThemeProvider>,
      );
    });
    if (!renderer) throw new Error('Recommendation heading missing');
    const titles = renderer.root.findAll(
      node => node.props.preset === 'unifiedTitle',
    );
    expect(
      titles.map(node => StyleSheet.flatten(node.props.style).fontSize),
    ).toEqual([22, 30]);
    expect(titles.every(node => node.props.styleOverridesPreset)).toBe(true);
    expect(titles.every(node => node.props.numberOfLines === undefined)).toBe(
      true,
    );
    expect(
      renderer.root.findAll(
        node =>
          node.props.preset === 'unifiedBody' &&
          node.props.children ===
            '아이의 건강한 하루를 위한\n맞춤형 팁을 확인해보세요.',
      ),
    ).not.toHaveLength(0);
    expect(source).toContain(
      "'일상에서 바로 써볼 수 있는 방법을 모았어요.'",
    );
    await act(async () => renderer?.unmount());
  });

  it('centers action text independently of the right-edge arrow', async () => {
    const onPress = jest.fn();
    let renderer: TestRenderer.ReactTestRenderer | undefined;
    await act(async () => {
      renderer = TestRenderer.create(
        <ThemeProvider theme={createTheme('light')}>
          <HomeSectionHeader
            title="우리 아이를 위한 추천 팁"
            color="#2563EB"
            action={{ onPress, accessibilityLabel: '추천 팁 전체 보기' }}
          />
        </ThemeProvider>,
      );
    });
    if (!renderer) throw new Error('Home header missing');
    const action = renderer.root.find(
      node =>
        node.props.accessibilityLabel === '추천 팁 전체 보기' &&
        typeof node.props.onPress === 'function',
    );
    expect(action.props.accessibilityLabel).toBe('추천 팁 전체 보기');
    expect(actionStyles.text).toMatchObject({
      textAlign: 'center',
      flexShrink: 1,
      fontSize: 14,
    });
    expect(actionStyles.compactButton).toMatchObject({
      minHeight: 48,
      borderWidth: 0,
      flexShrink: 1,
    });
    expect(
      renderer.root.findAll(node => node.props.name === 'chevron-right'),
    ).not.toHaveLength(0);
    const header = renderer.root.findAll(
      node => node.type === View && node.props.testID === 'home-section-header',
    )[0];
    expect(StyleSheet.flatten(header.props.style)).toMatchObject({
      width: '100%',
      alignItems: 'center',
    });
    action.props.onPress();
    expect(onPress).toHaveBeenCalledTimes(1);
    await act(async () => renderer?.unmount());
  });

  it('keeps all four record entries and their navigation under the raised surfaces', async () => {
    const onPressCategory = jest.fn();
    const onPressAll = jest.fn();
    let renderer: TestRenderer.ReactTestRenderer | undefined;
    await act(async () => {
      renderer = TestRenderer.create(
        <ThemeProvider theme={createTheme('light')}>
          <FrequentRecordsSection
            petTheme={buildPetThemePalette('#2563EB')}
            records={[]}
            recordStatus="ready"
            now={new Date('2026-09-30T00:00:00Z')}
            onPressCategory={onPressCategory}
            onPressAll={onPressAll}
          />
        </ThemeProvider>,
      );
    });
    if (!renderer) throw new Error('Frequent records missing');
    const buttons = renderer.root.findAll(
      node =>
        node.props.accessibilityRole === 'button' &&
        typeof node.props.onPress === 'function',
    );
    const entries = buttons.filter(
      (node, index, nodes) =>
        String(node.props.accessibilityLabel).includes('기록하기') &&
        nodes.findIndex(
          item =>
            item.props.accessibilityLabel === node.props.accessibilityLabel,
        ) === index,
    );
    expect(entries).toHaveLength(4);
    for (const entry of entries) entry.props.onPress();
    expect(onPressCategory.mock.calls.map(call => call[0])).toEqual([
      'walk',
      'meal',
      'health',
      'grooming',
    ]);
    expect(
      buttons.find(node => node.props.accessibilityLabel === '전체 기록 보기'),
    ).toBeUndefined();
    expect(onPressAll).not.toHaveBeenCalled();
    const sheens = renderer.root.findAll(
      node => node.props.testID === 'frequent-record-glass-reflection' && node.props.colors,
    );
    expect(sheens).toHaveLength(4);
    expect(sheens.every(node => node.props.pointerEvents === 'none')).toBe(
      true,
    );
    expect(renderer.root.findAll(
      node => node.props.testID === 'frequent-record-glass-contact-shadow',
    )).toHaveLength(0);
    await act(async () => {
      renderer?.update(
        <ThemeProvider theme={createTheme('light')}>
          <FrequentRecordsSection
            petTheme={buildPetThemePalette('#2563EB')}
            records={[
              {
                id: 'header-ready-record',
                petId: 'header-ready-pet',
                title: '산책',
                tags: [],
                imagePaths: [],
                category: 'walk',
                createdAt: '2026-09-30T00:00:00Z',
              },
            ]}
            recordStatus="ready"
            now={new Date('2026-09-30T00:00:00Z')}
            onPressCategory={onPressCategory}
            onPressAll={onPressAll}
          />
        </ThemeProvider>,
      );
    });
    expect(renderer.root.findAllByType(Text).some(node => node.props.children === '방금 전')).toBe(true);
    expect(renderer.root.findAllByType(MarkerText)).toHaveLength(0);
    renderer.root
      .find(
        node =>
          node.props.accessibilityLabel === '전체 기록 보기' &&
          typeof node.props.onPress === 'function',
      )
      .props.onPress();
    expect(onPressAll).toHaveBeenCalledTimes(1);
    await act(async () => renderer?.unmount());
  });

  it('hides actions only for confirmed empty data, not loading or errors', () => {
    expect(isHomeSectionConfirmedEmpty(true, 0)).toBe(true);
    expect(isHomeSectionConfirmedEmpty(false, 0)).toBe(false);
    expect(isHomeSectionConfirmedEmpty(true, null)).toBe(false);
    expect(isHomeSectionConfirmedEmpty(true, 1)).toBe(false);
    for (const status of [
      'idle',
      'loading',
      'refreshing',
      'loadingMore',
      'error',
    ]) {
      expect(isHomeSectionConfirmedEmpty(status === 'ready', 0)).toBe(false);
    }
    expect(source).toContain('scheduleItems={visibleScheduleItems}');
    expect(source).toContain("scheduleStatus === 'error'");
    expect(source).toContain(
      "isReady={recordStatus === 'ready' && scheduleStatus === 'ready'}",
    );
    expect(source).toContain("totalSummaryState.status === 'ready'");
    expect(source).toContain('currentMonthDiaryEntries.length,');
  });

  it('restores the real list button as soon as data is available', async () => {
    const onPress = jest.fn();
    let renderer!: TestRenderer.ReactTestRenderer;
    const renderHeader = (count: number) => (
      <ThemeProvider theme={createTheme('light')}>
        <HomeSectionHeader
          title="이번 달 누리 일기"
          color="#2563EB"
          hideAction={isHomeSectionConfirmedEmpty(true, count)}
          action={{ onPress, accessibilityLabel: '이번 달 일기 전체 보기' }}
        />
      </ThemeProvider>
    );
    await act(async () => {
      renderer = TestRenderer.create(renderHeader(0));
    });
    expect(
      renderer.root.findAllByProps({ testID: 'home-section-empty-status' })
        .length,
    ).toBe(0);
    expect(
      renderer.root.findAll(node => typeof node.props.onPress === 'function'),
    ).toHaveLength(0);
    await act(async () => {
      renderer.update(renderHeader(1));
    });
    expect(
      renderer.root.findAllByProps({ testID: 'home-section-empty-status' }),
    ).toHaveLength(0);
    renderer.root
      .find(
        node =>
          node.props.accessibilityLabel === '이번 달 일기 전체 보기' &&
          typeof node.props.onPress === 'function',
      )
      .props.onPress();
    expect(onPress).toHaveBeenCalledTimes(1);
    await act(async () => renderer.unmount());
  });

  it('opens only the embedded Home Community font boundary and keeps Weather fixed', () => {
    const communityPosition = source.indexOf('<CommunitySection');
    const openingBoundary = source.lastIndexOf(
      '<FixedTypographyBoundary>',
      communityPosition,
    );
    const closingBoundary = source.lastIndexOf(
      '</FixedTypographyBoundary>',
      communityPosition,
    );
    expect(openingBoundary).toBeLessThanOrEqual(closingBoundary);
    const weatherPosition = source.indexOf('<HomeWeatherSection\n');
    expect(
      source.lastIndexOf('<FixedTypographyBoundary>', weatherPosition),
    ).toBeGreaterThan(
      source.lastIndexOf('</FixedTypographyBoundary>', weatherPosition),
    );
    const tabs = fs.readFileSync(
      path.join(__dirname, '../src/navigation/AppTabsNavigator.tsx'),
      'utf8',
    );
    expect(tabs).toContain('<FixedTypographyBoundary>');
    expect(tabs).toContain('<Community');
    expect(source).not.toContain('건강관리 열기');
    expect(source).not.toContain('더보기');
  });
});
