import { useSeasonActionColors } from '../../app/theme/useSeasonActionColors';
import { AppHeaderLayout } from '../../components/navigation/AppHeaderLayout';
import { HeaderHelpButton } from '../../components/navigation/HeaderHelpButton';
import { MenuGlassSurface, MENU_GLASS_FRAME } from '../../components/common/MenuGlassSurface';
import { APP_HEADER } from '../../components/navigation/headerAppearance';
import React, { useCallback, useMemo, useState } from 'react';
import {
  FlatList,
  Linking,
  Platform,
  RefreshControl,
  TouchableOpacity,
  View,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import Feather from '../../components/icons/NuriFeatherIcon';
import { useTheme } from 'styled-components/native';

import AppText from '../../app/ui/AppText';
import AnimalHospitalCard from '../../components/animalHospital/AnimalHospitalCard';
import Screen from '../../components/layout/Screen';
import LocationDiscoverySearchBar from '../../components/locationDiscovery/LocationDiscoverySearchBar';
import {
  LocationDiscoveryStatusCard,
  buildLocationPermissionCopy,
} from '../../components/locationDiscovery/LocationDiscoveryStatusCard';
import { styles } from '../../components/locationDiscovery/LocationDiscovery.styles';
import { useEntryAwareBackAction } from '../../hooks/useEntryAwareBackAction';
import { useAnimalHospitalDiscovery } from '../../hooks/useAnimalHospitalDiscovery';
import {
  selectAnimalHospitalListItems,
  type AnimalHospitalListMode,
} from '../../domains/animalHospital/presentation';
import type { AnimalHospitalPublicHospital } from '../../domains/animalHospital/types';
import type { RootStackParamList } from '../../navigation/RootNavigator';
import type { RootScreenRoute } from '../../navigation/types';
import { NEUTRAL_UI_PALETTE } from '../../services/pets/themePalette';

import { openMoreDrawer } from '../../store/uiStore';

type Nav = NativeStackNavigationProp<RootStackParamList>;
type Route = RootScreenRoute<'AnimalHospitalList'>;

export default function AnimalHospitalListScreen() {
  const navigation = useNavigation<Nav>();
  const route = useRoute<Route>();
  const theme = useTheme();
  const insets = useSafeAreaInsets();


  const [searchInput, setSearchInput] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');
  const listMode: AnimalHospitalListMode = 'nearby';

  const discoveryState = useAnimalHospitalDiscovery({
    query: submittedQuery,
    open24HoursOnly: false,
    exoticAnimalCareOnly: false,
  });
  const visibleItems = useMemo(
    () => selectAnimalHospitalListItems(discoveryState.items, listMode),
    [discoveryState.items, listMode],
  );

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

  const openDetail = useCallback(
    (item: AnimalHospitalPublicHospital) => {
      navigation.navigate('AnimalHospitalDetail', {
        item,
      });
    },
    [navigation],
  );

  const handleSubmitSearch = useCallback(() => {
    const normalized = searchInput.trim().replace(/\s+/g, ' ');
    setSubmittedQuery(normalized);
  }, [searchInput]);

  const handleChangeSearchInput = useCallback((value: string) => {
    setSearchInput(value);

    if (!value.trim()) {
      setSubmittedQuery('');
    }
  }, []);

  const renderItem = useCallback(
    ({ item }: { item: AnimalHospitalPublicHospital }) => (
      <AnimalHospitalCard item={item} onOpenDetail={openDetail} />
    ),
    [openDetail],
  );

  const keyExtractor = useCallback(
    (item: AnimalHospitalPublicHospital) => `animal-hospital:${item.id}`,
    [],
  );

  const listHeader = (
    <View style={styles.resultsListIntro}>
      <View style={[styles.locationInfoCard, MENU_GLASS_FRAME]}>
        <MenuGlassSurface radius={18} />
        <View
          style={[styles.locationIconWrap, { backgroundColor: petTheme.tint }]}
        >
          <Feather name="crosshair" size={18} color={petTheme.primary} />
        </View>
        <View style={styles.locationCopy}>
          <AppText preset="unifiedMeta" style={styles.locationSubtitle}>
            {discoveryState.scope.distanceLabel}
          </AppText>
          <AppText preset="unifiedBody" style={styles.locationTitle}>
            {discoveryState.scope.displayLabel}
          </AppText>
        </View>
      </View>
      {discoveryState.permission === 'granted' &&
      discoveryState.permissionAccuracy === 'approximate' ? (
        <LocationDiscoveryStatusCard surfaceVariant="menuGlass"
          icon="crosshair"
          title="정확한 위치 권한이 필요해요"
          body="현재 Android가 대략 위치만 허용하고 있어요. 앱에서 정확한 위치를 다시 요청할게요. 계속 대략 위치면 설정에서 정확한 위치를 켜 주세요."
          actionLabel="정확한 위치 요청"
          onPressAction={() => {
            discoveryState
              .requestPreciseRefresh()
              .then(grantedPrecise => {
                if (!grantedPrecise) {
                  Linking.openSettings().catch(() => {});
                }
              })
              .catch(() => {
                Linking.openSettings().catch(() => {});
              });
          }}
        />
      ) : discoveryState.permission === 'granted' &&
        discoveryState.hasWeakLocationSignal ? (
        <LocationDiscoveryStatusCard surfaceVariant="menuGlass"
          icon="navigation"
          title="GPS 신호가 약해요"
          body="최근 좌표로 먼저 병원을 보여주고 있어요. 실외나 창가에서 위치를 다시 확인하면 가까운순 정확도가 올라가요."
          actionLabel="위치 다시 확인"
          onPressAction={() => {
            discoveryState.refresh().catch(() => {});
          }}
        />
      ) : discoveryState.usingStaleLocation ? (
        <LocationDiscoveryStatusCard surfaceVariant="menuGlass"
          icon="clock"
          title="새 위치를 다시 확인해 주세요"
          body="저장된 이전 좌표는 거리 계산에 사용하지 않아요. 현재 위치가 확인되면 거리와 순서를 갱신해요."
          actionLabel="위치 다시 확인"
          onPressAction={() => {
            discoveryState.refresh().catch(() => {});
          }}
        />
      ) : null}
    </View>
  );

  return (
    <Screen noTopInset style={[styles.screen, { paddingBottom: insets.bottom }]}>
        <AppHeaderLayout testID="hospital-list-header" topInset={insets.top} descriptionHelp subtitle="아이와 방문할 주변 동물병원을 살펴봐요">
          <View style={{ width: APP_HEADER.targetSize }}>
            <TouchableOpacity
              activeOpacity={0.88}
              style={{ width: APP_HEADER.targetSize, height: APP_HEADER.targetSize, alignItems: 'center', justifyContent: 'center' }}
              accessibilityRole="button"
              accessibilityLabel="뒤로가기"
              onPress={onPressBack}
              hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}
            >
              <Feather
                name="chevron-left"
                size={APP_HEADER.backIconSize}
                color={theme.colors.textPrimary}
              />
            </TouchableOpacity>
          </View>
          <AppText styleOverridesPreset
            typographyRole="screenTitle"
            preset="unifiedTitle"
            style={[styles.headerTitle, APP_HEADER.title]}
          >
            우리동네 동물병원
          </AppText>
          <HeaderHelpButton topic="hospital" />
        </AppHeaderLayout>

      <View style={styles.container}>
        <LocationDiscoverySearchBar
          surfaceVariant="menuGlass"
          value={searchInput}
          onChangeText={handleChangeSearchInput}
          onSubmit={handleSubmitSearch}
          placeholder="병원명, 지역 검색"
          helperText={null}
          accentColor={petTheme.primary}
          loadingText={
            discoveryState.searching
              ? '검색 중'
              : discoveryState.loading
              ? '불러오는 중'
              : null
          }
        />

        <View style={styles.discoveryExperienceShell}>
          <View style={styles.resultsPanel}>
            {discoveryState.loading && discoveryState.items.length === 0 ? (
              <View style={styles.resultsEmptyWrap}>
                <LocationDiscoveryStatusCard surfaceVariant="menuGlass"
                  icon="clock"
                  loading
                  title="병원 목록을 준비하고 있어요"
                  body="현재 위치와 공개된 병원 정보를 확인한 뒤 보여드릴게요."
                />
              </View>
            ) : discoveryState.searching &&
              discoveryState.items.length === 0 ? (
              <View style={styles.resultsEmptyWrap}>
                <LocationDiscoveryStatusCard surfaceVariant="menuGlass"
                  icon="search"
                  loading
                  title="병원을 검색하고 있어요"
                  body="잠시만 기다려 주세요."
                />
              </View>
            ) : (
              <FlatList
                data={visibleItems}
                ListHeaderComponent={listHeader}
                ListEmptyComponent={discoveryState.error && discoveryState.items.length === 0 ? (
              <View style={styles.resultsEmptyWrap}>
                <LocationDiscoveryStatusCard surfaceVariant="menuGlass"
                  icon="alert-circle"
                  title="병원 후보를 불러오지 못했어요"
                  body={discoveryState.error}
                  actionLabel="다시 불러오기"
                  onPressAction={discoveryState.refresh}
                />
              </View>
            ) : discoveryState.items.length === 0 ? (
              <View style={styles.resultsEmptyWrap}>
                {submittedQuery.trim().length >= 2 ? (
                  <LocationDiscoveryStatusCard surfaceVariant="menuGlass"
                    icon="search"
                    title="검색 결과가 없어요"
                    body="병원명이나 지역명을 조금 바꿔 다시 검색해 보세요."
                  />
                ) : discoveryState.permission !== 'granted' ? (
                  <LocationDiscoveryStatusCard surfaceVariant="menuGlass"
                    icon="map-pin"
                    {...buildLocationPermissionCopy(discoveryState.permission)}
                  />
                ) : (
                  <LocationDiscoveryStatusCard surfaceVariant="menuGlass"
                    icon="map"
                    title="병원을 찾지 못했어요"
                    body="지역명으로 다시 검색해 보세요."
                  />
                )}
              </View>
            ) : (
              <View style={styles.resultsEmptyWrap}>
                <LocationDiscoveryStatusCard surfaceVariant="menuGlass"
                  icon="search"
                  title="조건에 맞는 병원이 없어요"
                  body="현재 위치 기준 가까운 병원을 다시 확인해 보세요."
                />
              </View>
            )}
                keyExtractor={keyExtractor}
                renderItem={renderItem}
                style={styles.resultsList}
                contentContainerStyle={styles.resultsListContent}
                showsVerticalScrollIndicator
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode={
                  Platform.OS === 'ios' ? 'interactive' : 'on-drag'
                }
                removeClippedSubviews={Platform.OS === 'android'}
                initialNumToRender={6}
                maxToRenderPerBatch={6}
                windowSize={7}
                refreshControl={
                  <RefreshControl
                    tintColor={petTheme.primary}
                    colors={[petTheme.primary]}
                    refreshing={discoveryState.refreshing}
                    onRefresh={() => {
                      discoveryState.refresh().catch(() => {});
                    }}
                  />
                }
              />
            )}
          </View>
        </View>
      </View>
    </Screen>
  );
}
