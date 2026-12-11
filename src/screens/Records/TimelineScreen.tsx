import { AppHeaderLayout } from '../../components/navigation/AppHeaderLayout';
import { APP_HEADER } from '../../components/navigation/headerAppearance';
import CtaButton, { CtaText } from '../../app/ui/CtaButton';
import { useNotificationDestinationRead } from '../../hooks/useNotificationDestinationRead';
import { useNotificationTimeline } from '../../hooks/useNotificationTimeline';
import { MenuGlassSurface } from '../../components/common/MenuGlassSurface';
// 파일: src/screens/Records/TimelineScreen.tsx
// 파일 목적:
// - 선택된 펫의 기록을 시간순 타임라인으로 탐색하는 메인 목록 화면이다.
// 어디서 쓰이는지:
// - TimelineStackNavigator의 `TimelineMain` 화면으로 사용되며, 홈과 하단 탭에서 진입한다.
// 핵심 역할:
// - 기록 목록, 월 이동, 카테고리 필터, 무한 스크롤, 상세 진입, 기록 작성 이동을 담당한다.
// - 이미지 프리로드와 포커스 복귀를 포함한 타임라인 UX를 한 곳에서 관리한다.
// 데이터·상태 흐름:
// - 실제 리스트 상태는 recordStore에서 읽고, 화면은 buildTimelineView로 필터/정렬된 표시 모델을 만든다.
// - 상세/수정/삭제 이후에도 같은 store 엔티티를 재사용해 목록을 다시 그린다.
// 수정 시 주의:
// - 대량 데이터 성능에 민감한 화면이라 렌더링, 이미지 prefetch, filter 계산 비용을 함께 봐야 한다.
// - 타임라인 ids와 entity cache가 분리돼 있으므로 목록 표시 로직만 바꾸면 상세 복귀가 어긋날 수 있다.

