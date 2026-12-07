import { usePetDisplayName } from '../../hooks/usePetDisplayName';
import { formatPetCopy } from '../../utils/petDisplayName';
// 파일: src/components/records/FrequentRecordsSection.tsx
// 목적:
// - 홈에서 빠른 기록 진입과 선택된 반려동물의 최신 기록 요약을 함께 제공한다.
// - 유리 패널 위의 위젯은 공통 반사광과 베벨 재질로 구분한다.

import AppText from '../../app/ui/AppText';
import React, { memo, useMemo } from 'react';
import { AppState, Pressable, useWindowDimensions, View, type AppStateStatus } from 'react-native';
import NuriSemanticIcon from '../icons/NuriSemanticIcon';
import { useIsFocused } from '@react-navigation/native';

import type { MemoryRecord } from '../../services/supabase/memories';
import {
  buildFrequentRecordSummaries,
  type FrequentRecordCategory,
  type FrequentRecordSummary,
} from '../../services/home/frequentRecords';
import type { buildPetThemePalette } from '../../services/pets/themePalette';
import { HomeSectionGlass } from '../home/HomeSectionGlass';
import { useHomeContentTextStyle } from '../home/HomeSeasonContext';
import {
  HomeSectionHeader,
  isHomeSectionConfirmedEmpty,
} from '../home/HomeSectionHeader';
import { HomeFloatingWidgetSurface } from '../home/HomeWidgetMaterial';
import { styles } from './FrequentRecordsSection.styles';

type PetTheme = ReturnType<typeof buildPetThemePalette>;
type RecordStatus =
  | 'idle'
  | 'loading'
  | 'ready'
  | 'refreshing'
  | 'loadingMore'
  | 'error';

type FrequentRecordsSectionProps = {
  walkStartsGps?: boolean;
  onOpenWalkHistory?: () => void;
  footer?: React.ReactNode;
  petTheme: PetTheme;
  records: ReadonlyArray<MemoryRecord>;
  recordStatus: RecordStatus;
  now?: Date;
  onPressCategory: (category: FrequentRecordCategory) => void;
  onPressAll: () => void;
};

const RELATIVE_TIME_REFRESH_MS = 60_000;

const CATEGORY_META: Record<
  FrequentRecordCategory,
  { label: string; icon: string }
> = {
  walk: { label: '산책', icon: 'walk' },
  meal: { label: '식사', icon: 'silverware-fork-knife' },
  health: { label: '건강', icon: 'heart-pulse' },
  grooming: { label: '미용', icon: 'content-cut' },
};

function RecordSummaryCard({
  item,
  accentColor,
  onPress,
  gpsWalk = false,
  walkHistory = false,
}: {
  item: FrequentRecordSummary;
  accentColor: string;
  onPress: () => void;
  gpsWalk?: boolean;
  walkHistory?: boolean;
}) {
  const { fontScale } = useWindowDimensions();
  const contentTextStyle = useHomeContentTextStyle();
  const titleColor = contentTextStyle?.color ?? styles.recordLabel.color;
  const enlarged = fontScale > 1;
  const meta = CATEGORY_META[item.category];
  const accessibilityLabel = item.hasRecentRecord
    ? `${meta.label} 기록하기, 최근 기록 ${
        item.relativeTimeLabel ?? '확인 불가'
      }, ${item.summaryLabel}`
    : `${meta.label} 기록하기, 아직 기록이 없습니다`;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={walkHistory ? '산책 기록 보기' : gpsWalk ? '산책 시작 화면 열기' : accessibilityLabel}
      testID={gpsWalk ? 'home-first-walk' : undefined}
      onPress={onPress}
      style={({ pressed }) => [
        styles.recordCard,
        enlarged ? { aspectRatio: undefined, minHeight: 156 } : null,
        pressed ? styles.recordCardPressed : null,
      ]}
    >
      <HomeFloatingWidgetSurface
        radius={12}
        testIDPrefix="frequent-record-glass"
      />
      <View
        testID="frequent-record-open-indicator"
        pointerEvents="none"
        accessible={false}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={styles.recordOpenIndicator}
      >
        <NuriSemanticIcon family="feather" name="arrow-up-right" size={15} color={titleColor} preserveOriginal />
      </View>
      <View style={[styles.recordContentStack, enlarged ? { flex: 0 } : null]}>
        <View style={styles.recordIconSlot}>
          <View style={styles.recordIconWrap}>
            <NuriSemanticIcon
              family="material"
              name={meta.icon}
              size={23}
              color={accentColor}
            />
          </View>
        </View>
        <View style={styles.recordTitleSlot}>
          <AppText
            preset="unifiedLabel"
            style={[styles.recordLabel, contentTextStyle]}
            numberOfLines={1}
          >
            {walkHistory ? '산책 기록' : meta.label}
          </AppText>
        </View>
        <View style={styles.recordTimeSlot}>
          {item.relativeTimeLabel ? (
            <View style={styles.relativeTimeLabel}>
              <AppText
                preset="unifiedBody"
                style={[styles.relativeTimeText, contentTextStyle]}
              >
                {item.relativeTimeLabel}
              </AppText>
            </View>
          ) : (
            <View style={styles.relativeTimePlaceholder} />
          )}
        </View>
        <View style={styles.recordSummarySlot}>
          <AppText
            preset="unifiedBody"
            style={styles.recordSummary}
            numberOfLines={2}
            ellipsizeMode="tail"
          >
            {item.summaryLabel}
          </AppText>
        </View>
      </View>
    </Pressable>
  );
}

