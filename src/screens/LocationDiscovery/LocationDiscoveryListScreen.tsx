import { useSeasonActionColors } from '../../app/theme/useSeasonActionColors';
import { AppHeaderLayout } from '../../components/navigation/AppHeaderLayout';
import { HeaderHelpButton } from '../../components/navigation/HeaderHelpButton';
import { MenuGlassSurface, MENU_GLASS_FRAME } from '../../components/common/MenuGlassSurface';
import { APP_HEADER } from '../../components/navigation/headerAppearance';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Platform,
  RefreshControl,
  TouchableOpacity,
  View,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import Feather from '../../components/icons/NuriFeatherIcon';

import AppText from '../../app/ui/AppText';
import Screen from '../../components/layout/Screen';
import LocationDiscoveryCard from '../../components/locationDiscovery/LocationDiscoveryCard';
import LocationDiscoverySearchBar from '../../components/locationDiscovery/LocationDiscoverySearchBar';
import {
  LocationDiscoveryStatusCard,
  buildLocationPermissionCopy,
} from '../../components/locationDiscovery/LocationDiscoveryStatusCard';
import { styles } from '../../components/locationDiscovery/LocationDiscovery.styles';
import { useEntryAwareBackAction } from '../../hooks/useEntryAwareBackAction';
import { useLocationDiscovery } from '../../hooks/useLocationDiscovery';
import { useRecentPersonalSearches } from '../../hooks/useRecentPersonalSearches';
import type { RootStackParamList } from '../../navigation/RootNavigator';
import type { RootScreenRoute } from '../../navigation/types';
import type {
  LocationDiscoveryItem,
  LocationDiscoverySortOption,
} from '../../services/locationDiscovery/types';
import { compareNullableDistanceMeters } from '../../services/locationDiscovery/travelMetrics';
import { NEUTRAL_UI_PALETTE } from '../../services/pets/themePalette';

import { openMoreDrawer } from '../../store/uiStore';

type Nav = NativeStackNavigationProp<RootStackParamList>;
type WalkRoute = RootScreenRoute<'WalkSpotList'>;

function parseInitialCoordinate(
  value: number | string | undefined,
): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }

  if (typeof value !== 'string') {
    return null;
  }

  const parsed = Number(value.trim());
  return Number.isFinite(parsed) ? parsed : null;
}

function buildCoordinateOverride(
  params: WalkRoute['params'],
): Parameters<typeof useLocationDiscovery>[0]['coordinateOverride'] {
  const latitude = parseInitialCoordinate(params?.initialLatitude);
  const longitude = parseInitialCoordinate(params?.initialLongitude);
  if (latitude === null || longitude === null) {
    return null;
  }
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
    return null;
  }

  const label = params?.initialLocationLabel?.trim() || '선택 위치';
  return { latitude, longitude, label };
}

function sortWalkItems(
  items: ReadonlyArray<LocationDiscoveryItem>,
  sortOrder: LocationDiscoverySortOption,
) {
  if (sortOrder === 'recommended') {
    return [...items];
  }

  const nextItems = [...items];
  nextItems.sort((left, right) => {
    const distanceComparison = compareNullableDistanceMeters(
      left.distanceMeters,
      right.distanceMeters,
      sortOrder === 'distance-desc' ? 'descending' : 'ascending',
    );
    if (distanceComparison !== 0) {
      return distanceComparison;
    }

    return left.name.localeCompare(right.name, 'ko');
  });

  return nextItems;
}

function WalkLoadingSkeleton() {
  return (
    <View style={styles.resultsLoadingWrap}>
      {[0, 1, 2].map(index => (
        <View key={`walk-loading-${index}`} style={[styles.resultsLoadingCard, MENU_GLASS_FRAME]}>
          <MenuGlassSurface radius={18} />
          <View style={styles.resultsLoadingBody}>
            <View
              style={[
                styles.resultsLoadingLine,
                styles.resultsLoadingLineShort,
              ]}
            />
            <View style={styles.resultsLoadingLine} />
            <View
              style={[
                styles.resultsLoadingLine,
                styles.resultsLoadingLineMedium,
              ]}
            />
          </View>
        </View>
      ))}
      <AppText preset="unifiedMeta" style={styles.resultsLoadingText}>
        주변 산책 장소를 정리하고 있어요.
      </AppText>
    </View>
  );
}

