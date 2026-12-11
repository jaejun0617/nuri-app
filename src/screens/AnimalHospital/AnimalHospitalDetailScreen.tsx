import { APP_HEADER } from '../../components/navigation/headerAppearance';
import { AppHeaderLayout } from '../../components/navigation/AppHeaderLayout';
import { HeaderHelpButton } from '../../components/navigation/HeaderHelpButton';
import { MenuGlassSurface, MENU_GLASS_FRAME } from '../../components/common/MenuGlassSurface';
import { PRODUCT_CANVAS_COLOR } from '../../app/theme/tokens/colors';
import CtaButton, { CtaText } from '../../app/ui/CtaButton';
import React, { useCallback, useMemo } from 'react';
import { Linking, ScrollView, TouchableOpacity, View } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '../../components/icons/NuriFeatherIcon';
import { useTheme } from 'styled-components/native';

import AppText from '../../app/ui/AppText';
import Screen from '../../components/layout/Screen';
import WalkingTravelMetaRow from '../../components/locationDiscovery/WalkingTravelMetaRow';
import NativeLiteMapPreview from '../../components/maps/NativeLiteMapPreview';
import { buildAnimalHospitalDetailViewModel } from '../../domains/animalHospital/presentation';
import { hasUsableAnimalHospitalCoordinates } from '../../domains/animalHospital/trust';
import { createAnimalHospitalDetailStyles } from '../../components/animalHospital/styles';
import type { RootStackParamList } from '../../navigation/RootNavigator';
import type { RootScreenRoute } from '../../navigation/types';

type Nav = NativeStackNavigationProp<RootStackParamList>;
type Route = RootScreenRoute<'AnimalHospitalDetail'>;

