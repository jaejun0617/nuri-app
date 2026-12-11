import { useSeasonActionColors } from '../../app/theme/useSeasonActionColors';
import NoticeArtwork from '../../components/common/NoticeArtwork';
import CtaButton, { CtaText } from '../../app/ui/CtaButton';
import { AppHeaderLayout } from '../../components/navigation/AppHeaderLayout';
import { APP_HEADER } from '../../components/navigation/headerAppearance';
import React, { useEffect, useRef, useState } from 'react';
import { Linking, ScrollView, TouchableOpacity, View } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '../../components/icons/NuriFeatherIcon';

import AppText from '../../app/ui/AppText';
import MarkerText from '../../app/ui/MarkerText';
import { useEffectiveSeason } from '../../app/providers/SeasonPreferenceProvider';
import SeasonalAmbientBackground from '../../components/common/SeasonalAmbientBackground';
import { usePetCareGuideDetail } from '../../hooks/usePetCareGuideDetail';
import type { RootStackParamList } from '../../navigation/RootNavigator';
import type { RootScreenRoute } from '../../navigation/types';
import { getAgeInMonthsFromBirthDate } from '../../services/guides/agePolicy';
import { buildGuideEventMetadata } from '../../services/guides/analytics';
import {
  formatGuideAgePolicyLabel,
  formatGuideTargetSpeciesLabel,
  getGuideCategoryLabel,
} from '../../services/guides/presentation';
import { recordPetCareGuideEvents } from '../../services/guides/service';
import { NEUTRAL_UI_PALETTE } from '../../services/pets/themePalette';
import { useAuthStore } from '../../store/authStore';
import { usePetStore } from '../../store/petStore';
import { styles } from './GuideDetailScreen.styles';
import type { GuideContentBlockRole } from '../../services/guides/types';

type Nav = NativeStackNavigationProp<RootStackParamList, 'GuideDetail'>;
type Route = RootScreenRoute<'GuideDetail'>;

export function getGuideContentBlockPresentation(
  role: GuideContentBlockRole,
  accent: { primary: string; tint: string; border: string; deep: string },
) {
  if (role === 'danger') {
    return {
      icon: 'alert-octagon' as const,
      backgroundColor: '#FFF1F2',
      borderColor: '#FDA4AF',
      color: '#9F1239',
    };
  }
  if (role === 'warning') {
    return {
      icon: 'alert-triangle' as const,
      backgroundColor: '#FFF8E8',
      borderColor: '#F4C96B',
      color: '#8A5700',
    };
  }
  if (role === 'tip') {
    return {
      icon: 'check-circle' as const,
      backgroundColor: accent.tint,
      borderColor: accent.border,
      color: accent.deep,
    };
  }
  if (role === 'important') {
    return {
      icon: 'info' as const,
      backgroundColor: accent.tint,
      borderColor: accent.primary,
      color: accent.deep,
    };
  }
  return {
    icon: 'circle' as const,
    backgroundColor: 'transparent',
    borderColor: 'transparent',
    color: '#0B1220',
  };
}

export default function GuideDetailScreen() {
  const route = useRoute<Route>();
  return <GuideArticle key={route.params.guideId} guideId={route.params.guideId} />;
}

