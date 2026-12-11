import { useSeasonActionColors } from '../../app/theme/useSeasonActionColors';
import { ResponsiveNativeText as Text } from '../../app/ui/ResponsiveNativeText';
import { AppHeaderLayout } from '../../components/navigation/AppHeaderLayout';
import { HeaderHelpButton } from '../../components/navigation/HeaderHelpButton';
import { APP_HEADER } from '../../components/navigation/headerAppearance';
import LavenderCtaFill from '../../app/ui/LavenderCtaFill';
import { LAVENDER_CTA } from '../../app/theme/tokens/productAccent';
// 파일: src/screens/Weather/ActivityGuideScreen.tsx
// 역할:
// - 실내 활동 상세 가이드를 공통 화면 구조로 렌더링
// - 단계별 안내 후 기록 화면으로 자연스럽게 이동

import React, { useMemo } from 'react';
import { PRODUCT_CANVAS_COLOR } from '../../app/theme/tokens/colors';
import {
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import Feather from '../../components/icons/NuriFeatherIcon';
import MaterialCommunityIcons from '../../components/icons/NuriMaterialIcon';

import ActivityGuideHeroCard from '../../components/weather/ActivityGuideHeroCard';
import { MenuGlassSurface } from '../../components/common/MenuGlassSurface';
import { useEntryAwareBackAction } from '../../hooks/useEntryAwareBackAction';
import type { RootStackParamList } from '../../navigation/RootNavigator';
import { NEUTRAL_UI_PALETTE } from '../../services/pets/themePalette';
import {
  getIndoorActivityGuide,
  type IndoorActivityKey,
} from '../../services/weather/guide';

import { openMoreDrawer } from '../../store/uiStore';

type Nav = NativeStackNavigationProp<RootStackParamList, 'ActivityGuide'>;

export default function ActivityGuideScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const route = useRoute<{
    key: string;
    name: 'ActivityGuide';
    params: {
      guideKey: IndoorActivityKey;
      district?: string;
      entrySource?: 'home' | 'more' | 'stack';
    };
  }>();
  const guideKey = route.params?.guideKey ?? 'nosework';
  const district = route.params?.district?.trim() || '현재 위치';
  const guide = useMemo(() => getIndoorActivityGuide(guideKey), [guideKey]);

  const actionColors = useSeasonActionColors();
  const petTheme = { ...NEUTRAL_UI_PALETTE, primary: actionColors.main, deep: actionColors.main, tint: actionColors.sub, border: actionColors.main };
  const onPressBack = useEntryAwareBackAction({
    entrySource: route.params?.entrySource,
    onHome: () => {
      navigation.reset({
        index: 0,
        routes: [{ name: 'AppTabs', params: { screen: 'HomeTab' } }],
      });
    },
    onMore: () => {
      navigation.goBack();
      requestAnimationFrame(() => {
        openMoreDrawer();
      });
    },
    onFallback: () => {
      navigation.goBack();
    },
  });

  return (
    <SafeAreaView style={styles.safe}>
      <AppHeaderLayout descriptionHelp subtitle="아이의 컨디션에 맞는 활동을 준비해요" style={styles.header}>
        <View style={styles.headerSideSlot}>
          <TouchableOpacity
            activeOpacity={0.88}
            style={styles.backButton}
            onPress={onPressBack}
          >
            <Feather name="chevron-left" size={APP_HEADER.backIconSize} color="#102033" />
          </TouchableOpacity>
        </View>
        <Text style={[styles.headerTitle, APP_HEADER.title]}>{guide.title} 가이드</Text>
        <View style={[styles.headerSideSlot, styles.headerSideSlotRight]}><HeaderHelpButton topic="indoorActivity" /></View>
      </AppHeaderLayout>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: 96 + Math.max(insets.bottom, 18) },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <ActivityGuideHeroCard guide={guide} accentColor={petTheme.primary} />

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>놀이 순서</Text>
          <View style={styles.stepList}>
            {guide.steps.map((step, index) => (
              <View key={step.key} style={styles.stepRow}>
                <View style={styles.stepIconColumn}>
                  <View style={styles.stepIconCircle}>
                    <MenuGlassSurface radius={22} testID={`activity-step-glass-${step.key}`} />
                    <MaterialCommunityIcons
                      name={step.icon as never}
                      size={20}
                      color={petTheme.primary}
                    />
                  </View>
                  {index < guide.steps.length - 1 ? (
                    <View
                      style={[
                        styles.stepLine,
                        { backgroundColor: petTheme.border },
                      ]}
                    />
                  ) : null}
                </View>

                <View style={styles.stepTextWrap}>
                  <Text style={[styles.stepLabel, { color: petTheme.primary }]}>
                    STEP {index + 1}
                  </Text>
                  <Text style={styles.stepTitle}>{step.title}</Text>
                  <Text style={styles.stepDescription}>{step.description}</Text>
                </View>
              </View>
            ))}
          </View>
        </View>
      </ScrollView>

      <View
        style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 18) }]}
      >
        <MenuGlassSurface radius={0} backed testID="activity-guide-footer-glass" />
        <TouchableOpacity
          activeOpacity={0.92}
          style={[styles.primaryButton, { backgroundColor: petTheme.primary }]}
          onPress={() => {
            try {
              navigation.navigate('WeatherActivityRecord', {
                guideKey: guide.key,
                district,
                entrySource: 'stack',
              });
            } catch {
              // noop
            }
          }}
        >
          <LavenderCtaFill radius={styles.primaryButton.borderRadius} />
          <Text style={[styles.primaryButtonText, { color: LAVENDER_CTA.text }]}>활동 완료하고 기록하기</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: PRODUCT_CANVAS_COLOR,
  },
  header: {
    minHeight: 56,
    paddingHorizontal: 18,
    paddingTop: 8,
    paddingBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  headerSideSlot: {
    width: 40,
    minHeight: 40,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  headerSideSlotRight: {
    alignItems: 'flex-end',
  },
  backButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',



     ...APP_HEADER.title },
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 16,
    gap: 26,
  },
  section: {
    gap: 18,
  },
  sectionTitle: {
    fontSize: 15,
    lineHeight: 20,
    color: '#1B2434',
    fontWeight: '700',
  },
  stepList: {
    gap: 18,
  },
  stepRow: {
    flexDirection: 'row',
    gap: 14,
  },
  stepIconColumn: {
    alignItems: 'center',
  },
  stepIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepLine: {
    width: 2,
    flex: 1,
    backgroundColor: '#E4DEF1',
    marginTop: 8,
  },
  stepTextWrap: {
    flex: 1,
    paddingTop: 4,
    gap: 4,
  },
  stepLabel: {
    fontSize: 11,
    lineHeight: 15,
    color: '#B18EFF',
    fontWeight: '700',
  },
  stepTitle: {
    fontSize: 15,
    lineHeight: 20,
    color: '#1B2434',
    fontWeight: '700',
  },
  stepDescription: {
    fontSize: 13,
    lineHeight: 19,
    color: '#7C879A',
    fontWeight: '400',
  },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 14,
    paddingTop: 6,
    backgroundColor: 'transparent',
  },
  primaryButton: {
    height: 56,
    borderRadius: 28,
    backgroundColor: '#7A45F4',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryButtonText: {
    fontSize: 14,
    lineHeight: 19,
    color: '#FFFFFF',
    fontWeight: '700',
  },
});