import React, {
  memo,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ActivityIndicator,
  type LayoutChangeEvent,
  Modal,
  Pressable,
  ScrollView,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import {
  FlashList,
  type FlashListRef,
  type ListRenderItem,
  type ViewToken,
} from '@shopify/flash-list';
import Feather from '../../components/icons/NuriFeatherIcon';
import { ToolbarHeightContext } from '../../components/navigation/ToolbarHeightContext';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type {
  CompositeNavigationProp,
  RouteProp,
} from '@react-navigation/native';
import {
  useIsFocused,
  useNavigation,
  useRoute,
} from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from 'styled-components/native';
import { useEffectiveSeason } from '../../app/providers/SeasonPreferenceProvider';
import { HeaderHelpButton } from '../../components/navigation/HeaderHelpButton';
import { scheduleIdleTask } from '../../utils/scheduleIdleTask';
import { getResponsiveOverlayMaxHeight } from '../../services/app/responsiveLayout';

import { preloadOptimizedImages } from '../../components/images/OptimizedImage';
import AppText from '../../app/ui/AppText';
import { useEntryAwareBackAction } from '../../hooks/useEntryAwareBackAction';
import type { AppTabParamList } from '../../navigation/AppTabsNavigator';
import type { RootStackParamList } from '../../navigation/RootNavigator';
import type { TimelineStackParamList } from '../../navigation/TimelineStackNavigator';
import {
  TIMELINE_MAIN_CATEGORY_OPTIONS,
  TIMELINE_OTHER_SUBCATEGORY_OPTIONS,
  type MemoryMainCategory,
  type MemoryOtherSubCategory,
} from '../../services/memories/categoryMeta';
import { buildPetThemePalette } from '../../services/pets/themePalette';
import {
  fetchMemorySummaryRecordsByPet,
  type MemoryRecord,
} from '../../services/supabase/memories';
import {
  buildTimelineView,
  compareTimelineRecords,
  buildTimelineCategoryCounts,
  buildTimelineMonthCategoryCounts,
  createEmptyTimelineCategoryCounts,
  humanizeTimelineMonthKey,
  type TimelineCategoryCounts,
  type TimelineSortMode,
} from '../../services/timeline/query';
import {
  getUserLevelSummary,
  getUserTitles,
  type UserLevelSummary,
  type UserTitle,
} from '../../services/activity/xpProgress';
import {
  getRecordDisplayYmd,
} from '../../services/records/date';
import { buildTotalSummary } from '../../services/home/weeklySummary';
import { getTimelinePrimaryMemoryImageSource } from '../../services/records/imageSources';
import {
  getMemoryImageSignedUrlsCached,
  type MemoryImageVariant,
} from '../../services/supabase/storageMemories';
import { usePetStore } from '../../store/petStore';
import { resolveTimelinePetId } from '../../services/timeline/petContext';
import { useRecordStore } from '../../store/recordStore';
import { useAuthStore } from '../../store/authStore';
import { newTrailKey, useReadingTrail } from '../../services/records/readingTrail';
import { openMoreDrawer } from '../../store/uiStore';
import { addDaysToYmd, formatYmdToDots, getKstYmd } from '../../utils/date';
import { getTimelineEmptyCopy } from '../../services/timeline/emptyState';
import { styles } from './TimelineScreen.styles';
import TimelineSeasonalHeader, {
  TimelineSeasonalControls,
} from './TimelineSeasonalHeader';
import TimelineListFooter from './TimelineListFooter';
import { LavenderScreenBackground } from '../../components/common/LavenderScreenBackground';
import TimelineCreateButton from './TimelineCreateButton';
import TimelineMonthPicker from './TimelineMonthPicker';
import { RecordGalleryThumbnail } from './RecordGalleryThumbnail';
import { RECORD_GALLERY_COLUMNS } from './recordGalleryPresentation';
import {
  buildTimelineMonthGrid,
  formatTimelineRecordedMonth,
  getLatestTimelineRecordedDay,
} from './timelinePresentation';
import { useTimelineInitialMonth } from './useTimelineInitialMonth';
import type { ScopedTimelineDomain } from '../../services/notifications/scopedDestinationDomain';
import {
  HOME_TOTAL_SUMMARY_ENTRY_SOURCE,
  invalidateTimelineEntryRequest,
  isLatestTimelineEntryGeneration,
  isTimelineEntryPending,
  shouldShowTimelineEmpty,
  shouldShowTimelineEntryLoading,
} from './timelineEntry';

type TimelineMainRoute = RouteProp<TimelineStackParamList, 'TimelineMain'>;
type TimelineTabNav = BottomTabNavigationProp<AppTabParamList, 'TimelineTab'>;
type TimelineStackNav = NativeStackNavigationProp<
  TimelineStackParamList,
  'TimelineMain'
>;
type RootNav = NativeStackNavigationProp<RootStackParamList>;
type Nav = CompositeNavigationProp<
  TimelineStackNav,
  CompositeNavigationProp<TimelineTabNav, RootNav>
>;

type MainCategory = MemoryMainCategory;
type OtherSubCategory = MemoryOtherSubCategory;
type Status =
  | 'idle'
  | 'loading'
  | 'ready'
  | 'refreshing'
  | 'loadingMore'
  | 'error';
type TimelinePreloadRef = {
  path: string;
  variant: MemoryImageVariant;
};

function normalizeStatus(v: unknown): Status {
  switch (v) {
    case 'idle':
    case 'loading':
    case 'ready':
    case 'refreshing':
    case 'loadingMore':
    case 'error':
      return v;
    default:
      return 'idle';
  }
}

const JUMP_TO_ALL = '__ALL__';
const TIMELINE_WINDOW_SIZE = 3;
const TIMELINE_EAGER_IMAGE_COUNT = 2;
const TIMELINE_INITIAL_IMAGE_WINDOW = {
  start: 0,
  end: 4,
  eagerUntil: 1,
};
const TIMELINE_IMAGE_BUFFER_BEHIND = 2;
const TIMELINE_IMAGE_BUFFER_AHEAD = 4;
const TIMELINE_ITEM_HEIGHT = 128;
const TIMELINE_PRELOAD_VISIBLE_COUNT = 2;
const TIMELINE_PRELOAD_DEFERRED_COUNT = 2;
const TIMELINE_PRELOAD_DEFER_DELAY_MS = 180;
const MAIN_CATEGORY_KEY_SET = new Set<MainCategory>(
  TIMELINE_MAIN_CATEGORY_OPTIONS.map(item => item.key),
);
const OTHER_SUBCATEGORY_KEY_SET = new Set<OtherSubCategory>(
  TIMELINE_OTHER_SUBCATEGORY_OPTIONS.map(item => item.key),
);
const EMPTY_TIMELINE_IDS: string[] = [];
const EMPTY_TIMELINE_CATEGORY_COUNTS = createEmptyTimelineCategoryCounts();

const ControlsBar = memo(function ControlsBar({
  sortLabel,
  monthLabel,
  isMonthFiltered,
  mainCategory,
  categoryLabel,
  categoryCounts,
  onToggleSort,
  onOpenMonthModal,
  onPressMainCategory,
  theme,
  isTransitioning = false,
}: {
  sortLabel: string;
  monthLabel: string;
  isMonthFiltered: boolean;
  mainCategory: MainCategory;
  categoryLabel: string;
  categoryCounts: TimelineCategoryCounts;
  onToggleSort: () => void;
  onOpenMonthModal: () => void;
  onPressMainCategory: (key: MainCategory) => void;
  theme: ReturnType<typeof buildPetThemePalette>;
  isTransitioning?: boolean;
}) {
  return (
    <View style={styles.controlsWrap}>
      <View style={styles.controlsRow}>
        <TouchableOpacity
          activeOpacity={0.9}
          style={styles.controlChip}
          onPress={onToggleSort}
        >
          <AppText
            preset="unifiedMeta"
            style={[styles.controlChipText, { color: theme.primary }]}
          >
            {sortLabel}
          </AppText>
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.9}
          style={styles.controlChip}
          onPress={onOpenMonthModal}
        >
          <AppText
            preset="unifiedMeta"
            style={[
              styles.controlChipText,
              !isMonthFiltered ? styles.controlChipTextInactive : null,
              isMonthFiltered ? { color: theme.primary } : null,
            ]}
          >
            {monthLabel}
          </AppText>
          {isMonthFiltered ? (
            <View
              pointerEvents="none"
              style={[
                styles.controlChipUnderline,
                { backgroundColor: theme.primary },
              ]}
            />
          ) : null}
        </TouchableOpacity>
      </View>

      <View style={styles.categoryRow}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.categoryContent}
        >
          {TIMELINE_MAIN_CATEGORY_OPTIONS.map(item => {
            const active =
              item.key === 'other'
                ? mainCategory === 'other'
                : mainCategory === item.key;
            const label =
              item.key === 'other' && mainCategory === 'other'
                ? categoryLabel
                : item.label;
            const count = categoryCounts[item.key] ?? 0;

            return (
              <TouchableOpacity
                key={item.key}
                activeOpacity={0.9}
                style={styles.categoryChip}
                onPress={() => onPressMainCategory(item.key)}
              >
                <View style={styles.categoryChipLabelRow}>
                  <AppText
                    preset="unifiedMeta"
                    style={[
                      styles.categoryChipText,
                      active
                        ? [
                            styles.categoryChipTextActive,
                            { color: theme.primary },
                          ]
                        : null,
                    ]}
                    numberOfLines={1}
                  >
                    {label}
                  </AppText>
                  {isTransitioning ? (
                    <View style={styles.categoryCountBadge} />
                  ) : (
                    <View
                      style={[
                        styles.categoryCountBadge,
                        active ? { backgroundColor: theme.soft } : null,
                      ]}
                    >
                      <AppText
                        preset="unifiedMeta"
                        style={[
                          styles.categoryCountBadgeText,
                          active ? { color: theme.primary } : null,
                        ]}
                      >
                        {count}
                      </AppText>
                    </View>
                  )}
                </View>
                {active ? (
                  <View
                    pointerEvents="none"
                    style={[
                      styles.categoryChipUnderline,
                      { backgroundColor: theme.primary },
                    ]}
                  />
                ) : null}
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>
    </View>
  );
});

type ScopedTimeline = {
  domain: ScopedTimelineDomain;
  petId: string | null;
  period?: { startDate: string; endDate: string };
  onBack(): void;
  onContentReady(): void;
};

export default function TimelineScreen({ isolated }: { isolated?: ScopedTimeline } = {}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const toolbarHeight = useContext(ToolbarHeightContext);
  const {
    height: windowHeight,
    width: windowWidth,
    fontScale,
  } = useWindowDimensions();
  const season = useEffectiveSeason();
  const [listWidth, setListWidth] = useState(windowWidth);
  const onListLayout = useCallback((event: LayoutChangeEvent) => {
    const width = event.nativeEvent.layout.width;
    if (width > 0) setListWidth(width);
  }, []);
  const modalMaxHeight = getResponsiveOverlayMaxHeight({
    windowHeight,
    topInset: insets.top,
    bottomInset: insets.bottom,
    verticalMargin: 18,
  });
  const navigation = useNavigation<Nav>();
  const route = useRoute<TimelineMainRoute>();
  const isFocused = useIsFocused();
  const isLoggedIn = useAuthStore(s => isolated ? true : s.isLoggedIn);
  const ownerId = useAuthStore(s => isolated ? null : s.session?.user.id ?? null);

  const pets = usePetStore(s => isolated?.domain.pets ?? s.pets);
  const selectedPetId = usePetStore(s => isolated ? isolated.petId ?? pets[0]?.id ?? null : s.selectedPetId);
  const entryRequestId = route?.params?.entryRequestId ?? null;
  const isHomeTotalSummaryEntry =
    route?.params?.entrySource === HOME_TOTAL_SUMMARY_ENTRY_SOURCE &&
    entryRequestId !== null;
  const entryGeneration = route?.params?.entryGeneration ?? 0;
  const petIdFromParams = isolated?.petId ?? (route?.params?.petId?.trim() || null);
  const entryPeriod = isolated?.period ?? route.params?.notificationPeriod;
  const mainCategoryFromParams = MAIN_CATEGORY_KEY_SET.has(
    route?.params?.mainCategory ?? 'all',
  )
    ? route?.params?.mainCategory ?? null
    : null;
  const otherSubCategoryFromParams = OTHER_SUBCATEGORY_KEY_SET.has(
    route?.params?.otherSubCategory ?? 'etc',
  )
    ? route?.params?.otherSubCategory ?? null
    : null;
  const entryOtherSubCategoryFromParams =
    route?.params?.otherSubCategory &&
    OTHER_SUBCATEGORY_KEY_SET.has(route.params.otherSubCategory)
      ? route.params.otherSubCategory
      : null;

  const petId = useMemo(
    () => resolveTimelinePetId(
      pets,
      selectedPetId,
      petIdFromParams,
      Boolean(isolated?.petId || route.params?.notificationOpen),
    ),
    [isolated?.petId, petIdFromParams, pets, route.params?.notificationOpen, selectedPetId],
  );
  const selectedPet = useMemo(
    () => pets.find(item => item.id === petId) ?? null,
    [petId, pets],
  );
  const guestTimelineTheme = useMemo(
    () => buildPetThemePalette(theme.colors.brand),
    [theme.colors.brand],
  );

  const notificationScoped = Boolean(isolated || (route.params?.notificationOpen && route.params.notificationScope));
  const notificationOwnerScope = isolated ? !isolated.petId : route.params?.notificationScope === 'owner';
  const notificationSource = useNotificationTimeline({
    // The embedded destination never falls through to the production record store or API.
    enabled: !isolated && notificationScoped && isLoggedIn,
    ownerId,
    petIds: notificationOwnerScope ? pets.map(pet => pet.id) : petId ? [petId] : [],
    period: route.params?.notificationPeriod,
    isFocused,
  });

  const bootstrap = useRecordStore(s => s.bootstrap);
  const storeRefresh = useRecordStore(s => s.refresh);
  const storeLoadMore = useRecordStore(s => s.loadMore);
  const storePetId = isolated ? null : petId;
  const storeTimelineIds = useRecordStore(s => s.selectTimelineIdsByPetId(storePetId));
  const timelineStatus = useRecordStore(s =>
    s.selectTimelineStatusByPetId(storePetId),
  );
  const storeHasMore = useRecordStore(s => s.selectTimelineHasMoreByPetId(storePetId));
  const timelineEntityVersion = useRecordStore(s =>
    s.selectTimelineEntityVersionByPetId(storePetId),
  );
  const focusedMemoryId = useRecordStore(s =>
    !isolated && petId ? s.focusedMemoryIdByPet[petId] ?? null : null,
  );
  const clearFocusedMemoryId = useRecordStore(s => s.clearFocusedMemoryId);
  const isolatedRecords = isolated?.domain.records;
  const isolatedRows = useMemo(() => isolatedRecords ? {
    byId: Object.fromEntries(isolatedRecords.map(record => [record.id, record])),
    ids: isolatedRecords.map(record => record.id),
  } : null, [isolatedRecords]);
  const recordsById = isolatedRows?.byId ?? notificationSource?.recordsById ?? useRecordStore.getState().recordsById;
  const timelineIds = isolatedRows?.ids ?? notificationSource?.ids ?? storeTimelineIds;
  const hasMore = isolated ? false : notificationSource?.hasMore ?? storeHasMore;
  const status = isolated ? 'ready' : notificationSource?.status ?? normalizeStatus(timelineStatus);
  const refresh = useCallback((id: string) => notificationSource ? notificationSource.refresh() : storeRefresh(id), [notificationSource, storeRefresh]);
  const loadMore = useCallback((id: string) => notificationSource ? notificationSource.loadMore() : storeLoadMore(id), [notificationSource, storeLoadMore]);
  useNotificationDestinationRead(isolated ? undefined : route.params?.notificationOpen, Boolean(petId && status === 'ready'));
  const refreshing = status === 'refreshing';

  useEffect(() => {
    if (!isLoggedIn || !petId || notificationScoped) return;
    bootstrap(petId);
  }, [bootstrap, isLoggedIn, notificationScoped, petId]);

  const [sortMode, setSortMode] = useState<TimelineSortMode>('recent');
  const [ymFilter, setYmFilter] = useState<string | null>(() =>
    isHomeTotalSummaryEntry || route.params?.notificationEntryId ? route?.params?.ymFilter ?? null : null,
  );
  const [mainCategory, setMainCategory] = useState<MainCategory>(() =>
    isHomeTotalSummaryEntry ? mainCategoryFromParams ?? 'all' : 'all',
  );
  const [appliedEntryRequestId] = useState<number | null>(() =>
    isHomeTotalSummaryEntry ? entryRequestId : null,
  );
  const [otherSubCategory, setOtherSubCategory] =
    useState<OtherSubCategory | null>(() =>
      isHomeTotalSummaryEntry && mainCategoryFromParams === 'other'
        ? entryOtherSubCategoryFromParams
        : null,
    );
  const [otherModalOpen, setOtherModalOpen] = useState(false);
  const [pendingJumpYm, setPendingJumpYm] = useState<string | null>(null);
  const [imageWindow, setImageWindow] = useState(TIMELINE_INITIAL_IMAGE_WINDOW);
  const [timelineCategoryCounts, setTimelineCategoryCounts] =
    useState<TimelineCategoryCounts>(() => createEmptyTimelineCategoryCounts());
  const [timelineCategoryCountsReady, setTimelineCategoryCountsReady] =
    useState(false);
  const [summaryRecords, setSummaryRecords] = useState<{
    ownerId: string | null;
    petId: string;
    records: MemoryRecord[];
  } | null>(null);
  const [levelSummary, setLevelSummary] = useState<UserLevelSummary | null>(
    null,
  );
  const [earnedTitles, setEarnedTitles] = useState<UserTitle[]>([]);
  const imageWindowRef = useRef(TIMELINE_INITIAL_IMAGE_WINDOW);

  useEffect(() => {
    setSortMode('recent');
    setYmFilter(null);
    if (!isHomeTotalSummaryEntry) {
      setMainCategory('all');
      setOtherSubCategory(null);
      setOtherModalOpen(false);
    }
    setPendingJumpYm(null);
    setImageWindow(TIMELINE_INITIAL_IMAGE_WINDOW);
    imageWindowRef.current = TIMELINE_INITIAL_IMAGE_WINDOW;
  }, [isHomeTotalSummaryEntry, petId]);

  useEffect(() => {
    if (!route.params?.notificationEntryId) return;
    setYmFilter(route.params.notificationPeriod ? null : route.params.ymFilter ?? null);
    setMainCategory('all');
    setOtherSubCategory(null);
  }, [route.params?.notificationEntryId, route.params?.notificationPeriod, route.params?.ymFilter]);

  useEffect(() => {
    if (!mainCategoryFromParams || isHomeTotalSummaryEntry || route.params?.notificationEntryId) return;
    setMainCategory(mainCategoryFromParams);
    setOtherModalOpen(false);

    if (mainCategoryFromParams === 'other') {
      setOtherSubCategory(otherSubCategoryFromParams ?? null);
      return;
    }

    setOtherSubCategory(null);
  }, [
    isHomeTotalSummaryEntry,
    mainCategoryFromParams,
    otherSubCategoryFromParams,
    petId,
    route.params?.notificationEntryId,
  ]);

  const timelineView = useMemo(() => {
    const recordsSnapshot =
      timelineEntityVersion >= 0 ? recordsById : recordsById;
    return buildTimelineView({
      ids: timelineIds,
      recordsById: recordsSnapshot,
      filters: {
        ymFilter,
        dateRange: isHomeTotalSummaryEntry ? undefined : entryPeriod,
        includeHealth: notificationScoped,
        mainCategory,
        otherSubCategory,
        query: '',
        sortMode,
      },
    });
  }, [
    recordsById,
    timelineIds,
    mainCategory,
    otherSubCategory,
    sortMode,
    ymFilter,
    timelineEntityVersion,
    entryPeriod,
    isHomeTotalSummaryEntry,
    notificationScoped,
  ]);
  const availableYmList = timelineView.availableMonthKeys;
  const filteredIds = timelineView.filteredIds;
  const isApplyingHomeTotalSummaryEntry = isTimelineEntryPending(
    route?.params?.entrySource,
    entryRequestId,
    appliedEntryRequestId,
  );
  const isHomeTotalSummaryListLoading =
    isHomeTotalSummaryEntry &&
    shouldShowTimelineEntryLoading({
      isEntryPending: isApplyingHomeTotalSummaryEntry,
      status,
    });
  const isHomeTotalSummaryControlsLoading =
    isHomeTotalSummaryEntry &&
    (isHomeTotalSummaryListLoading || !timelineCategoryCountsReady);
  const renderedFilteredIds = isHomeTotalSummaryListLoading
    ? EMPTY_TIMELINE_IDS
    : filteredIds;
  const notificationPeriod = isHomeTotalSummaryEntry ? undefined : entryPeriod;
  const monthGrid = useMemo(
    () => buildTimelineMonthGrid(renderedFilteredIds, recordsById, sortMode, ymFilter || notificationPeriod ? 'day' : 'month'),
    [notificationPeriod, recordsById, renderedFilteredIds, sortMode, ymFilter],
  );
  const periodCategoryCounts = useMemo(() => notificationPeriod && summaryRecords?.petId === petId
    ? buildTimelineCategoryCounts(summaryRecords.records, notificationPeriod)
    : timelineView.categoryCounts, [notificationPeriod, petId, summaryRecords, timelineView.categoryCounts]);
  const categoryCounts = notificationScoped ? timelineView.categoryCounts : notificationPeriod ? periodCategoryCounts : timelineCategoryCountsReady
    ? timelineCategoryCounts
    : timelineView.categoryCounts;
  const monthlyCategoryCounts = useMemo(() => {
    if (!ymFilter) return null;
    const records = summaryRecords?.petId === petId
      ? summaryRecords.records
      : !hasMore && status === 'ready' ? timelineView.baseItems : null;
    return records ? buildTimelineMonthCategoryCounts(records, ymFilter) : null;
  }, [ymFilter, summaryRecords, petId, hasMore, status, timelineView.baseItems]);
  const monthlyCountsPending = Boolean(ymFilter) && monthlyCategoryCounts === null;
  const preloadSignatureRef = useRef<string>('');

  useEffect(() => {
    if (!isLoggedIn || !petId || notificationScoped) {
      setTimelineCategoryCounts(createEmptyTimelineCategoryCounts());
      setTimelineCategoryCountsReady(false);
      setSummaryRecords(null);
      return;
    }

    let cancelled = false;
    setTimelineCategoryCountsReady(false);

    const task = scheduleIdleTask(() => {
      fetchMemorySummaryRecordsByPet(petId)
        .then(records => {
          if (cancelled) return;
          setTimelineCategoryCounts(buildTimelineCategoryCounts(records));
          setSummaryRecords({ ownerId, petId, records });
          setTimelineCategoryCountsReady(true);
        })
        .catch(() => {
          if (cancelled) return;
          setTimelineCategoryCountsReady(false);
          setSummaryRecords(null);
        });
    });

    return () => {
      cancelled = true;
      task.cancel();
    };
  }, [isLoggedIn, notificationScoped, ownerId, petId, timelineEntityVersion]);

  const totalSummary = useMemo(
    () => notificationScoped ? hasMore ? null : {
      ...buildTotalSummary(timelineView.baseItems),
      totalRecords: timelineView.categoryCounts.all,
      recordDays: new Set(timelineView.baseItems.map(getRecordDisplayYmd).filter(Boolean)).size,
    } : summaryRecords?.petId === petId
        ? buildTotalSummary(summaryRecords.records)
        : null,
    [hasMore, notificationScoped, petId, summaryRecords, timelineView.baseItems, timelineView.categoryCounts.all],
  );
  const latestRecordedMonth = useMemo(
    () =>
      summaryRecords?.petId === petId
        ? getLatestTimelineRecordedDay(summaryRecords.records)?.slice(0, 7) ??
          null
        : null,
    [petId, summaryRecords],
  );
  const markExplicitMonthSelection = useTimelineInitialMonth({
    petId,
    enabled: isLoggedIn && !isHomeTotalSummaryEntry && !route.params?.notificationOpen && !isolated,
    latestRecordedMonth,
    setMonth: setYmFilter,
  });
  const completeFilteredItems = useMemo(() => {
    if (notificationScoped || !summaryRecords || summaryRecords.petId !== petId) return null;
    return buildTimelineView({
      items: summaryRecords.records,
      filters: {
        ymFilter,
        mainCategory,
        otherSubCategory,
        query: '',
        sortMode,
      },
    }).filteredItems;
  }, [
    mainCategory,
    otherSubCategory,
    petId,
    sortMode,
    summaryRecords,
    ymFilter,
    notificationScoped,
  ]);
  const selectedCategoryCount = completeFilteredItems?.length
    ?? (petId && !hasMore && status === 'ready' ? filteredIds.length : null);

  useEffect(() => {
    if (isolated || !isLoggedIn || !petId) {
      setLevelSummary(null);
      setEarnedTitles([]);
      return;
    }

    // Account XP can change in Community while this tab remains mounted.
    if (!isFocused) return;

    let cancelled = false;

    const task = scheduleIdleTask(() => {
      Promise.all([
        getUserLevelSummary(),
        getUserTitles(),
      ])
        .then(([nextLevelSummary, nextTitles]) => {
          if (cancelled) return;
          setLevelSummary(nextLevelSummary);
          setEarnedTitles(nextTitles);
        })
        .catch(() => {
          if (cancelled) return;
          setLevelSummary(null);
          setEarnedTitles([]);
        });
    });

    return () => {
      cancelled = true;
      task.cancel();
    };
  }, [isolated, isLoggedIn, petId, timelineEntityVersion, isFocused]);

  const listRef = useRef<FlashListRef<string>>(null);
  const entryScrollRequestIdRef = useRef<number | null>(null);
  const entryContentReadyRef = useRef(false);

  const isCurrentHomeEntryGeneration = useCallback(() => {
    if (!isHomeTotalSummaryEntry || entryRequestId === null) return true;
    return isLatestTimelineEntryGeneration(entryRequestId, entryGeneration);
  }, [entryGeneration, entryRequestId, isHomeTotalSummaryEntry]);

  const consumeHomeTotalSummaryEntryScroll = useCallback(() => {
    if (!isHomeTotalSummaryEntry || entryRequestId === null) return false;
    if (!isCurrentHomeEntryGeneration()) return false;
    if (isApplyingHomeTotalSummaryEntry) return false;
    if (entryScrollRequestIdRef.current === entryRequestId) return true;
    if (!entryContentReadyRef.current) return false;
    if (!listRef.current) return false;

    listRef.current.scrollToOffset({ offset: 0, animated: false });
    entryScrollRequestIdRef.current = entryRequestId;
    return true;
  }, [
    entryRequestId,
    isCurrentHomeEntryGeneration,
    isApplyingHomeTotalSummaryEntry,
    isHomeTotalSummaryEntry,
  ]);

  useEffect(() => {
    if (!isHomeTotalSummaryEntry || entryRequestId === null) return;
    if (isApplyingHomeTotalSummaryEntry) return;
    if (status === 'idle' || status === 'loading') return;
    if (!entryContentReadyRef.current) return;

    const frame = requestAnimationFrame(() => {
      consumeHomeTotalSummaryEntryScroll();
    });

    return () => cancelAnimationFrame(frame);
  }, [
    consumeHomeTotalSummaryEntryScroll,
    entryRequestId,
    isApplyingHomeTotalSummaryEntry,
    isHomeTotalSummaryEntry,
    status,
  ]);

  const consumeFocusedMemory = useCallback(() => {
    if (!petId || !focusedMemoryId || !isFocused || isHomeTotalSummaryEntry) return;
    const index = monthGrid.listIndexById.get(focusedMemoryId);
    const list = listRef.current;
    if (index === undefined || !list) return;
    list.scrollToIndex({ index, animated: true, viewPosition: 0.35 }).then(() => {
      if (listRef.current === list && useRecordStore.getState().focusedMemoryIdByPet[petId] === focusedMemoryId)
        clearFocusedMemoryId(petId);
    }).catch(() => {});
  }, [clearFocusedMemoryId, focusedMemoryId, isFocused, isHomeTotalSummaryEntry, monthGrid, petId]);

  const handleListContentSizeChange = useCallback(() => {
    isolated?.onContentReady();
    if (isHomeTotalSummaryEntry && !isHomeTotalSummaryListLoading) {
      entryContentReadyRef.current = true;
      requestAnimationFrame(() => {
        consumeHomeTotalSummaryEntryScroll();
      });
    }
    consumeFocusedMemory();
  }, [
    consumeFocusedMemory,
    consumeHomeTotalSummaryEntryScroll,
    isHomeTotalSummaryEntry,
    isHomeTotalSummaryListLoading,
    isolated,
  ]);

  useEffect(() => {
    if (!pendingJumpYm) return;
    const frame = requestAnimationFrame(() => {
      if (!isCurrentHomeEntryGeneration()) return;
      listRef.current?.scrollToOffset({ offset: 0, animated: false });
      setPendingJumpYm(null);
    });
    return () => cancelAnimationFrame(frame);
  }, [isCurrentHomeEntryGeneration, pendingJumpYm]);

  useEffect(() => {
    consumeFocusedMemory();
  }, [consumeFocusedMemory]);

  const timelinePreloadImageRefs = useMemo(() => {
    const visible = filteredIds
      .slice(imageWindow.start, imageWindow.end + 1)
      .map(id => recordsById[id])
      .filter((item): item is MemoryRecord => Boolean(item))
      .reduce<TimelinePreloadRef[]>((acc, record) => {
        const source = getTimelinePrimaryMemoryImageSource(record);
        if (!source.value) return acc;
        acc.push({
          path: source.value,
          variant: source.variant,
        });
        return acc;
      }, []);

    return {
      immediate: visible.slice(0, TIMELINE_PRELOAD_VISIBLE_COUNT),
      deferred: visible.slice(
        TIMELINE_PRELOAD_VISIBLE_COUNT,
        TIMELINE_PRELOAD_VISIBLE_COUNT + TIMELINE_PRELOAD_DEFERRED_COUNT,
      ),
    };
  }, [filteredIds, imageWindow.end, imageWindow.start, recordsById]);

  useEffect(() => {
    if (isolated || !isFocused) return;
    const immediateSignature = timelinePreloadImageRefs.immediate
      .map(item => `${item.variant}:${item.path}`)
      .join('|');
    const deferredSignature = timelinePreloadImageRefs.deferred
      .map(item => `${item.variant}:${item.path}`)
      .join('|');
    const nextSignature = `${immediateSignature}__${deferredSignature}`;
    if (!nextSignature || nextSignature === preloadSignatureRef.current) return;
    preloadSignatureRef.current = nextSignature;

    let cancelled = false;
    let deferredTimer: ReturnType<typeof setTimeout> | null = null;
    const preloadByVariant = async (targets: TimelinePreloadRef[]) => {
      const grouped = targets.reduce<Record<MemoryImageVariant, string[]>>(
        (acc, item) => {
          acc[item.variant].push(item.path);
          return acc;
        },
        { original: [], 'timeline-thumb': [] },
      );

      const signedUrlGroups = await Promise.all(
        (Object.entries(grouped) as Array<[MemoryImageVariant, string[]]>)
          .filter(([, imagePaths]) => imagePaths.length > 0)
          .map(async ([variant, imagePaths]) =>
            getMemoryImageSignedUrlsCached(imagePaths, {
              maxCacheSize: 450,
              refreshBufferMs: 90 * 1000,
              variant,
            }),
          ),
      );

      return signedUrlGroups
        .flat()
        .filter((value): value is string => Boolean(value));
    };
    const deferredTask = scheduleIdleTask(() => {
      (async () => {
        const immediateUrls = await preloadByVariant(
          timelinePreloadImageRefs.immediate,
        );
        if (cancelled) return;
        preloadOptimizedImages(immediateUrls);

        if (timelinePreloadImageRefs.deferred.length === 0) return;
        deferredTimer = setTimeout(async () => {
          const deferredUrls = await preloadByVariant(
            timelinePreloadImageRefs.deferred,
          );
          if (cancelled) return;
          preloadOptimizedImages(deferredUrls);
        }, TIMELINE_PRELOAD_DEFER_DELAY_MS);
      })().catch(() => {});
    });

    return () => {
      cancelled = true;
      deferredTask.cancel();
      if (deferredTimer) clearTimeout(deferredTimer);
    };
  }, [isolated, isFocused, timelinePreloadImageRefs]);

  const onPressCreate = useCallback(() => {
    if (isolated || !petId) return;
    navigation.navigate('RecordCreate', {
      petId,
      returnTo: {
        tab: 'TimelineTab',
        params: {
          screen: 'TimelineMain',
          params: {
            petId,
            mainCategory,
            otherSubCategory:
              mainCategory === 'other'
                ? otherSubCategory ?? undefined
                : undefined,
          },
        },
      },
    });
  }, [isolated, mainCategory, navigation, otherSubCategory, petId]);

  // Freeze one ring for this visit: a background summary or a new page must
  // not move either endpoint while the user is reading.
  const activeTrailKey = useRef<string | null>(null);
  useEffect(() => () => {
    if (useReadingTrail.getState().current?.key === activeTrailKey.current) {
      useReadingTrail.setState({ current: null });
    }
  }, [ownerId, petId]);

  const onPressItem = useCallback(
    (item: MemoryRecord) => {
      if (isolated || !pets.some(pet => pet.id === item.petId)) return;
      let key: string | undefined;
      if (!notificationScoped && ownerId && petId === item.petId) {
        const summary = summaryRecords?.ownerId === ownerId && summaryRecords.petId === petId
          ? summaryRecords.records : null;
        const items = summary?.some(row => row.id === item.id) ? summary : timelineView.baseItems;
        const { filteredItems } = buildTimelineView({
          items: items.filter(row => row.petId === petId),
          filters: { ymFilter: null, mainCategory, otherSubCategory, query: '', sortMode },
        });
        const ids = filteredItems.sort((a, b) => sortMode === 'recent'
          ? compareTimelineRecords(a, b) : compareTimelineRecords(b, a)).map(row => row.id);
        key = newTrailKey();
        activeTrailKey.current = key;
        useReadingTrail.setState({ current: { key, owner: ownerId, pet: petId, ids } });
      }
      navigation.navigate('RecordDetail', {
        petId: item.petId,
        memoryId: item.id,
        ...(key ? { readingTrail: key } : {}),
        // The immediate list owns the return path, not its earlier Home entry.
        entrySource: 'timeline',
      });
    },
    [isolated, navigation, pets, notificationScoped, ownerId, petId, summaryRecords,
      timelineView.baseItems, mainCategory, otherSubCategory, sortMode],
  );

  const onRefresh = useCallback(() => {
    if (isolated || !petId) return;
    refresh(petId);
  }, [isolated, petId, refresh]);

  const onViewableItemsChanged = useCallback(
    ({
      viewableItems,
    }: {
      viewableItems: Array<ViewToken<string>>;
      changed: Array<ViewToken<string>>;
    }) => {
      let topVisibleIndex = Number.POSITIVE_INFINITY;
      let bottomVisibleIndex = -1;

      for (const token of viewableItems) {
        if (!token.isViewable) continue;
        const index = monthGrid.recordIndexById.get(token.item);
        if (typeof index !== 'number') continue;
        if (index < topVisibleIndex) topVisibleIndex = index;
        if (index > bottomVisibleIndex) bottomVisibleIndex = index;
      }

      if (!Number.isFinite(topVisibleIndex)) return;

      const nextWindow = {
        start: Math.max(0, topVisibleIndex - TIMELINE_IMAGE_BUFFER_BEHIND),
        end: Math.max(
          TIMELINE_INITIAL_IMAGE_WINDOW.end,
          bottomVisibleIndex + TIMELINE_IMAGE_BUFFER_AHEAD,
        ),
        eagerUntil: Math.max(
          TIMELINE_INITIAL_IMAGE_WINDOW.eagerUntil,
          bottomVisibleIndex >= 0
            ? Math.min(
                bottomVisibleIndex,
                topVisibleIndex + TIMELINE_EAGER_IMAGE_COUNT - 1,
              )
            : TIMELINE_INITIAL_IMAGE_WINDOW.eagerUntil,
        ),
      };

      const currentWindow = imageWindowRef.current;
      if (
        currentWindow.start === nextWindow.start &&
        currentWindow.end === nextWindow.end &&
        currentWindow.eagerUntil === nextWindow.eagerUntil
      ) {
        return;
      }

      imageWindowRef.current = nextWindow;
      setImageWindow(nextWindow);
    },
    [monthGrid],
  );

  const endReachedLockRef = useRef(0);
  const onEndReached = useCallback(() => {
    if (!petId || !hasMore || status !== 'ready') return;

    // Category/month filters still use the same cursor pages. Blocking
    // loadMore here makes the badge count represent all records while the
    // timeline can only render the first page.

    const now = Date.now();
    if (now - endReachedLockRef.current < 800) return;
    endReachedLockRef.current = now;

    loadMore(petId).catch(() => {});
  }, [hasMore, loadMore, petId, status]);

  const jumpToYm = useCallback(
    (ym: string | null, clearNotificationPeriod = false) => {
      markExplicitMonthSelection();
      if (clearNotificationPeriod && (route.params?.notificationPeriod || route.params?.notificationEntryId)) {
        navigation.setParams({ notificationPeriod: undefined, notificationEntryId: undefined });
      }
      setYmFilter(ym);
      setPendingJumpYm(ym ?? JUMP_TO_ALL);
    },
    [markExplicitMonthSelection, navigation, route.params?.notificationEntryId, route.params?.notificationPeriod],
  );

  const showAllNotificationRecords = useCallback(() => {
    jumpToYm(null, true);
    setMainCategory('all');
    setOtherSubCategory(null);
    setOtherModalOpen(false);
  }, [jumpToYm]);

  const openAllRecords = useCallback(() => {
    if (isolated) {
      jumpToYm(null);
      setMainCategory('all');
      setOtherSubCategory(null);
      setOtherModalOpen(false);
      return;
    }
    if (!petId || route.params?.notificationPeriod || notificationOwnerScope) {
      showAllNotificationRecords();
      return;
    }
    navigation.navigate('RecordGallery', { petId, entrySource: 'timeline' });
  }, [isolated, jumpToYm, navigation, notificationOwnerScope, petId, route.params?.notificationPeriod, showAllNotificationRecords]);

  const onPressMainCategory = useCallback((key: MainCategory) => {
    if (key !== 'other') {
      setMainCategory(key);
      setOtherSubCategory(null);
      setOtherModalOpen(false);
      return;
    }
    setMainCategory('other');
    setOtherModalOpen(true);
  }, []);

  const applyOtherSub = useCallback((sub: OtherSubCategory) => {
    setOtherSubCategory(sub);
    setOtherModalOpen(false);
  }, []);

  const clearOtherSub = useCallback(() => {
    setOtherSubCategory(null);
    setOtherModalOpen(false);
  }, []);

  const sortLabel = useMemo(
    () => (sortMode === 'recent' ? '최신순' : '오래된순'),
    [sortMode],
  );
  const monthLabel = useMemo(
    () =>
      ymFilter
        ? isLoggedIn
          ? formatTimelineRecordedMonth(ymFilter) ??
            humanizeTimelineMonthKey(ymFilter)
          : humanizeTimelineMonthKey(ymFilter)
        : isLoggedIn
        ? '전체 기록'
        : '월/전체',
    [isLoggedIn, ymFilter],
  );
  const categoryLabel = useMemo(() => {
    if (mainCategory !== 'other') {
      return (
        TIMELINE_MAIN_CATEGORY_OPTIONS.find(x => x.key === mainCategory)
          ?.label ?? '전체'
      );
    }
    if (!otherSubCategory) {
      return (
        TIMELINE_MAIN_CATEGORY_OPTIONS.find(x => x.key === 'other')?.label ??
        '생활'
      );
    }
    return (
      TIMELINE_OTHER_SUBCATEGORY_OPTIONS.find(x => x.key === otherSubCategory)
        ?.label ??
      TIMELINE_MAIN_CATEGORY_OPTIONS.find(x => x.key === 'other')?.label ??
      '생활'
    );
  }, [mainCategory, otherSubCategory]);
  const visibleMainCategory = isApplyingHomeTotalSummaryEntry
    ? mainCategoryFromParams ?? 'all'
    : mainCategory;
  const visibleOtherSubCategory = isApplyingHomeTotalSummaryEntry
    ? entryOtherSubCategoryFromParams
    : otherSubCategory;
  const requestedCategoryLabel = useMemo(() => {
    if (visibleMainCategory !== 'other') {
      return (
        TIMELINE_MAIN_CATEGORY_OPTIONS.find(
          item => item.key === visibleMainCategory,
        )?.label ?? '전체'
      );
    }

    if (!visibleOtherSubCategory) return '생활';

    return (
      TIMELINE_OTHER_SUBCATEGORY_OPTIONS.find(
        item => item.key === visibleOtherSubCategory,
      )?.label ?? '생활'
    );
  }, [visibleMainCategory, visibleOtherSubCategory]);
  const visibleCategoryLabel = isApplyingHomeTotalSummaryEntry
    ? requestedCategoryLabel
    : categoryLabel;
  const visibleYmFilter = isApplyingHomeTotalSummaryEntry ? null : ymFilter;
  const visibleMonthLabel = isApplyingHomeTotalSummaryEntry
    ? isLoggedIn
      ? '전체 기록'
      : '월/전체'
    : monthLabel;
  const visibleCategoryCounts = isHomeTotalSummaryControlsLoading
    ? EMPTY_TIMELINE_CATEGORY_COUNTS
    : ymFilter ? monthlyCategoryCounts ?? EMPTY_TIMELINE_CATEGORY_COUNTS : categoryCounts;
  const floatingCreateButtonBottom = useMemo(
    () => (toolbarHeight ?? insets.bottom) + 12,
    [toolbarHeight, insets.bottom],
  );
  // A full-width four-column list cannot share its last visible band with the FAB.
  const reserveCreateLane = !isolated && windowWidth <= 320;
  const renderItem = useCallback<ListRenderItem<string>>(({ item }) => {
    const dayTitle = monthGrid.dayTitles.get(item);
    if (dayTitle) return (
      <AppText accessibilityRole="header" preset="unifiedLabel" style={styles.monthGridDay} testID={item}>
        {dayTitle}
      </AppText>
    );
    const record = recordsById[item];
    if (!record) return null;
    return (
      <View style={styles.monthGridCell}>
        <View style={styles.monthGridSquare}>
          <RecordGalleryThumbnail record={record} onOpen={isolated ? undefined : onPressItem}
            contextLabel={notificationOwnerScope ? pets.find(pet => pet.id === record.petId)?.name : undefined} />
        </View>
      </View>
    );
  }, [isolated, monthGrid, notificationOwnerScope, onPressItem, pets, recordsById]);

  const keyExtractor = useCallback((itemId: string) => itemId, []);
  const getItemType = useCallback(
    (itemId: string) => monthGrid.dayTitles.has(itemId) ? 'month-day' : 'memory',
    [monthGrid],
  );
  const overrideMonthGridLayout = useCallback((layout: { span?: number }, itemId: string) => {
    layout.span = monthGrid.dayTitles.has(itemId) ? RECORD_GALLERY_COLUMNS : 1;
  }, [monthGrid]);

  const listFooterComponent = useMemo(() => (
    <TimelineListFooter
      visibleCount={filteredIds.length}
      hasMore={hasMore}
      status={status}
      onShowAllRecords={notificationPeriod ? showAllNotificationRecords : undefined}
    />
  ), [filteredIds.length, hasMore, notificationPeriod, showAllNotificationRecords, status]);

  const listEmptyComponent = useMemo(() => {
    const shouldRenderActualEmpty = shouldShowTimelineEmpty({
      isEntryPending: isApplyingHomeTotalSummaryEntry,
      status,
      filteredCount: filteredIds.length,
    });

    if (status === 'error') {
      return (
        <View style={styles.empty}>
          <AppText
            typographyRole="celebration"
            preset="unifiedTitle"
            style={styles.emptyTitle}
          >
            기록을 불러오지 못했어요
          </AppText>
          <AppText preset="unifiedBody" style={styles.emptyDesc}>
            네트워크를 확인한 뒤 다시 시도해 주세요.
          </AppText>
          <CtaButton
            role="primary"
            activeOpacity={0.9}
            style={[styles.primary, {}]}
            onPress={onRefresh}
          >
            <CtaText preset="unifiedBody" style={styles.primaryText}>
              다시 불러오기
            </CtaText>
          </CtaButton>
        </View>
      );
    }

    if (
      isHomeTotalSummaryListLoading ||
      status === 'loading' ||
      status === 'idle' ||
      !shouldRenderActualEmpty
    ) {
      return (
        <View style={styles.empty}>
          <ActivityIndicator />
          <AppText preset="unifiedBody" style={styles.emptyDesc}>
            기록을 불러오는 중이에요.
          </AppText>
        </View>
      );
    }

    const emptyCopy = getTimelineEmptyCopy(mainCategory, otherSubCategory, selectedPet?.name);
    return (
      <View style={styles.empty}>
        <AppText
          typographyRole="celebration"
          preset="unifiedTitle"
          style={styles.emptyTitle}
        >
          {emptyCopy.title}
        </AppText>
        <AppText preset="unifiedBody" style={styles.emptyDesc}>
          {emptyCopy.description}
        </AppText>
        {isolated ? null : <CtaButton
          role="primary"
          activeOpacity={0.9}
          style={[styles.primary, {}]}
          onPress={onPressCreate}
        >
          <CtaText preset="unifiedBody" style={styles.primaryText}>
            기록 시작하기
          </CtaText>
        </CtaButton>}
      </View>
    );
  }, [
    filteredIds.length,
    selectedPet?.name,
    mainCategory,
    otherSubCategory,
    isApplyingHomeTotalSummaryEntry,
    isHomeTotalSummaryListLoading,
    onPressCreate,
    onRefresh,
    status,
    isolated,
  ]);

  const listExtraData = useMemo(
    () => ({
      imageWindow,
      focusedMemoryId,
      timelineEntityVersion,
      levelSummary,
      earnedTitles,
      season,
    }),
    [
      earnedTitles,
      focusedMemoryId,
      imageWindow,
      levelSummary,
      timelineEntityVersion,
      season,
    ],
  );

  const onPressBack = useEntryAwareBackAction({
    entrySource: isolated ? undefined : route.params?.entrySource,
    onHome: () => {
      if (isHomeTotalSummaryEntry && entryRequestId !== null) {
        invalidateTimelineEntryRequest(entryRequestId);
      }
      navigation.navigate('HomeTab');
    },
    onMore: () => {
      openMoreDrawer();
    },
    onFallback: isolated?.onBack ?? (() => {
      if (route.params?.notificationOpen) {
        navigation.goBack();
        return;
      }
      navigation.navigate('HomeTab');
    }),
  });

  const onToggleSort = useCallback(
    () => setSortMode(prev => (prev === 'recent' ? 'oldest' : 'recent')),
    [],
  );
  const currentMonth = getKstYmd().slice(0, 7);
  const pickerMonth = ymFilter ?? latestRecordedMonth ?? availableYmList[0] ?? currentMonth;
  const currentYear = Number(currentMonth.slice(0, 4));
  const listHeaderComponent = useMemo(
    () => (
      <TimelineSeasonalHeader
        season={season}
        width={listWidth}
        fontScale={fontScale}
        level={levelSummary}
        titles={earnedTitles}
        summary={totalSummary}
        onPressBack={onPressBack}
      >
        <View style={styles.timelineControlsCard} testID="timeline-period-controls-card">
          <MenuGlassSurface radius={8} testID="timeline-period-controls-glass" />
          <TimelineMonthPicker monthKey={pickerMonth} currentYear={currentYear}
            availableMonths={availableYmList} onMonthChange={jumpToYm} />
        </View>
        <View style={[styles.timelineControlsCard, styles.recordControlsCard]} testID="timeline-record-controls-card">
          <MenuGlassSurface radius={8} testID="timeline-record-controls-glass" />
          <TimelineSeasonalControls
            season={season}
            sortLabel={sortLabel}
            monthLabel={visibleMonthLabel}
            mainCategory={visibleMainCategory}
            categoryLabel={visibleCategoryLabel}
            counts={visibleCategoryCounts}
            monthScoped={Boolean(ymFilter)}
            sortActive={sortMode === 'oldest'}
            transitioning={isHomeTotalSummaryControlsLoading || monthlyCountsPending || (notificationScoped && hasMore)}
            onToggleSort={onToggleSort}
            onShowAllRecords={openAllRecords}
            onPressCategory={onPressMainCategory}
          />
        </View>
        {visibleMainCategory !== 'all' ? (
          <AppText preset="unifiedMeta" style={styles.selectedCategoryCount}
            accessibilityLiveRegion="polite" testID="timeline-selected-category-count">
            {selectedCategoryCount === null ? '집계 중' : `총 ${selectedCategoryCount.toLocaleString('ko-KR')}개`}
          </AppText>
        ) : null}
        {notificationPeriod ? (
          <View style={styles.notificationPeriod} testID="timeline-notification-period">
            <AppText preset="unifiedMeta" style={styles.notificationPeriodText}>
              {formatYmdToDots(notificationPeriod.startDate)} ~ {formatYmdToDots(addDaysToYmd(notificationPeriod.endDate, -1))} 기록
            </AppText>
          </View>
        ) : null}
      </TimelineSeasonalHeader>
    ),
    [
      season,
      listWidth,
      fontScale,
      levelSummary,
      totalSummary,
      earnedTitles,
      visibleMainCategory,
      selectedCategoryCount,
      onPressBack,
      sortLabel,
      sortMode,
      visibleMonthLabel,
      visibleCategoryLabel,
      visibleCategoryCounts,
      ymFilter,
      isHomeTotalSummaryControlsLoading,
      monthlyCountsPending,
      onToggleSort,
      onPressMainCategory,
      pickerMonth,
      currentYear,
      availableYmList,
      jumpToYm,
      openAllRecords,
      notificationPeriod,
      notificationScoped,
      hasMore,
    ],
  );

  const goSignIn = useCallback(() => {
    navigation.navigate('SignIn');
  }, [navigation]);

  if (!isLoggedIn) {
    return (
      <View style={[styles.screen, { paddingTop: insets.top }]}>
        <LavenderScreenBackground testID="timeline-background-gradient" />
        <AppHeaderLayout descriptionHelp subtitle="아이와 함께한 순간을 차곡차곡 모아요" topInset={0} style={styles.header}>
          <View style={styles.headerSideSlot}>
            <TouchableOpacity
              activeOpacity={0.88}
              style={styles.backButton}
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
            타임라인
          </AppText>
          <HeaderHelpButton topic="timeline" />
        </AppHeaderLayout>

        <ControlsBar
          sortLabel={sortLabel}
          monthLabel={visibleMonthLabel}
          isMonthFiltered={Boolean(visibleYmFilter)}
          mainCategory={visibleMainCategory}
          categoryLabel={visibleCategoryLabel}
          categoryCounts={visibleCategoryCounts}
          onToggleSort={goSignIn}
          onOpenMonthModal={goSignIn}
          onPressMainCategory={() => {
            goSignIn();
          }}
          theme={guestTimelineTheme}
        />

        <View style={styles.guestGateWrap}>
          <View style={styles.empty}>
            <AppText
              typographyRole="celebration"
              preset="unifiedTitle"
              style={styles.emptyTitle}
            >
              NURI의 모든 기능을 경험해 보세요
            </AppText>
            <AppText preset="unifiedBody" style={styles.emptyDesc}>
              로그인 후 반려동물의 기록과 시간을
            </AppText>
            <AppText preset="unifiedBody" style={styles.emptyDesc}>
              타임라인으로 차분하게 모아볼 수 있어요
            </AppText>
            <TouchableOpacity
              activeOpacity={0.9}
              style={[styles.primary, { backgroundColor: theme.colors.brand }]}
              onPress={goSignIn}
            >
              <AppText preset="unifiedBody" style={styles.primaryText}>
                로그인하고 기록하기
              </AppText>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  }

  return (
    <View
      onLayout={onListLayout}
      style={[styles.screen, { paddingTop: insets.top }]}
    >
      <LavenderScreenBackground testID="timeline-background-gradient" />
      <FlashList
        key={isHomeTotalSummaryEntry ? `timeline-entry-${entryGeneration}` : 'timeline-grid'}
        testID="timeline-month-grid"
        style={reserveCreateLane ? {
          marginBottom: floatingCreateButtonBottom + styles.floatingCreateButton.minHeight + 4,
        } : undefined}
        numColumns={RECORD_GALLERY_COLUMNS}
        ref={listRef}
        data={monthGrid.ids}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        drawDistance={TIMELINE_ITEM_HEIGHT * TIMELINE_WINDOW_SIZE}
        getItemType={getItemType}
        overrideItemLayout={overrideMonthGridLayout}
        extraData={listExtraData}
        contentContainerStyle={[
          renderedFilteredIds.length ? styles.list : styles.listEmpty,
          reserveCreateLane ? null : { paddingBottom: (toolbarHeight ?? insets.bottom) + 16 },
        ]}
        refreshing={refreshing}
        onRefresh={isolated ? undefined : onRefresh}
        onEndReached={onEndReached}
        onEndReachedThreshold={0.6}
        onViewableItemsChanged={onViewableItemsChanged}
        ListHeaderComponent={listHeaderComponent}
        ListFooterComponent={listFooterComponent}
        ListEmptyComponent={listEmptyComponent}
        removeClippedSubviews
        onContentSizeChange={handleListContentSizeChange}
        keyboardShouldPersistTaps="handled"
      />

      {isolated ? null : <TimelineCreateButton
        bottom={floatingCreateButtonBottom}
        rightInset={insets.right}
        onPress={onPressCreate}
      />}

      <Modal
        visible={otherModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setOtherModalOpen(false)}
      >
        <Pressable
          style={[
            styles.modalBackdrop,
            { backgroundColor: theme.colors.overlay },
          ]}
          onPress={() => setOtherModalOpen(false)}
        >
          <Pressable
            style={[
              styles.modalCard,
              {
                backgroundColor: 'transparent',
                borderColor: 'rgba(255,255,255,0.78)',
                maxHeight: modalMaxHeight,
              },
            ]}
            onPress={() => {}}
          >
            <MenuGlassSurface radius={18} backed />
            <AppText
              typographyRole="sectionTitle"
              preset="unifiedTitle"
              style={[styles.modalTitle, { color: theme.colors.textPrimary }]}
            >
              생활 카테고리
            </AppText>

            <ScrollView
              style={styles.modalOptionsScroll}
              contentContainerStyle={styles.modalOptionsContent}
              showsVerticalScrollIndicator={false}
            >
              <TouchableOpacity
                activeOpacity={0.9}
                style={[styles.modalItem, { borderColor: theme.colors.border }]}
                onPress={clearOtherSub}
              >
                <AppText
                  preset="unifiedBody"
                  style={[
                    styles.modalItemText,
                    { color: theme.colors.textPrimary },
                  ]}
                >
                  전체 보기
                </AppText>
              </TouchableOpacity>

              {TIMELINE_OTHER_SUBCATEGORY_OPTIONS.map(option => (
                <TouchableOpacity
                  key={option.key}
                  activeOpacity={0.9}
                  style={[
                    styles.modalItem,
                    { borderColor: theme.colors.border },
                  ]}
                  onPress={() => applyOtherSub(option.key)}
                >
                  <AppText
                    preset="unifiedBody"
                    style={[
                      styles.modalItemText,
                      { color: theme.colors.textPrimary },
                    ]}
                  >
                    {option.label}
                  </AppText>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}
