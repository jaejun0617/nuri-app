import { AppHeaderLayout } from '../../components/navigation/AppHeaderLayout';
import { HeaderHelpButton } from '../../components/navigation/HeaderHelpButton';
import { MenuGlassSurface, MENU_GLASS_FRAME } from '../../components/common/MenuGlassSurface';
import { APP_HEADER } from '../../components/navigation/headerAppearance';
import CtaButton, { CtaText } from '../../app/ui/CtaButton';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BackHandler,
  Linking,
  ScrollView,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  useFocusEffect,
  useNavigation,
  useRoute,
} from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import Feather from '../../components/icons/NuriFeatherIcon';

import AppText from '../../app/ui/AppText';
import ExpandableBodyText from '../../components/common/ExpandableBodyText';
import Screen from '../../components/layout/Screen';
import NativeLiteMapPreview from '../../components/maps/NativeLiteMapPreview';
import LocationDiscoveryCard from '../../components/locationDiscovery/LocationDiscoveryCard';
import WalkingTravelMetaRow from '../../components/locationDiscovery/WalkingTravelMetaRow';
import { styles } from '../../components/locationDiscovery/LocationDiscovery.styles';
import type { RootStackParamList } from '../../navigation/RootNavigator';
import type { RootScreenRoute } from '../../navigation/types';
import { openExternalMap } from '../../services/locationDiscovery/maps';
import { fetchWalkPoiDetailItem } from '../../services/locationDiscovery/walkPoiRpc';
import type { LocationDiscoveryItem } from '../../services/locationDiscovery/types';

type Nav = NativeStackNavigationProp<RootStackParamList>;
type DetailRoute = RootScreenRoute<'WalkSpotDetail'>;