export default function AnimalHospitalDetailScreen() {
  const navigation = useNavigation<Nav>();
  const route = useRoute<Route>();
  const theme = useTheme();
  const { bottom: bottomInset } = useSafeAreaInsets();
  const item = route.params?.item;
  const displayItem = item ?? null;
  const hasMapPreviewCoordinate = displayItem
    ? hasUsableAnimalHospitalCoordinates(
        displayItem.latitude,
        displayItem.longitude,
      )
    : false;
  const viewModel = useMemo(
    () =>
      displayItem ? buildAnimalHospitalDetailViewModel(displayItem) : null,
    [displayItem],
  );
  const styles = useMemo(
    () =>
      createAnimalHospitalDetailStyles(
        theme,
        viewModel?.trustTone ?? 'neutral',
      ),
    [theme, viewModel?.trustTone],
  );

  const goBack = useCallback(() => {
    navigation.goBack();
  }, [navigation]);
  const header = <AppHeaderLayout descriptionHelp subtitle="방문 전 병원 정보를 차분히 확인해요">
    <TouchableOpacity accessibilityRole="button" accessibilityLabel="뒤로가기" onPress={goBack}
      style={{ width: 48, height: 48, justifyContent: 'center', alignItems: 'center' }}>
      <Feather name="chevron-left" size={APP_HEADER.backIconSize} color={theme.colors.textPrimary} />
    </TouchableOpacity>
    <AppText preset="unifiedTitle" styleOverridesPreset style={[APP_HEADER.title, { flex: 1, textAlign: 'center' }]}>동물병원 상세</AppText>
    <HeaderHelpButton topic="hospital" />
  </AppHeaderLayout>;

  if (!displayItem || !viewModel) {
    return (
      <Screen style={[styles.screen, { backgroundColor: PRODUCT_CANVAS_COLOR }]}>
        <View style={styles.container}>
          {header}
          <View style={[styles.sectionCard, MENU_GLASS_FRAME]}>
            <MenuGlassSurface radius={20} />
            <AppText
              typographyRole="celebration"
              preset="unifiedTitle"
              style={styles.sectionTitle}
            >
              병원 정보를 찾을 수 없어요
            </AppText>
          </View>
        </View>
      </Screen>
    );
  }

  const callUri = displayItem.links.callUri;
  const mapLink =
    displayItem.links.externalMapUrl ?? displayItem.links.providerPlaceUrl;
  const operatingBadge = displayItem.operatingBadge;
  const operatingBadgeStyle =
    operatingBadge?.kind === 'open24'
      ? styles.operatingBadgeOpen24
      : operatingBadge?.kind === 'open'
      ? styles.operatingBadgeOpen
      : styles.operatingBadgeClosed;
  const operatingBadgeTextStyle =
    operatingBadge?.kind === 'open24'
      ? styles.operatingBadgeTextOpen24
      : operatingBadge?.kind === 'open'
      ? styles.operatingBadgeTextOpen
      : styles.operatingBadgeTextClosed;

  return (
    <Screen style={[styles.screen, { backgroundColor: PRODUCT_CANVAS_COLOR }]}>
      <View style={styles.container}>
        {header}

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: Math.max(32, bottomInset + 12), gap: 18 }}
        >
          <View testID="hospital-detail-glass" style={[styles.hero, MENU_GLASS_FRAME]}>
            <MenuGlassSurface radius={26} />
            <View style={styles.heroHeader}>
              <AppText preset="unifiedMeta" style={styles.eyebrow}>
                우리동네 동물병원
              </AppText>
              <AppText
                typographyRole="screenTitle"
                preset="unifiedTitle"
                style={styles.title}
              >
                {viewModel.title}
              </AppText>
            </View>

            <View style={styles.trustRow}>
              {operatingBadge ? (
                <View style={[styles.operatingBadge, operatingBadgeStyle]}>
                  <AppText
                    preset="unifiedMeta"
                    style={[styles.operatingBadgeText, operatingBadgeTextStyle]}
                  >
                    {operatingBadge.label}
                  </AppText>
                </View>
              ) : null}
              <View style={styles.trustBadge}>
                <AppText preset="unifiedMeta" style={styles.trustBadgeText}>
                  {viewModel.trustLabel}
                </AppText>
              </View>
              <AppText preset="unifiedMeta" style={styles.statusText}>
                {viewModel.statusSummary}
              </AppText>
            </View>

            <View style={styles.divider} />

            <View style={styles.infoBlock}>
              <View style={styles.infoRow}>
                <Feather
                  name="map-pin"
                  size={16}
                  color={theme.colors.textMuted}
                />
                <AppText preset="unifiedBody" style={styles.infoText}>
                  {viewModel.address}
                </AppText>
              </View>

              <WalkingTravelMetaRow
                distanceMeters={displayItem.distanceMeters}
              />

              <View style={styles.infoRow}>
                <Feather
                  name="phone"
                  size={16}
                  color={theme.colors.textMuted}
                />
                <AppText preset="unifiedBody" style={styles.infoText}>
                  {viewModel.phoneLabel}
                </AppText>
              </View>

              {viewModel.basisDateLabel ? (
                <View style={styles.infoRow}>
                  <Feather
                    name="calendar"
                    size={16}
                    color={theme.colors.textMuted}
                  />
                  <AppText preset="unifiedMeta" style={styles.subtleText}>
                    {viewModel.basisDateLabel}
                  </AppText>
                </View>
              ) : null}
            </View>

            <View style={styles.ctaRow}>
              {callUri ? (
                <CtaButton
                  role="primary"
                  activeOpacity={0.92}
                  style={styles.primaryCta}
                  onPress={() => {
                    Linking.openURL(callUri).catch(() => {});
                  }}
                >
                  <CtaText preset="unifiedBody" style={styles.primaryCtaText}>
                    전화하기
                  </CtaText>
                </CtaButton>
              ) : null}

              {mapLink ? (
                <CtaButton
                  role={callUri ? 'secondary' : 'primary'}
                  activeOpacity={0.92}
                  style={callUri ? styles.secondaryCta : styles.primaryCta}
                  onPress={() => {
                    Linking.openURL(mapLink).catch(() => {});
                  }}
                >
                  <CtaText
                    preset="unifiedBody"
                    style={
                      callUri ? styles.secondaryCtaText : styles.primaryCtaText
                    }
                  >
                    {displayItem.links.externalMapUrl
                      ? '길찾기'
                      : '지도에서 보기'}
                  </CtaText>
                </CtaButton>
              ) : null}
            </View>
          </View>

          <View testID="hospital-detail-location-section" style={styles.mapSection}>
            <View style={styles.mapSectionHeader}>
              <View style={styles.mapSectionCopy}>
                <AppText
                  typographyRole="sectionTitle"
                  preset="unifiedTitle"
                  style={styles.sectionTitle}
                >
                  위치
                </AppText>
                <AppText preset="unifiedMeta" style={styles.subtleText}>
                  지도 미리보기에서 위치를 확인하고 길찾기로 이어갈 수 있어요.
                </AppText>
              </View>
              {mapLink ? (
                <CtaButton
                  role="secondary"
                  activeOpacity={0.9}
                  style={styles.mapOpenButton}
                  onPress={() => {
                    Linking.openURL(mapLink).catch(() => {});
                  }}
                >
                  <CtaText
                    preset="unifiedMeta"
                    style={styles.mapOpenButtonText}
                  >
                    열기
                  </CtaText>
                </CtaButton>
              ) : null}
            </View>

            {hasMapPreviewCoordinate ? (
              <NativeLiteMapPreview
                latitude={displayItem.latitude}
                longitude={displayItem.longitude}
                title={`${displayItem.name} 위치 미리보기`}
                interactive
              />
            ) : (
              <View style={[styles.mapFallbackCard, MENU_GLASS_FRAME]}>
                <MenuGlassSurface radius={18} />
                <Feather
                  name="map-pin"
                  size={20}
                  color={theme.colors.textMuted}
                />
                <AppText preset="unifiedMeta" style={styles.subtleText}>
                  아직 좌표를 가져오지 못해 주소 기준으로 확인해 주세요.
                </AppText>
              </View>
            )}
          </View>
        </ScrollView>
      </View>
    </Screen>
  );
}