function GuideArticle({ guideId }: { guideId: string }) {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const season = useEffectiveSeason();
  const selectedPet = usePetStore(s => {
    if (s.pets.length === 0) return null;
    if (!s.selectedPetId) return s.pets[0];
    return s.pets.find(pet => pet.id === s.selectedPetId) ?? s.pets[0];
  });
  const sessionUserId = useAuthStore(s => s.session?.user.id ?? null);
  const viewedSignatureRef = useRef('');
  const guideState = usePetCareGuideDetail(guideId);
  const geometry = useRef({ heroY: -1, titleBottom: -1, offset: 0, pinned: false });
  const [showArticleTitle, setShowArticleTitle] = useState(false);
  function updateHeader() {
    const g = geometry.current;
    // The title wrapper is relative to the hero, not the scroll content.
    const pinned = g.heroY >= 0 && g.titleBottom > 0 && g.offset >= g.heroY + g.titleBottom;
    if (g.pinned !== pinned) {
      g.pinned = pinned;
      setShowArticleTitle(pinned);
    }
  }
  const headerTopInset = Math.max(insets.top, 12);
  const ageInMonths = getAgeInMonthsFromBirthDate(selectedPet?.birthDate ?? null);
  const actionColors = useSeasonActionColors();
  const petTheme = { ...NEUTRAL_UI_PALETTE, primary: actionColors.main, deep: actionColors.main, tint: actionColors.sub, border: actionColors.main };

  useEffect(() => {
    if (!guideState.guide) return;
    const signature = `${sessionUserId ?? 'guest'}:${selectedPet?.id ?? 'no-pet'}:${guideState.guide.id}`;
    if (viewedSignatureRef.current === signature) return;
    viewedSignatureRef.current = signature;

    recordPetCareGuideEvents([
      {
        userId: sessionUserId,
        petId: selectedPet?.id ?? null,
        guideId: guideState.guide.id,
        eventType: 'detail_view',
        placement: 'guide-detail',
        contextSpeciesGroup: selectedPet?.species ?? null,
        contextSpeciesDetailKey: selectedPet?.speciesDetailKey ?? null,
        contextAgeInMonths: ageInMonths,
        metadata: buildGuideEventMetadata({
          guide: guideState.guide,
          source: 'guide-detail',
          context: {
            species: selectedPet?.species ?? null,
            speciesDetailKey: selectedPet?.speciesDetailKey ?? null,
            speciesDisplayName: selectedPet?.speciesDisplayName ?? null,
            birthDate: selectedPet?.birthDate ?? null,
            deathDate: selectedPet?.deathDate ?? null,
          },
        }),
      },
    ]).catch(() => {});
  }, [
    ageInMonths,
    guideState.guide,
    selectedPet?.birthDate,
    selectedPet?.deathDate,
    selectedPet?.id,
    selectedPet?.species,
    selectedPet?.speciesDetailKey,
    selectedPet?.speciesDisplayName,
    sessionUserId,
  ]);

  return (
    <SafeAreaView style={styles.screen} edges={['left', 'right', 'bottom']}>
      <SeasonalAmbientBackground season={season} appearance="light" />
      <AppHeaderLayout descriptionHelp="집사꿀팁 상세 안내" balanceHelpTitle={{ start: styles.headerSideSlot.width }} subtitle="아이에게 맞는 돌봄 이야기를 살펴봐요" style={[styles.topBar, { paddingTop: headerTopInset + 4 }]}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="가이드 목록으로 돌아가기"
          style={styles.headerBackButton}
          onPress={() => navigation.goBack()}
        >
          <Feather name="chevron-left" size={APP_HEADER.backIconSize} color="#102033" />
        </TouchableOpacity>
        <View style={styles.topBarTitleWrap}>
          <AppText
            accessibilityRole="header"
            numberOfLines={1}
            ellipsizeMode="tail"
            styleOverridesPreset
            preset="unifiedTitle"
            style={[styles.headerTitle, APP_HEADER.title]}
          >
            {showArticleTitle && guideState.guide ? guideState.guide.title : '집사 꿀팁 가이드'}
          </AppText>
        </View>
      </AppHeaderLayout>
      {guideState.loading ? (
        <View style={styles.emptyCard}>
          <Feather name="loader" size={28} color={petTheme.primary} />
          <AppText typographyRole="celebration" preset="unifiedTitle" style={styles.emptyTitle}>
            가이드를 불러오는 중이에요
          </AppText>
          <AppText preset="unifiedBody" style={styles.emptyDesc}>
            상세 콘텐츠를 차분히 정리하고 있어요.
          </AppText>
        </View>
      ) : !guideState.guide ? (
        <View style={styles.emptyCard}>
          {guideState.failed ? <NoticeArtwork name="retry" /> : <Feather name="alert-circle" size={28} color={petTheme.primary} />}
          <AppText typographyRole="celebration" preset="unifiedTitle" style={styles.emptyTitle}>
            {guideState.failed ? '가이드를 불러오지 못했어요' : '가이드를 찾지 못했어요'}
          </AppText>
          <AppText preset="unifiedBody" style={styles.emptyDesc}>
            {guideState.failed ? '잠시 후 다시 불러와 주세요.' : '비활성화되었거나 더 이상 제공되지 않는 콘텐츠일 수 있어요.'}
          </AppText>
          {guideState.failed && (
            <CtaButton role="primary" variant="seasonAccent" style={styles.retryButton} onPress={guideState.refresh}>
              <CtaText preset="unifiedMeta">다시 불러오기</CtaText>
            </CtaButton>
          )}
        </View>
      ) : (
        <ScrollView
          scrollEventThrottle={16}
          onScroll={({ nativeEvent }) => {
            geometry.current.offset = nativeEvent.contentOffset.y;
            updateHeader();
          }}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          <View
            testID="guide-detail-intro"
            style={[styles.heroCard, styles.heroBody]}
            onLayout={({ nativeEvent }) => {
              geometry.current.heroY = nativeEvent.layout.y;
              updateHeader();
            }}
          >
            <View style={styles.categoryBadge}>
              <AppText
                preset="unifiedMeta"
                style={[styles.categoryText, { color: petTheme.primary }]}
              >
                {getGuideCategoryLabel(guideState.guide.category)}
              </AppText>
            </View>
            <View
              testID="guide-detail-body-title"
              onLayout={({ nativeEvent: { layout } }) => {
                geometry.current.titleBottom = layout.y + layout.height;
                updateHeader();
              }}
            >
              <MarkerText accessibilityRole="header" preset="unifiedTitle" styleOverridesPreset style={styles.title}>
                {`“${guideState.guide.title}”`}
              </MarkerText>
            </View>
            <AppText preset="unifiedBody" style={styles.summary}>
              {guideState.guide.summary}
            </AppText>
          </View>

          <View style={styles.metaCard}>
            <AppText typographyRole="sectionTitle" preset="unifiedTitle" style={styles.sectionTitle}>
              대상 정보
            </AppText>
            <View style={styles.metaRow}>
              <View style={styles.metaChip}>
                <AppText preset="unifiedMeta" style={styles.metaChipText}>
                  {formatGuideTargetSpeciesLabel(guideState.guide.targetSpecies)}
                </AppText>
              </View>
              <View style={styles.metaChip}>
                <AppText preset="unifiedMeta" style={styles.metaChipText}>
                  {formatGuideAgePolicyLabel(guideState.guide.agePolicy)}
                </AppText>
              </View>
              {guideState.guide.tags.map(tag => (
                <View key={tag} style={styles.metaChip}>
                  <AppText preset="unifiedMeta" style={styles.metaChipText}>
                    #{tag}
                  </AppText>
                </View>
              ))}
            </View>
          </View>

          <View style={styles.bodyCard}>
            <AppText typographyRole="sectionTitle" preset="unifiedTitle" style={styles.sectionTitle}>
              상세 가이드
            </AppText>
            {guideState.guide.contentBlocks.map(block => {
              const presentation = getGuideContentBlockPresentation(
                block.role,
                petTheme,
              );
              const isNormal = block.role === 'normal';
              return (
                <View
                  key={block.id}
                  style={[
                    styles.contentBlock,
                    isNormal ? styles.contentBlockNormal : null,
                    !isNormal
                      ? {
                          backgroundColor: presentation.backgroundColor,
                          borderColor: presentation.borderColor,
                        }
                      : null,
                  ]}
                >
                  {!isNormal ? (
                    <Feather
                      name={presentation.icon}
                      size={18}
                      color={presentation.color}
                    />
                  ) : null}
                  <View style={styles.contentBlockCopy}>
                    {block.title ? (
                      <MarkerText
                        preset="unifiedBody"
                        style={[
                          styles.contentBlockTitle,
                          { color: presentation.color },
                        ]}
                      >
                        {`“${block.title}”`}
                      </MarkerText>
                    ) : null}
                    <AppText
                      preset="unifiedBody"
                      style={[
                        styles.bodyText,
                        !isNormal ? { color: presentation.color } : null,
                      ]}
                    >
                      {block.body}
                    </AppText>
                  </View>
                </View>
              );
            })}
          </View>

          {guideState.guide.sources.length > 0 ? (
            <View style={styles.sourceCard}>
              <AppText typographyRole="sectionTitle" preset="unifiedTitle" style={styles.sectionTitle}>
                참고 출처
              </AppText>
              {guideState.guide.sources.map(source => (
                <TouchableOpacity
                  key={`${source.label}:${source.url}`}
                  activeOpacity={0.8}
                  style={styles.sourceRow}
                  onPress={() => {
                    Linking.openURL(source.url).catch(() => {});
                  }}
                >
                  <View style={styles.sourceCopy}>
                    <AppText preset="unifiedBody" style={styles.sourceLabel}>
                      {source.label}
                    </AppText>
                    {source.publisher ? (
                      <AppText
                        preset="unifiedMeta"
                        style={styles.sourcePublisher}
                      >
                        {source.publisher}
                      </AppText>
                    ) : null}
                  </View>
                  <Feather
                    name="external-link"
                    size={16}
                    color={petTheme.primary}
                  />
                </TouchableOpacity>
              ))}
            </View>
          ) : null}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