export default function LocationDiscoveryDetailScreen() {
  const navigation = useNavigation<Nav>();
  const route = useRoute<DetailRoute>();
  const routeItem = route.params?.item;
  const resultItems = useMemo(
    () => route.params?.resultItems ?? [],
    [route.params?.resultItems],
  );
  const [resolvedItem, setResolvedItem] =
    useState<LocationDiscoveryItem | null>(routeItem ?? null);
  const [visibleRelatedCount, setVisibleRelatedCount] = useState(6);
  const item = resolvedItem ?? routeItem;

  const goBack = useCallback(() => {
    navigation.goBack();
  }, [navigation]);

  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener(
        'hardwareBackPress',
        () => {
          goBack();
          return true;
        },
      );

      return () => {
        subscription.remove();
      };
    }, [goBack]),
  );

  const relatedItems = useMemo(
    () =>
      item ? resultItems.filter(candidate => candidate.id !== item.id) : [],
    [item, resultItems],
  );
  const visibleRelatedItems = useMemo(
    () => relatedItems.slice(0, visibleRelatedCount),
    [relatedItems, visibleRelatedCount],
  );

  useEffect(() => {
    if (!routeItem) {
      setResolvedItem(null);
      return;
    }

    let isActive = true;
    setResolvedItem(routeItem);
    setVisibleRelatedCount(6);

    if (routeItem.source.provider !== 'walk_poi') {
      return () => {
        isActive = false;
      };
    }

    fetchWalkPoiDetailItem(routeItem)
      .then(nextItem => {
        if (isActive && nextItem) {
          setResolvedItem(nextItem);
          return;
        }

        if (isActive) {
          console.info(
            '[NURI-DEBUG] walk-poi-detail fallback',
            JSON.stringify({ reason: 'detail_not_found' }),
          );
        }
      })
      .catch(error => {
        const message = error instanceof Error ? error.message : 'unknown';
        console.info(
          '[NURI-DEBUG] walk-poi-detail fallback',
          JSON.stringify({ reason: 'poi_rpc_error', message }),
        );
      });

    return () => {
      isActive = false;
    };
  }, [routeItem]);

  if (!item) {
    return (
      <Screen style={styles.screen}>
        <View style={styles.container}>
          <AppHeaderLayout descriptionHelp subtitle="함께 걷기 전 장소 정보를 확인해요" style={styles.header}>
            <View style={styles.headerSideSlot}>
              <TouchableOpacity
                activeOpacity={0.88}
                style={styles.backButton}
                onPress={goBack}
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
              산책 장소 상세
            </AppText>
            <View style={[styles.headerSideSlot, styles.headerSideSlotRight]}><HeaderHelpButton topic="walkPlaces" /></View>
          </AppHeaderLayout>
          <View style={[styles.emptyCard, MENU_GLASS_FRAME]}>
            <MenuGlassSurface radius={22} />
            <AppText
              typographyRole="celebration"
              preset="unifiedTitle"
              style={styles.emptyTitle}
            >
              장소 정보를 찾을 수 없어요
            </AppText>
          </View>
        </View>
      </Screen>
    );
  }

  const onPressRelatedItem = (nextItem: LocationDiscoveryItem) => {
    navigation.push('WalkSpotDetail', {
      item: nextItem,
      resultItems,
    });
  };

  return (
    <Screen style={styles.screen}>
      <View style={styles.container}>
        <AppHeaderLayout descriptionHelp subtitle="함께 걷기 전 장소 정보를 확인해요" style={styles.header}>
          <View style={styles.headerSideSlot}>
            <TouchableOpacity
              activeOpacity={0.88}
              style={styles.backButton}
              onPress={goBack}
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
            산책 장소 상세
          </AppText>
          <View style={[styles.headerSideSlot, styles.headerSideSlotRight]}><HeaderHelpButton topic="walkPlaces" /></View>
        </AppHeaderLayout>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.detailScrollContent}
        >
          <View testID="walk-place-detail-glass" style={[styles.detailHero, MENU_GLASS_FRAME]}>
            <MenuGlassSurface radius={24} />
            <AppText preset="unifiedMeta" style={styles.detailCategory}>
              {item.categoryLabel}
            </AppText>
            <AppText
              typographyRole="screenTitle"
              preset="unifiedTitle"
              style={styles.detailTitle}
            >
              {item.name}
            </AppText>

            <View style={styles.detailMetaGrid}>
              <View style={styles.detailMetaRow}>
                <Feather name="map-pin" size={15} color="#7B8597" />
                <AppText preset="unifiedBody" style={styles.detailMetaText}>
                  {item.address}
                </AppText>
              </View>
              <WalkingTravelMetaRow
                distanceMeters={item.distanceMeters}
                estimatedMinutes={item.estimatedMinutes}
              />
            </View>

            <ExpandableBodyText
              text={item.description}
              textStyle={styles.detailDescription}
            />

            <View style={styles.detailActionRow}>
              <CtaButton
                role="secondary"
                activeOpacity={0.92}
                style={styles.primaryActionButton}
                onPress={() => {
                  openExternalMap({
                    latitude: item.latitude,
                    longitude: item.longitude,
                    label: item.name,
                  }).catch(() => {});
                }}
              >
                <CtaText
                  preset="unifiedBody"
                  style={styles.primaryActionButtonText}
                >
                  지도 보기
                </CtaText>
              </CtaButton>
              {item.placeUrl ? (
                <CtaButton
                  role="secondary"
                  activeOpacity={0.92}
                  style={styles.secondaryActionButton}
                  onPress={() => {
                    Linking.openURL(item.placeUrl!).catch(() => {});
                  }}
                >
                  <CtaText
                    preset="unifiedBody"
                    style={styles.secondaryActionButtonText}
                  >
                    장소 링크
                  </CtaText>
                </CtaButton>
              ) : null}
            </View>
          </View>

          <NativeLiteMapPreview
            latitude={item.latitude}
            longitude={item.longitude}
            title={`${item.name} 지도 미리보기`}
            overlayText={null}
          />

          {visibleRelatedItems.length > 0 ? (
            <View style={styles.relatedSection}>
              <View style={styles.relatedSectionHeader}>
                <AppText
                  typographyRole="sectionTitle"
                  preset="unifiedTitle"
                  style={styles.relatedSectionTitle}
                >
                  주변 산책 장소
                </AppText>
              </View>

              <View style={styles.relatedList}>
                {visibleRelatedItems.map(relatedItem => (
                  <LocationDiscoveryCard
                    key={`walk-related:${relatedItem.id}`}
                    item={relatedItem}
                    onPress={onPressRelatedItem}
                  />
                ))}
              </View>
              {visibleRelatedItems.length < relatedItems.length ? (
                <CtaButton
                  role="secondary"
                  activeOpacity={0.9}
                  style={styles.secondaryActionButton}
                  onPress={() => {
                    setVisibleRelatedCount(current => current + 6);
                  }}
                >
                  <CtaText
                    preset="unifiedBody"
                    style={styles.secondaryActionButtonText}
                  >
                    더보기
                  </CtaText>
                </CtaButton>
              ) : null}
            </View>
          ) : null}
        </ScrollView>
      </View>
    </Screen>
  );
}