export default function LocationDiscoveryListScreen() {
  const navigation = useNavigation<Nav>();
  const route = useRoute<WalkRoute>();
  const insets = useSafeAreaInsets();


  const recentSearches = useRecentPersonalSearches('walk');
  const listRef = useRef<FlatList<LocationDiscoveryItem> | null>(null);
  const [searchInput, setSearchInput] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');
  const [sortOrder, setSortOrder] =
    useState<LocationDiscoverySortOption>('recommended');
  const coordinateOverride = useMemo(
    () => buildCoordinateOverride(route.params),
    [route.params],
  );

  const discoveryState = useLocationDiscovery({
    domain: 'walk',
    query: submittedQuery,
    coordinateOverride,
  });

  const actionColors = useSeasonActionColors();
  const petTheme = { ...NEUTRAL_UI_PALETTE, primary: actionColors.main, deep: actionColors.main, tint: actionColors.sub, border: actionColors.main };
  const sortedItems = useMemo(
    () => sortWalkItems(discoveryState.items, sortOrder),
    [discoveryState.items, sortOrder],
  );
  const locationTitle = useMemo(() => {
    return (
      discoveryState.scope?.displayLabel ??
      discoveryState.district ??
      '현재 위치를 확인하는 중'
    );
  }, [discoveryState.district, discoveryState.scope?.displayLabel]);
  const locationSubtitle = useMemo(() => {
    if (discoveryState.loading || discoveryState.refreshing) {
      return '새 위치를 빠르게 확인하고 있어요';
    }

    if (submittedQuery.trim().length >= 2) {
      return discoveryState.hasFreshLocation
        ? '검색어와 현재 위치를 함께 참고하고 있어요'
        : '검색어 기준 · 위치 확인 후 거리 표시';
    }

    return discoveryState.hasFreshLocation
      ? '현재 위치 기준'
      : '위치 확인 후 거리 표시';
  }, [
    submittedQuery,
    discoveryState.hasFreshLocation,
    discoveryState.loading,
    discoveryState.refreshing,
  ]);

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
    (item: LocationDiscoveryItem) => {
      navigation.navigate('WalkSpotDetail', {
        item,
        resultItems: sortedItems,
      });
    },
    [navigation, sortedItems],
  );

  const handleSubmitSearch = useCallback(() => {
    const normalized = searchInput.trim().replace(/\s+/g, ' ');
    if (normalized.length >= 2) {
      recentSearches.save(normalized).catch(() => {});
    }
    setSubmittedQuery(normalized);
  }, [recentSearches, searchInput]);

  const handleChangeSearchInput = useCallback((value: string) => {
    setSearchInput(value);

    if (!value.trim()) {
      setSubmittedQuery('');
    }
  }, []);

  const renderItem = useCallback(
    ({ item }: { item: LocationDiscoveryItem }) => (
      <LocationDiscoveryCard
        item={item}
        onPress={openDetail}
        onPressDetail={openDetail}
        layout="compact"
      />
    ),
    [openDetail],
  );

  const keyExtractor = useCallback(
    (item: LocationDiscoveryItem) => `walk:${item.id}`,
    [],
  );

  const listHeader = (
    <View style={styles.resultsListIntro}>
      <View style={[styles.locationInfoCard, MENU_GLASS_FRAME]}>
        <MenuGlassSurface radius={18} />
        <View
          style={[styles.locationIconWrap, { backgroundColor: petTheme.tint }]}
        >
          <Feather name="map-pin" size={18} color={petTheme.primary} />
        </View>
        <View style={styles.locationCopy}>
          <AppText preset="unifiedMeta" style={styles.locationSubtitle}>
            {locationSubtitle}
          </AppText>
          <AppText preset="unifiedBody" style={styles.locationTitle}>
            {locationTitle}
          </AppText>
        </View>
      </View>

      <View style={styles.filterSection}>
        <View style={styles.sortRow}>
          {(
            [
              ['recommended', '신뢰 우선'],
              ['distance-asc', '가까운순'],
              ['distance-desc', '먼순'],
            ] as const
          ).map(([value, label]) => {
            const selected = sortOrder === value;
            return (
              <TouchableOpacity
                key={value}
                activeOpacity={0.9}
                style={[
                  styles.sortChip,
                  selected
                    ? [
                        styles.sortChipSelected,
                        {
                          borderColor: petTheme.border,
                          backgroundColor: petTheme.tint,
                        },
                      ]
                    : null,
                ]}
                onPress={() => {
                  setSortOrder(value);
                }}
              >
                <AppText
                  preset="unifiedMeta"
                  style={[
                    styles.sortChipText,
                    selected
                      ? [
                          styles.sortChipTextSelected,
                          { color: petTheme.primary },
                        ]
                      : null,
                  ]}
                >
                  {label}
                </AppText>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    </View>
  );

  return (
    <Screen noTopInset style={styles.screen}>
        <AppHeaderLayout testID="walk-place-list-header" topInset={insets.top} descriptionHelp subtitle="아이와 걸어볼 주변 장소를 살펴봐요">
          <View style={{ width: APP_HEADER.targetSize }}>
            <TouchableOpacity
              activeOpacity={0.88}
              style={{ width: APP_HEADER.targetSize, height: APP_HEADER.targetSize, alignItems: 'center', justifyContent: 'center' }}
              accessibilityRole="button"
              accessibilityLabel="뒤로가기"
              onPress={onPressBack}
              hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}
            >
              <Feather name="chevron-left" size={APP_HEADER.backIconSize} color="#102033" />
            </TouchableOpacity>
          </View>
          <AppText styleOverridesPreset
            typographyRole="screenTitle"
            preset="unifiedTitle"
            style={[styles.headerTitle, APP_HEADER.title]}
          >
            우리동네 산책 리스트
          </AppText>
          <HeaderHelpButton topic="walkPlaces" />
        </AppHeaderLayout>

      <View style={styles.container}>
        <LocationDiscoverySearchBar
          surfaceVariant="menuGlass"
          value={searchInput}
          onChangeText={handleChangeSearchInput}
          onSubmit={handleSubmitSearch}
          placeholder="공원, 산책로, 지역 검색"
          helperText={null}
          accentColor={petTheme.primary}
          loadingColor={petTheme.primary}
          loadingText={
            discoveryState.searching
              ? '검색 중'
              : discoveryState.loading
              ? '불러오는 중'
              : null
          }
        />

        {recentSearches.searches.length ? (
          <View style={styles.recentSearchSection}>
            <View style={styles.recentSearchHeader}>
              <AppText
                typographyRole="sectionTitle"
                preset="unifiedTitle"
                style={styles.recentSearchTitle}
              >
                최근 검색
              </AppText>
              <TouchableOpacity
                activeOpacity={0.88}
                style={styles.recentSearchClearButton}
                onPress={() => {
                  recentSearches.clear().catch(() => {});
                }}
              >
                <AppText
                  preset="unifiedMeta"
                  style={styles.recentSearchClearButtonText}
                >
                  지우기
                </AppText>
              </TouchableOpacity>
            </View>
            <View style={styles.recentSearchChipRow}>
              {recentSearches.searches.map(entry => (
                <TouchableOpacity
                  key={`walk:recent:${entry.query}`}
                  activeOpacity={0.9}
                  style={[styles.recentSearchChip, { backgroundColor: actionColors.sub }]}
                  onPress={() => {
                    setSearchInput(entry.query);
                    setSubmittedQuery(entry.query);
                    recentSearches.save(entry.query).catch(() => {});
                  }}
                >
                  <AppText
                    preset="unifiedMeta"
                    style={[styles.recentSearchChipText, { color: actionColors.main }]}
                  >
                    {entry.query}
                  </AppText>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        ) : null}

        <View style={styles.discoveryExperienceShell}>
          <View style={styles.resultsPanel}>
            {discoveryState.loading && sortedItems.length === 0 ? (
              <WalkLoadingSkeleton />
            ) : (
              <FlatList
                ref={listRef}
                data={sortedItems}
                ListHeaderComponent={listHeader}
                ListEmptyComponent={discoveryState.error ? (
              <View style={styles.resultsEmptyWrap}>
                <LocationDiscoveryStatusCard surfaceVariant="menuGlass"
                  icon="alert-circle"
                  title="산책 장소를 불러오지 못했어요"
                  body={discoveryState.error}
                  actionLabel="다시 불러오기"
                  onPressAction={discoveryState.refresh}
                />
              </View>
            ) : (
              <View style={styles.resultsEmptyWrap}>
                {submittedQuery.trim().length >= 2 ? (
                  <LocationDiscoveryStatusCard surfaceVariant="menuGlass"
                    icon="search"
                    title="검색 결과가 없어요"
                    body="검색어를 조금 바꾸거나 지역명과 함께 다시 검색해 보세요."
                  />
                ) : discoveryState.permission !== 'granted' ? (
                  <LocationDiscoveryStatusCard surfaceVariant="menuGlass"
                    icon="map-pin"
                    {...buildLocationPermissionCopy(discoveryState.permission)}
                  />
                ) : (
                  <LocationDiscoveryStatusCard surfaceVariant="menuGlass"
                    icon="map"
                    title="현재 위치 주변 산책 장소를 아직 찾지 못했어요"
                    body="현재 위치를 다시 확인하거나 검색으로 직접 산책 장소를 찾아보세요."
                  />
                )}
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
                scrollEventThrottle={16}
                initialNumToRender={6}
                maxToRenderPerBatch={6}
                windowSize={7}
                onScrollToIndexFailed={({ index }) => {
                  listRef.current?.scrollToOffset({
                    offset: Math.max(index, 0) * 172,
                    animated: true,
                  });
                }}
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
