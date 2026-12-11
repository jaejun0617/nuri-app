import { useSeasonActionColors } from '../../app/theme/useSeasonActionColors';
import { AppHeaderLayout } from '../../components/navigation/AppHeaderLayout';
import { APP_HEADER } from '../../components/navigation/headerAppearance';
import AppTextInput from '../../app/ui/AppTextInput';
import React, {
  startTransition,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  BackHandler,
  FlatList,
  Keyboard,
  Platform,
  Pressable,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '../../components/icons/NuriFeatherIcon';
import NuriSemanticIcon from '../../components/icons/NuriSemanticIcon';

import AppText from '../../app/ui/AppText';
import GuideListCard from '../../components/guides/GuideListCard';
import { HomeFrostedGlass } from '../../components/home/HomeFrostedGlass';
import SeasonalAmbientBackground from '../../components/common/SeasonalAmbientBackground';
import { useEffectiveSeason } from '../../app/providers/SeasonPreferenceProvider';
import { useEntryAwareBackAction } from '../../hooks/useEntryAwareBackAction';
import { useGuidePopularSearches } from '../../hooks/useGuidePopularSearches';
import { usePetCareGuideCatalog } from '../../hooks/usePetCareGuideCatalog';
import { usePetCareGuideSearch } from '../../hooks/usePetCareGuideSearch';
import { useRecentPetCareGuideSearches } from '../../hooks/useRecentPetCareGuideSearches';
import type { RootStackParamList } from '../../navigation/RootNavigator';
import type { RootScreenRoute } from '../../navigation/types';
import { NEUTRAL_UI_PALETTE } from '../../services/pets/themePalette';
import { deriveCanonicalPetSpeciesKey } from '../../services/pets/species';
import { getAgeInMonthsFromBirthDate } from '../../services/guides/agePolicy';
import { buildGuideEventMetadata } from '../../services/guides/analytics';
import {
  getGuideDataSourceDescription,
  getGuideDataSourceLabel,
} from '../../services/guides/source';
import { isLocalGuideSeedGuide } from '../../services/guides/seed';
import {
  filterPetCareGuidesForListAudience,
  recordPetCareGuideEvents,
  rankPetCareGuidesForList,
} from '../../services/guides/service';
import type { PetCareGuide } from '../../services/guides/types';
import { useAuthStore } from '../../store/authStore';
import { usePetStore } from '../../store/petStore';
import { openMoreDrawer } from '../../store/uiStore';
import { styles } from './GuideListScreen.styles';

type Nav = NativeStackNavigationProp<RootStackParamList, 'GuideList'>;
type Route = RootScreenRoute<'GuideList'>;
const ItemSeparator = () => <View style={styles.separator} />;

export default function GuideListScreen() {
  const navigation = useNavigation<Nav>();
  const route = useRoute<Route>();
  const insets = useSafeAreaInsets();
  const season = useEffectiveSeason();
  const pets = usePetStore(s => s.pets);
  const selectedPetId = usePetStore(s => s.selectedPetId);
  const sessionUserId = useAuthStore(s => s.session?.user.id ?? null);
  const catalogState = usePetCareGuideCatalog();
  const recentSearchState = useRecentPetCareGuideSearches();

  const [searchVisible, setSearchVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [recentSearchesExpanded, setRecentSearchesExpanded] = useState(false);
  const [popularSearchesExpanded, setPopularSearchesExpanded] = useState(false);
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const listRef = useRef<FlatList<PetCareGuide>>(null);
  const catalogOffset = useRef({ petId: selectedPetId, y: 0 });
  const restoreCatalog = useRef(false);

  const selectedPet = useMemo(() => {
    if (pets.length === 0) return null;
    if (!selectedPetId) return pets[0];
    return pets.find(pet => pet.id === selectedPetId) ?? pets[0];
  }, [pets, selectedPetId]);

  const species = selectedPet?.species ?? null;
  const speciesKey = useMemo(
    () =>
      selectedPet
        ? deriveCanonicalPetSpeciesKey({
            species: selectedPet.species,
            speciesKey: selectedPet.speciesKey,
            speciesDetailKey: selectedPet.speciesDetailKey,
            speciesDisplayName: selectedPet.speciesDisplayName,
            breed: selectedPet.breed,
          })
        : null,
    [selectedPet],
  );
  const actionColors = useSeasonActionColors();
  const petTheme = { ...NEUTRAL_UI_PALETTE, primary: actionColors.main, deep: actionColors.main, tint: actionColors.sub, border: actionColors.main };
  const speciesDetailKey = selectedPet?.speciesDetailKey ?? null;
  const speciesDisplayName = selectedPet?.speciesDisplayName ?? null;
  const birthDate = selectedPet?.birthDate ?? null;
  const ageInMonths = useMemo(
    () => getAgeInMonthsFromBirthDate(birthDate),
    [birthDate],
  );

  const filteredCatalogGuides = useMemo(
    () =>
      filterPetCareGuidesForListAudience(catalogState.guides, {
        species,
        speciesKey,
        speciesDetailKey,
        speciesDisplayName,
        birthDate,
      }),
    [
      birthDate,
      catalogState.guides,
      species,
      speciesKey,
      speciesDetailKey,
      speciesDisplayName,
    ],
  );
  const rankedGuides = useMemo(
    () =>
      rankPetCareGuidesForList(filteredCatalogGuides, {
        species,
        speciesKey,
        speciesDetailKey,
        speciesDisplayName,
        birthDate,
      }),
    [
      birthDate,
      filteredCatalogGuides,
      species,
      speciesKey,
      speciesDetailKey,
      speciesDisplayName,
    ],
  );
  const rankedGuideSignature = useMemo(
    () =>
      rankedGuides
        .map(
          guide => `${guide.id}:${guide.updatedAt}:${guide.priority}:${guide.sortOrder}`,
        )
        .join('|'),
    [rankedGuides],
  );
  const trimmedSearchQuery = !searchVisible ? '' : deferredSearchQuery.trim();
  const hasSearchQuery = trimmedSearchQuery.length > 0;
  const searchState = usePetCareGuideSearch({
    query: trimmedSearchQuery,
    species: speciesKey,
    ageInMonths,
    fallbackCatalog: rankedGuides,
    catalogSignature: rankedGuideSignature,
    enabled: hasSearchQuery,
  });
  const popularSearchState = useGuidePopularSearches({
    species: speciesKey,
    fallbackCatalog: rankedGuides,
    catalogSignature: rankedGuideSignature,
    enabled: searchVisible,
  });

  const visibleGuides = hasSearchQuery ? searchState.guides : rankedGuides;
  const recentKeywords = useMemo(
    () => recentSearchState.searches.map(entry => entry.query),
    [recentSearchState.searches],
  );
  const popularKeywords = useMemo(
    () =>
      popularSearchState.keywords
        .map(item => item.keyword)
        .filter(keyword => !recentKeywords.includes(keyword))
        .slice(0, 6),
    [popularSearchState.keywords, recentKeywords],
  );
  const audienceLabel = useMemo(() => {
    return selectedPet?.speciesDisplayName?.trim() || '선택한 반려동물';
  }, [selectedPet?.speciesDisplayName]);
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
  const catalogSourceLabel = useMemo(() => {
    return getGuideDataSourceLabel(catalogState.source);
  }, [catalogState.source]);

  const closeSearch = useCallback(() => {
    Keyboard.dismiss();
    restoreCatalog.current = true;
    setSearchVisible(false);
    setSearchQuery('');
  }, []);

  useFocusEffect(useCallback(() => {
    if (!searchVisible) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      closeSearch();
      return true;
    });
    return () => subscription.remove();
  }, [closeSearch, searchVisible]));

  useEffect(() => {
    if (searchVisible) return;
    if (!searchQuery) return;

    setSearchQuery('');
  }, [searchQuery, searchVisible]);

  useEffect(() => {
    if (!searchVisible) {
      setRecentSearchesExpanded(false);
      setPopularSearchesExpanded(false);
    }
  }, [searchVisible]);

  const rememberSearchQuery = useCallback(
    async (value: string) => {
      const normalized = value.trim().replace(/\s+/g, ' ');
      if (!normalized) return null;
      await recentSearchState.save(normalized);
      return normalized;
    },
    [recentSearchState],
  );

  const applySearchKeyword = useCallback(
    (value: string) => {
      const normalized = value.trim().replace(/\s+/g, ' ');
      if (!normalized) return;

      recentSearchState.save(normalized).catch(() => {});
      setSearchVisible(true);
      setSearchQuery(normalized);
    },
    [recentSearchState],
  );

  const onPressGuide = useCallback(
    (guideId: string) => {
      const guide = visibleGuides.find(item => item.id === guideId) ?? null;
      const resultRank = guide
        ? visibleGuides.findIndex(item => item.id === guideId) + 1
        : null;

      if (trimmedSearchQuery) {
        rememberSearchQuery(trimmedSearchQuery).catch(() => {});
      }

      recordPetCareGuideEvents([
        {
          userId: sessionUserId,
          petId: selectedPet?.id ?? null,
          guideId,
          eventType: 'list_click',
          placement: 'guide-list',
          searchQuery: trimmedSearchQuery || null,
          contextSpeciesGroup: species,
          contextSpeciesDetailKey: speciesDetailKey,
          contextAgeInMonths: ageInMonths,
          metadata: guide
            ? buildGuideEventMetadata({
                guide,
                source: trimmedSearchQuery ? 'guide-search' : 'guide-list',
                searchSource: trimmedSearchQuery ? searchState.source : null,
                searchQuery: trimmedSearchQuery || null,
                resultRank,
                context: {
                  species,
                  speciesDetailKey,
                  speciesDisplayName,
                  birthDate,
                  deathDate: selectedPet?.deathDate ?? null,
                },
              })
            : undefined,
        },
      ]).catch(() => {});

      if (trimmedSearchQuery) Keyboard.dismiss();
      navigation.navigate('GuideDetail', { guideId });
    },
    [
      ageInMonths,
      navigation,
      rememberSearchQuery,
      selectedPet?.id,
      selectedPet?.deathDate,
      sessionUserId,
      speciesDisplayName,
      species,
      speciesDetailKey,
      birthDate,
      searchState.source,
      trimmedSearchQuery,
      visibleGuides,
    ],
  );

  const renderItem = useCallback(
    ({ item }: { item: (typeof visibleGuides)[number] }) => (
      <GuideListCard
        guide={item}
        season={season}
        onPress={onPressGuide}
        debugBadgeText={
          __DEV__ && catalogState.source === 'local-seed' && isLocalGuideSeedGuide(item)
            ? '테스트 seed'
            : null
        }
      />
    ),
    [
      catalogState.source,
      onPressGuide,
      season,
    ],
  );

  const headerTopInset = Math.max(insets.top, 12);

  const searchField = (
    <View style={[styles.searchInputWrap, styles.inlineSearchField]}>
      <NuriSemanticIcon family="feather" name="search" size={18}
        color="#566271" preserveOriginal />
      <AppTextInput
        testID="guide-search-field"
        value={searchQuery}
        // Native composition needs an immediate controlled value.
        onChangeText={setSearchQuery}
        onFocus={() => setSearchVisible(true)}
        onSubmitEditing={() => {
          rememberSearchQuery(searchQuery).catch(() => {});
        }}
        placeholder="집사꿀팁 검색"
        placeholderTextColor="#566271"
        style={[styles.searchInput, styles.inlineSearchInput]}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
      />
      {searchQuery ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="가이드 검색어 지우기"
          style={[styles.searchClearButton, styles.inlineSearchClearButton]}
          onPress={() => setSearchQuery('')}
        >
          <Feather name="x" size={15} color="#98A1B2" />
        </Pressable>
      ) : null}
    </View>
  );

  return (
    <SafeAreaView style={styles.screen} edges={['left', 'right', 'bottom']}>
      <SeasonalAmbientBackground season={season} appearance="light" />
      <AppHeaderLayout descriptionHelp="집사꿀팁 안내" balanceHelpTitle={{ start: styles.headerSideSlot.width }} subtitle="아이와의 일상에 필요한 이야기를 살펴봐요" style={[styles.header, { paddingTop: headerTopInset + 4 }]}>
        <View style={styles.headerSideSlot}>
          <TouchableOpacity
            activeOpacity={0.88}
            style={styles.headerBackButton}
            accessibilityLabel={searchVisible ? '가이드 검색 닫기' : '가이드 뒤로가기'}
            onPress={searchVisible ? closeSearch : onPressBack}
          >
            <Feather name="chevron-left" size={APP_HEADER.backIconSize} color="#102033" />
          </TouchableOpacity>
        </View>

        <AppText styleOverridesPreset typographyRole="screenTitle" preset="unifiedTitle" style={[styles.headerTitle, APP_HEADER.title]}>
          집사 꿀팁 가이드
        </AppText>

      </AppHeaderLayout>

      {searchField}
      {searchVisible ? (
        <HomeFrostedGlass season={season} borderRadius={20} style={styles.inlineSearchMeta}>
          <View style={styles.searchMetaRow}>
            <AppText preset="unifiedMeta" style={styles.searchMetaText}>
              {hasSearchQuery
                ? '검색어와 가장 가까운 가이드를 우선 보여드려요.'
                : '최근 검색어는 이 기기에 저장되고, 인기 검색어는 서버 기준으로 불러와요.'}
            </AppText>
            {__DEV__ ? (
              <View
                style={[
                  styles.debugBadge,
                  catalogState.source === 'local-seed'
                    ? styles.debugBadgeSeed
                    : catalogState.source === 'remote'
                      ? styles.debugBadgeRemote
                      : styles.debugBadgeEmpty,
                ]}
              >
                <AppText preset="unifiedMeta" style={styles.debugBadgeText}>
                  {catalogSourceLabel}
                </AppText>
              </View>
            ) : null}
            {hasSearchQuery && searchState.loading ? (
              <AppText
                preset="unifiedMeta"
                style={[styles.searchMetaLoadingText, { color: petTheme.primary }]}
              >
                검색 중
              </AppText>
            ) : null}
          </View>
        </HomeFrostedGlass>
      ) : null}

      {searchVisible && !hasSearchQuery ? (
        <HomeFrostedGlass season={season} borderRadius={20} style={styles.suggestionCard}>
          <View style={styles.suggestionSection}>
            <Pressable
              style={styles.suggestionToggleButton}
              onPress={() => {
                startTransition(() => {
                  setRecentSearchesExpanded(prev => !prev);
                });
              }}
            >
              <View style={styles.suggestionToggleCopy}>
                <AppText preset="unifiedBody" style={styles.suggestionTitle}>
                  최근 검색어
                </AppText>
                <AppText preset="unifiedMeta" style={styles.suggestionToggleMeta}>
                  {recentKeywords.length > 0
                    ? `${recentKeywords.length}개 저장됨`
                    : '아직 저장된 검색어가 없어요'}
                </AppText>
              </View>
              <Feather
                name={recentSearchesExpanded ? 'chevron-up' : 'chevron-down'}
                size={18}
                color="#98A1B2"
              />
            </Pressable>
            {recentSearchesExpanded ? (
              recentKeywords.length === 0 ? (
                <AppText preset="unifiedMeta" style={styles.suggestionEmptyText}>
                  원하는 키워드를 검색하면 여기에 쌓여요.
                </AppText>
              ) : (
                <>
                  <View style={styles.suggestionActionRow}>
                    <AppText preset="unifiedMeta" style={styles.suggestionHelperText}>
                      최근에 찾았던 키워드를 빠르게 다시 열 수 있어요.
                    </AppText>
                    <Pressable
                      onPress={() => {
                        recentSearchState.clear().catch(() => {});
                      }}
                    >
                      <AppText
                        preset="unifiedMeta"
                        style={[
                          styles.suggestionActionText,
                          { color: petTheme.primary },
                        ]}
                      >
                        모두 지우기
                      </AppText>
                    </Pressable>
                  </View>
                  <View style={styles.chipWrap}>
                    {recentKeywords.map(keyword => (
                      <Pressable
                        key={`recent-${keyword}`}
                        style={[
                          styles.chipButton,
                          styles.chipButtonActive,
                        ]}
                        onPress={() => {
                          applySearchKeyword(keyword);
                        }}
                      >
                        <AppText
                          preset="unifiedMeta"
                          style={[
                            styles.chipButtonText,
                            styles.chipButtonTextActive,
                            { color: petTheme.primary },
                          ]}
                        >
                          {keyword}
                        </AppText>
                      </Pressable>
                    ))}
                  </View>
                </>
              )
            ) : null}
          </View>

          <View style={styles.suggestionSection}>
            <Pressable
              style={styles.suggestionToggleButton}
              onPress={() => {
                startTransition(() => {
                  setPopularSearchesExpanded(prev => !prev);
                });
              }}
            >
              <View style={styles.suggestionToggleCopy}>
                <AppText preset="unifiedBody" style={styles.suggestionTitle}>
                  인기 검색어
                </AppText>
                <AppText preset="unifiedMeta" style={styles.suggestionToggleMeta}>
                  {popularSearchState.loading
                    ? '불러오는 중'
                    : popularKeywords.length > 0
                      ? `${popularKeywords.length}개 추천`
                      : '아직 준비된 키워드가 없어요'}
                </AppText>
              </View>
              <Feather
                name={popularSearchesExpanded ? 'chevron-up' : 'chevron-down'}
                size={18}
                color="#98A1B2"
              />
            </Pressable>
            {popularSearchesExpanded ? (
              popularKeywords.length === 0 ? (
                <AppText preset="unifiedMeta" style={styles.suggestionEmptyText}>
                  {popularSearchState.loading
                    ? '검색어 흐름을 정리하고 있어요.'
                    : '추천 검색어를 아직 준비하지 못했어요.'}
                </AppText>
              ) : (
                <>
                  <AppText preset="unifiedMeta" style={styles.suggestionHelperText}>
                    많이 찾는 주제를 바로 열어서 탐색할 수 있어요.
                  </AppText>
                  <View style={styles.chipWrap}>
                    {popularKeywords.map(keyword => (
                      <Pressable
                        key={`popular-${keyword}`}
                        style={[
                          styles.chipButton,
                          { borderColor: petTheme.border },
                        ]}
                        onPress={() => {
                          applySearchKeyword(keyword);
                        }}
                      >
                        <AppText
                          preset="unifiedMeta"
                          style={[styles.chipButtonText, { color: petTheme.primary }]}
                        >
                          {keyword}
                        </AppText>
                      </Pressable>
                    ))}
                  </View>
                </>
              )
            ) : null}
          </View>
        </HomeFrostedGlass>
      ) : null}

      {catalogState.loading ? (
        <HomeFrostedGlass season={season} borderRadius={24} style={styles.emptyCard}>
          <Feather name="loader" size={28} color={petTheme.primary} />
          <AppText typographyRole="celebration" preset="unifiedTitle" style={styles.emptyTitle}>
            가이드를 불러오는 중이에요
          </AppText>
          <AppText preset="unifiedBody" style={styles.emptyDesc}>
            공개된 콘텐츠를 정리해서 보여드리고 있어요.
          </AppText>
        </HomeFrostedGlass>
      ) : rankedGuides.length === 0 && (catalogState.error ||
        (catalogState.source === 'remote-empty' && catalogState.sourceReason === 'remote-error')) ? (
        <HomeFrostedGlass season={season} borderRadius={24} style={styles.emptyCard}>
          <Feather name="alert-circle" size={28} color={petTheme.primary} />
          <AppText typographyRole="celebration" preset="unifiedTitle" style={styles.emptyTitle}>
            가이드를 불러오지 못했어요
          </AppText>
          <AppText preset="unifiedBody" style={styles.emptyDesc}>
            잠시 후 다시 불러와 주세요.
          </AppText>
          <TouchableOpacity accessibilityRole="button" style={styles.resetSearchButton} onPress={catalogState.refresh}>
            <AppText preset="unifiedMeta" style={[styles.resetSearchButtonText, { color: petTheme.primary }]}>
              다시 불러오기
            </AppText>
          </TouchableOpacity>
        </HomeFrostedGlass>
      ) : visibleGuides.length === 0 ? (
        <HomeFrostedGlass season={season} borderRadius={24} style={styles.emptyCard}>
          <Feather
            name={hasSearchQuery ? 'search' : 'book-open'}
            size={28}
            color={petTheme.primary}
          />
          <AppText typographyRole="celebration" preset="unifiedTitle" style={styles.emptyTitle}>
            {hasSearchQuery
              ? '검색 결과가 없어요'
              : catalogState.guides.length > 0
                ? `${audienceLabel}에게 맞는 가이드가 아직 없어요`
                : '공개된 가이드가 아직 없어요'}
          </AppText>
          <AppText preset="unifiedBody" style={styles.emptyDesc}>
            {hasSearchQuery
              ? '검색어를 조금 다르게 입력하거나 태그·종 이름으로 다시 찾아보세요.'
              : catalogState.guides.length > 0
                ? '지금은 선택한 반려동물 기준 팁과 공통 팁만 먼저 보여드리고 있어요. 다른 종 전용 팁은 기본 목록에서 숨겨집니다.'
                : catalogState.source === 'remote-empty'
                ? getGuideDataSourceDescription({
                    source: catalogState.source,
                    reason: catalogState.sourceReason,
                  })
                : '운영에서 콘텐츠를 활성화하면 이 화면에 바로 노출됩니다.'}
          </AppText>
          {hasSearchQuery ? (
            <TouchableOpacity
              activeOpacity={0.88}
              style={[
                styles.resetSearchButton,
              ]}
              onPress={() => {
                setSearchQuery('');
              }}
            >
              <AppText
                preset="unifiedMeta"
                style={[styles.resetSearchButtonText, { color: petTheme.primary }]}
              >
                검색어 지우기
              </AppText>
            </TouchableOpacity>
          ) : null}
        </HomeFrostedGlass>
      ) : (
        <FlatList
          key={searchVisible ? 'search' : 'catalog'}
          ref={listRef}
          data={visibleGuides}
          onScroll={event => {
            if (!searchVisible && !restoreCatalog.current) {
              catalogOffset.current = { petId: selectedPetId, y: event.nativeEvent.contentOffset.y };
            }
          }}
          onContentSizeChange={() => {
            if (searchVisible || !restoreCatalog.current) return;
            restoreCatalog.current = false;
            const previous = catalogOffset.current;
            if (previous.petId === selectedPetId && previous.y > 0) {
              listRef.current?.scrollToOffset({ offset: previous.y, animated: false });
            }
          }}
          scrollEventThrottle={32}
          keyExtractor={item => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          ItemSeparatorComponent={ItemSeparator}
          showsVerticalScrollIndicator={false}
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
        />
      )}
    </SafeAreaView>
  );
}