function FrequentRecordsSectionBase({
  petTheme,
  records,
  recordStatus,
  now,
  onPressCategory,
  onPressAll,
  footer,
  walkStartsGps = false,
  onOpenWalkHistory,
}: FrequentRecordsSectionProps) {
  const petName = usePetDisplayName();
  const isScreenFocused = useIsFocused();
  const [currentTime, setCurrentTime] = React.useState(() => now ?? new Date());

  React.useEffect(() => {
    if (now) {
      setCurrentTime(now);
      return;
    }

    if (!isScreenFocused || AppState.currentState !== 'active') return;

    const syncCurrentTime = () => setCurrentTime(new Date());
    syncCurrentTime();

    const timer = setInterval(syncCurrentTime, RELATIVE_TIME_REFRESH_MS);
    const appStateSubscription = AppState.addEventListener(
      'change',
      (nextState: AppStateStatus) => {
        if (nextState === 'active') syncCurrentTime();
      },
    );

    return () => {
      clearInterval(timer);
      appStateSubscription.remove();
    };
  }, [isScreenFocused, now]);

  const summaries = useMemo(
    () => buildFrequentRecordSummaries(records, currentTime),
    [currentTime, records],
  );
  const isLoading =
    (recordStatus === 'idle' || recordStatus === 'loading') &&
    records.length === 0;
  const hasError = recordStatus === 'error' && records.length === 0;

  return (
    <HomeSectionGlass
      testID="home-glass-frequent-records"
      style={styles.section}
    >
      <View style={styles.headerRow}>
        <HomeSectionHeader
          title="자주 쓰는 기록"
          description={formatPetCopy("우리 아이의 일상을 빠르게 기록해보세요", petName)}
          color={petTheme.primary}
          hideAction={isHomeSectionConfirmedEmpty(
            recordStatus === 'ready',
            records.length,
          )}
          action={{ onPress: onPressAll, accessibilityLabel: '전체 기록 보기' }}
        />
      </View>

      {isLoading ? (
        <View style={styles.statusBox}>
          <AppText preset="unifiedBody" style={styles.statusText}>
            최근 기록을 불러오는 중이에요.
          </AppText>
        </View>
      ) : hasError ? (
        <View style={styles.statusBox}>
          <AppText preset="unifiedBody" style={styles.statusText}>
            기록을 확인할 수 없어요.
          </AppText>
        </View>
      ) : (
        <View style={styles.grid}>
          {summaries.map(item => (
            <RecordSummaryCard
              key={item.category}
              item={item}
              accentColor={petTheme.primary}
              onPress={item.category === 'walk' && onOpenWalkHistory ? onOpenWalkHistory : () => onPressCategory(item.category)}
              gpsWalk={walkStartsGps && !onOpenWalkHistory && item.category === 'walk'}
              walkHistory={!!onOpenWalkHistory && item.category === 'walk'}
            />
          ))}
        </View>
      )}
      {footer}
    </HomeSectionGlass>
  );
}

export const FrequentRecordsSection = memo(FrequentRecordsSectionBase);
