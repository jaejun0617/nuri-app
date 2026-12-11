import { useSeasonActionColors } from '../../app/theme/useSeasonActionColors';
import { AppHeaderLayout } from '../../components/navigation/AppHeaderLayout';
import { APP_HEADER } from '../../components/navigation/headerAppearance';
import CtaButton, { CtaText } from '../../app/ui/CtaButton';
// 파일: src/screens/Schedules/ScheduleEditScreen.tsx
// 역할:
// - 기존 일정을 불러와 날짜/시간/카테고리/반복/알림 정보를 수정
// - 수정 완료 시 상세 화면과 목록 화면이 바로 최신 상태를 반영하도록 연결
// - 생성 화면과 동일한 입력 경험을 유지하면서도 기존 값 초기화를 책임짐

import AppTextInput from '../../app/ui/AppTextInput';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, TouchableOpacity, View } from 'react-native';
import { NuriAlert as Alert } from '../../app/ui/NuriAlert';
import {
  useFocusEffect,
  useNavigation,
  useRoute,
} from '@react-navigation/native';
import { useQueryClient } from '@tanstack/react-query';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  KeyboardAwareScrollView,
  KeyboardAvoidingView,
  useKeyboardState,
  type KeyboardAwareScrollViewRef,
} from 'react-native-keyboard-controller';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import Feather from '../../components/icons/NuriFeatherIcon';
import NuriSemanticIcon from '../../components/icons/NuriSemanticIcon';

import AppText from '../../app/ui/AppText';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import { SeasonalFormBackground, SeasonalFormPanel } from '../../components/common/SeasonalFormSurface';
import ScheduleReminderNotice from '../../components/common/ScheduleReminderNotice';
import DatePickerModal from '../../components/date-picker/DatePickerModal';
import type { RootStackParamList } from '../../navigation/RootNavigator';
import { resolveScheduleReturnTarget } from '../../navigation/scheduleReturn';
import type { RootScreenRoute } from '../../navigation/types';
import { createLatestRequestController } from '../../services/app/async';
import {
  getBrandedErrorMeta,
  getErrorMessage,
} from '../../services/app/errors';
import {
  fetchScheduleById,
  updateSchedule,
  type PetSchedule,
  type ScheduleCategory,
  type ScheduleColorKey,
  type ScheduleIconKey,
  type ScheduleRepeatRule,
} from '../../services/supabase/schedules';
import {
  buildReminderMinutesFromSelection,
  formatReminderMinutesSummary,
  formatScheduleDateSummary,
  getAutoScheduleIconKey,
  mapScheduleSubCategoryToOtherUiKey,
  normalizeScheduleDateInput,
  normalizeScheduleTimeInput,
  parseReminderSelection,
  resolveScheduleSubCategoryOnEdit,
  SCHEDULE_CATEGORY_OPTIONS,
  SCHEDULE_COLOR_OPTIONS,
  SCHEDULE_ICON_OPTIONS,
  SCHEDULE_OTHER_UI_SUBCATEGORY_OPTIONS,
  SCHEDULE_REMINDER_OPTIONS,
  SCHEDULE_REPEAT_OPTIONS,
  SCHEDULE_WRITE_CATEGORY_OPTIONS,
  SCHEDULE_WRITE_OTHER_UI_SUBCATEGORY_OPTIONS,
  toScheduleDateInput,
  buildScheduleStartsAtIso,
  getScheduleFormDateTime,
  type ScheduleOtherUiSubCategoryKey,
  type ScheduleReminderOptionKey,
} from '../../services/schedules/form';
import {
  checkScheduleNotificationPermission,
  captureScheduleNotificationLifecycle,
  clearScheduleNotification,
  getScheduleNotificationHelperText,
  getScheduleNotificationSyncFeedback,
  requestScheduleNotificationPermission,
  upsertScheduleNotification,
} from '../../services/schedules/notifications';
import { useScheduleNotificationSettings } from '../../hooks/useScheduleNotificationSettings';
import { NEUTRAL_UI_PALETTE } from '../../services/pets/themePalette';

import { useScheduleStore } from '../../store/scheduleStore';
import { showToast } from '../../store/uiStore';
import { styles } from './ScheduleCreateScreen.styles';

type Nav = NativeStackNavigationProp<RootStackParamList, 'ScheduleEdit'>;
type Route = RootScreenRoute<'ScheduleEdit'>;

function ScheduleEditOptionGrid({ children, testID }: React.PropsWithChildren<{ testID: string }>) {
  return (
    <View style={styles.optionRow} testID={testID}>
      {React.Children.map(children, child => (
        <View style={styles.editOptionGridSlot}>{child}</View>
      ))}
    </View>
  );
}

export default function ScheduleEditScreen() {
  const [reminderNoticeVisible, setReminderNoticeVisible] = useState(false);
  const navigation = useNavigation<Nav>();
  const route = useRoute<Route>();
  const queryClient = useQueryClient();
  const insets = useSafeAreaInsets();
  const keyboardVisible = useKeyboardState(state => state.isVisible);
  const { petId, scheduleId } = route.params;
  const returnTo = route.params.returnTo;
  const resolvedReturnTo = resolveScheduleReturnTarget(
    returnTo,
    route.params.entrySource,
  );

  const refresh = useScheduleStore(s => s.refresh);

  const actionColors = useSeasonActionColors();
  const petTheme = { ...NEUTRAL_UI_PALETTE, primary: actionColors.main, deep: actionColors.main, tint: actionColors.sub, border: actionColors.main };

  const [schedule, setSchedule] = useState<PetSchedule | null>(null);
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [dateText, setDateText] = useState('');
  const [timeText, setTimeText] = useState('10:00');
  const [allDay, setAllDay] = useState(false);
  const [category, setCategory] = useState<ScheduleCategory>('health');
  const [otherUiSubCategoryKey, setOtherUiSubCategoryKey] =
    useState<ScheduleOtherUiSubCategoryKey | null>(null);
  const [iconKey, setIconKey] = useState<ScheduleIconKey>('medical-bag');
  const [colorKey, setColorKey] = useState<ScheduleColorKey>('brand');
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [exitConfirmVisible, setExitConfirmVisible] = useState(false);
  const [dateModalVisible, setDateModalVisible] = useState(false);
  const [repeatRule, setRepeatRule] = useState<ScheduleRepeatRule>('none');
  const [reminderKey, setReminderKey] =
    useState<ScheduleReminderOptionKey>('none');
  const [customReminderMinutesText, setCustomReminderMinutesText] =
    useState('');
  const {
    settings: notificationSettings,
    refresh: refreshNotificationSettings,
  } = useScheduleNotificationSettings();
  const notificationPermissionStatus =
    notificationSettings?.permission ?? 'unsupported';
  const categoryOptions = useMemo(
    () =>
      category === 'health'
        ? SCHEDULE_CATEGORY_OPTIONS
        : SCHEDULE_WRITE_CATEGORY_OPTIONS,
    [category],
  );
  const otherSubCategoryOptions = useMemo(
    () =>
      otherUiSubCategoryKey === 'hospital'
        ? SCHEDULE_OTHER_UI_SUBCATEGORY_OPTIONS
        : SCHEDULE_WRITE_OTHER_UI_SUBCATEGORY_OPTIONS,
    [otherUiSubCategoryKey],
  );
  const hasUnsavedChanges = useMemo(() => {
    if (!schedule) return false;

    const { dateText: nextDateText, timeText: nextTimeText } =
      getScheduleFormDateTime(schedule.startsAt, schedule.allDay);

    return (
      title.trim() !== schedule.title.trim() ||
      note.trim() !== (schedule.note ?? '').trim() ||
      dateText !== nextDateText ||
      timeText !== nextTimeText ||
      allDay !== schedule.allDay ||
      category !== schedule.category ||
      otherUiSubCategoryKey !==
        mapScheduleSubCategoryToOtherUiKey(
          schedule.category,
          schedule.subCategory,
        ) ||
      iconKey !== schedule.iconKey ||
      colorKey !== schedule.colorKey ||
      repeatRule !== schedule.repeatRule ||
      reminderKey !==
        parseReminderSelection(schedule.reminderMinutes).reminderKey ||
      customReminderMinutesText !==
        parseReminderSelection(schedule.reminderMinutes)
          .customReminderMinutesText
    );
  }, [
    allDay,
    category,
    colorKey,
    dateText,
    iconKey,
    note,
    otherUiSubCategoryKey,
    customReminderMinutesText,
    reminderKey,
    repeatRule,
    schedule,
    timeText,
    title,
  ]);

  const goBackByEntrySource = useCallback(() => {
    navigation.goBack();
  }, [navigation]);

  const onPressBack = useCallback(() => {
    if (saving) return;
    if (hasUnsavedChanges) {
      setExitConfirmVisible(true);
      return;
    }
    goBackByEntrySource();
  }, [goBackByEntrySource, hasUnsavedChanges, saving]);

  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener(
        'hardwareBackPress',
        () => {
          onPressBack();
          return true;
        },
      );

      return () => {
        subscription.remove();
      };
    }, [onPressBack]),
  );

  useEffect(() => {
    const request = createLatestRequestController();
    async function run() {
      const requestId = request.begin();
      try {
        const next = await fetchScheduleById(scheduleId);
        if (!request.isCurrent(requestId)) return;
        const formDateTime = getScheduleFormDateTime(
          next.startsAt,
          next.allDay,
        );
        setSchedule(next);
        setTitle(next.title);
        setNote(next.note ?? '');
        setDateText(formDateTime.dateText);
        setTimeText(formDateTime.timeText);
        setAllDay(next.allDay);
        setCategory(next.category);
        setOtherUiSubCategoryKey(
          mapScheduleSubCategoryToOtherUiKey(next.category, next.subCategory),
        );
        setIconKey(next.iconKey);
        setColorKey(next.colorKey);
        setRepeatRule(next.repeatRule);
        const reminderSelection = parseReminderSelection(next.reminderMinutes);
        setReminderKey(reminderSelection.reminderKey);
        setCustomReminderMinutesText(
          reminderSelection.customReminderMinutesText,
        );
      } catch (error) {
        if (request.isCurrent(requestId)) {
          const { title: alertTitle, message } = getBrandedErrorMeta(
            error,
            'schedule-fetch',
          );
          Alert.alert(alertTitle, message);
          navigation.goBack();
        }
      } finally {
        if (request.isCurrent(requestId)) setLoading(false);
      }
    }
    run().catch(() => {
      // handled inside run
    });
    return () => {
      request.cancel();
    };
  }, [navigation, scheduleId]);

  const onConfirmDate = useCallback((nextDate: Date) => {
    setDateText(toScheduleDateInput(nextDate).replace(/-/g, '.'));
    setDateModalVisible(false);
  }, []);

  const onConfirmDateTime = useCallback(
    (nextDate: Date, nextTimeText: string) => {
      try {
        const normalized = normalizeScheduleTimeInput(nextTimeText);
        setDateText(toScheduleDateInput(nextDate).replace(/-/g, '.'));
        setTimeText(normalized);
        setDateModalVisible(false);
      } catch (error) {
        Alert.alert('시간 확인', getErrorMessage(error));
      }
    },
    [],
  );

  const onSelectCategory = useCallback((nextCategory: ScheduleCategory) => {
    setCategory(nextCategory);
    if (nextCategory !== 'other') {
      setOtherUiSubCategoryKey(null);
      setIconKey(getAutoScheduleIconKey(nextCategory));
    } else {
      setOtherUiSubCategoryKey(prev => {
        const nextOtherKey = prev ?? 'etc';
        setIconKey(getAutoScheduleIconKey(nextCategory, nextOtherKey));
        return nextOtherKey;
      });
    }
  }, []);

  const onSelectOtherSubCategory = useCallback(
    (nextKey: ScheduleOtherUiSubCategoryKey) => {
      setOtherUiSubCategoryKey(nextKey);
      setIconKey(getAutoScheduleIconKey('other', nextKey));
    },
    [],
  );

  const onSelectReminder = useCallback(
    async (nextKey: ScheduleReminderOptionKey) => {
      setReminderKey(nextKey);
      if (nextKey === 'none') {
        setCustomReminderMinutesText('');
        return;
      }

      const currentPermission = await checkScheduleNotificationPermission();
      if (currentPermission === 'granted') {
        await refreshNotificationSettings();
        return;
      }

      const requestedPermission = await requestScheduleNotificationPermission();
      await refreshNotificationSettings();

      if (requestedPermission !== 'granted') {
        Alert.alert(
          '알림 권한 필요',
          '권한이 허용되지 않으면 일정 데이터에는 저장되지만 실제 기기 알림은 오지 않아요.',
        );
      }
    },
    [refreshNotificationSettings],
  );

  const onSubmit = useCallback(async () => {
    if (!schedule) return;
    if (!title.trim()) {
      Alert.alert('일정 제목을 입력해 주세요.');
      return;
    }

    try {
      setSaving(true);
      const normalizedDate = normalizeScheduleDateInput(dateText);
      const startsAtIso = buildScheduleStartsAtIso(
        normalizedDate,
        timeText,
        allDay,
      );
      const reminderMinutes = buildReminderMinutesFromSelection({
        reminderKey,
        customReminderMinutesText,
        startsAt: startsAtIso,
      });
      if (reminderKey !== 'none' && reminderMinutes.length === 0) {
        setReminderNoticeVisible(true);
        return;
      }
      const notificationLifecycle = captureScheduleNotificationLifecycle();

      await updateSchedule({
        scheduleId: schedule.id,
        petId: schedule.petId,
        title: title.trim(),
        note: note.trim() || null,
        startsAt: startsAtIso,
        allDay,
        category,
        subCategory: resolveScheduleSubCategoryOnEdit({
          category,
          existingSubCategory: schedule.subCategory,
          otherUiKey: otherUiSubCategoryKey,
        }),
        iconKey,
        colorKey,
        completedAt: schedule.completedAt,
        linkedMemoryId: schedule.linkedMemoryId,
        repeatRule,
        repeatInterval: schedule.repeatInterval,
        repeatUntil: schedule.repeatUntil,
        reminderMinutes,
        source: schedule.source,
        externalCalendarId: schedule.externalCalendarId,
        externalEventId: schedule.externalEventId,
        syncStatus: schedule.syncStatus,
      });

      // The write may have succeeded before another device deleted or changed
      // the schedule. Do not arm an alarm from the acknowledged form payload.
      const lifecycleIsCurrent = () =>
        captureScheduleNotificationLifecycle().generation === notificationLifecycle.generation;
      if (!lifecycleIsCurrent()) return;
      let confirmedSchedule: PetSchedule | null;
      try {
        confirmedSchedule = await fetchScheduleById(schedule.id);
      } catch (error) {
        if (!lifecycleIsCurrent()) return;
        if (error && typeof error === 'object' && 'code' in error && error.code === 'PGRST116') {
          confirmedSchedule = null;
        } else {
          clearScheduleNotification(schedule.id);
          Alert.alert(
            '최신 일정 상태를 확인하지 못했어요',
            '기기 알림은 예약하지 않았어요. 연결을 확인한 뒤 다시 시도해 주세요.',
          );
          return;
        }
      }
      if (!lifecycleIsCurrent()) return;
      const currentSchedule =
        confirmedSchedule?.userId === schedule.userId &&
        confirmedSchedule.petId === schedule.petId &&
        confirmedSchedule.syncStatus !== 'deleted'
          ? confirmedSchedule
          : null;
      const notificationResult = currentSchedule
        ? await upsertScheduleNotification(currentSchedule, notificationLifecycle)
        : clearScheduleNotification(schedule.id);
      if (!lifecycleIsCurrent()) return;
      if (currentSchedule) {
        const feedback = getScheduleNotificationSyncFeedback(notificationResult);
        if (feedback) showToast(feedback);
      } else {
        showToast({
          tone: 'info',
          title: '일정이 더 이상 없어요',
          message: '다른 기기에서 변경되었을 수 있어요.',
        });
      }

      if (petId) {
        await refresh(petId);
        await queryClient.invalidateQueries({
          queryKey: ['health-report', 'month', petId],
        });
      }
      if (!lifecycleIsCurrent()) return;
      if (resolvedReturnTo.screen === 'HealthReport') {
        navigation.popTo('HealthReport', {
          petId: petId ?? undefined,
          initialTab: resolvedReturnTo.initialTab ?? 'records',
          focusYmd: normalizedDate,
          entrySource: resolvedReturnTo.entrySource,
        });
        return;
      }
      if (!currentSchedule) {
        navigation.replace('ScheduleList', {
          petId,
          entrySource: resolvedReturnTo.entrySource,
        });
        return;
      }
      navigation.replace('EditDone', {
        title: '일정 수정 완료!',
        bodyLines: [
          '방금 고친 일정이 차분하게 정리됐어요.',
          '이제 전체 일정에서 바로 확인할 수 있어요.',
        ],
        buttonLabel: '전체 일정 보기',
        navigateTo: {
          type: 'schedule-list',
          petId,
          entrySource: resolvedReturnTo.entrySource,
        },
      });
    } catch (error) {
      const { title: alertTitle, message } = getBrandedErrorMeta(
        error,
        'schedule-update',
      );
      Alert.alert(alertTitle, message);
    } finally {
      setSaving(false);
    }
  }, [
    allDay,
    category,
    colorKey,
    dateText,
    iconKey,
    navigation,
    note,
    otherUiSubCategoryKey,
    customReminderMinutesText,
    petId,
    queryClient,
    resolvedReturnTo,
    reminderKey,
    refresh,
    repeatRule,
    schedule,
    timeText,
    title,
  ]);

  const reminderMinutes = useMemo(() => {
    if (reminderKey === 'none') return [];
    try {
      const normalizedDate = normalizeScheduleDateInput(dateText);
      const startsAt = buildScheduleStartsAtIso(
        normalizedDate,
        timeText,
        allDay,
      );
      return buildReminderMinutesFromSelection({
        reminderKey,
        customReminderMinutesText,
        startsAt,
      });
    } catch {
      return [];
    }
  }, [allDay, customReminderMinutesText, dateText, reminderKey, timeText]);
  const reminderHelperText = useMemo(
    () =>
      getScheduleNotificationHelperText(
        reminderMinutes,
        notificationPermissionStatus,
        notificationSettings,
      ),
    [notificationPermissionStatus, notificationSettings, reminderMinutes],
  );
  const reminderSummaryText = useMemo(
    () => formatReminderMinutesSummary(reminderMinutes),
    [reminderMinutes],
  );
  const headerTopInset = Math.max(insets.top, 12);
  const scrollRef = useRef<KeyboardAwareScrollViewRef>(null);
  const noteFocused = useRef(false);
  const revealNote = useCallback(() => {
    requestAnimationFrame(() => {
      if (noteFocused.current) scrollRef.current?.scrollToEnd({ animated: false });
    });
  }, []);
  useEffect(() => {
    if (keyboardVisible) revealNote();
  }, [keyboardVisible, revealNote]);

  const saveButton = (
    <CtaButton
      role="primary" variant="seasonAccent"
      loading={saving}
      activeOpacity={0.9}
      accessibilityLabel={
        saving ? '일정 수정 중' : '일정 수정하기'
      }
      accessibilityHint={
        saving
          ? '일정 수정을 완료할 때까지 잠시 기다려 주세요.'
          : '두 번 탭하면 수정한 일정을 저장합니다.'
      }
      style={[styles.bottomSubmitBtn, styles.stickySaveButton]}
      onPress={onSubmit}
      disabled={saving || loading}
    >
      <CtaText preset="unifiedBody" styleOverridesPreset style={styles.primaryBtnText}>
        일정 수정하기
      </CtaText>
    </CtaButton>
  );

  return (
    <SafeAreaView
      style={styles.screen}
      edges={keyboardVisible ? ['left', 'right'] : ['left', 'right', 'bottom']}
    >
      <SeasonalFormBackground uniform />
      <AppHeaderLayout descriptionHelp="일정 수정 안내" balanceHelpTitle={{ start: styles.balancedHeaderSlot.width }} subtitle="바뀐 일정을 아이의 하루에 맞춰 정리해요" style={[styles.header, { paddingTop: headerTopInset + 4 }]}>
        <View style={[styles.headerSideSlot, styles.balancedHeaderSlot]}>
          <TouchableOpacity
            activeOpacity={0.88}
            style={styles.headerBackButton}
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
          일정 수정
        </AppText>
      </AppHeaderLayout>

      <KeyboardAvoidingView
        automaticOffset
        behavior="padding"
        style={styles.scroll}
      >
      <KeyboardAwareScrollView
        ref={scrollRef}
        enabled={false}
        mode="layout"
        // The keyboard resizes this viewport after focus, so re-anchor the last field.
        onLayout={revealNote}
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: 16 },
        ]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="none"
        showsVerticalScrollIndicator={false}
      >
        <SeasonalFormPanel style={styles.card}>
          {loading ? (
            <AppText preset="unifiedBody" style={styles.label}>
              일정을 불러오는 중이에요.
            </AppText>
          ) : (
            <>
              <AppText preset="unifiedMeta" style={styles.label}>
                일정 이름
              </AppText>
              <AppTextInput
                value={title}
                onChangeText={setTitle}
                placeholder="예: 병원 정기 검진"
                placeholderTextColor="#8A94A6"
                style={styles.input}
              />

              <View style={styles.timeRow}>
                <View style={styles.timeCol}>
                  <AppText preset="unifiedMeta" style={styles.label}>
                    일시
                  </AppText>
                  <TouchableOpacity
                    activeOpacity={0.9}
                    style={styles.pickerField}
                    onPress={() => {
                      setDateModalVisible(true);
                    }}
                  >
                    <View style={styles.pickerTextStack}>
                      <AppText
                        preset="unifiedBody"
                        style={styles.pickerFieldText}
                      >
                        {formatScheduleDateSummary(dateText)}
                      </AppText>
                      <AppText
                        preset="unifiedMeta"
                        style={[
                          styles.pickerFieldSubText,
                          allDay ? styles.pickerFieldTextDisabled : null,
                        ]}
                      >
                        {allDay ? '하루 종일' : timeText}
                      </AppText>
                    </View>
                    <Feather name="calendar" size={16} color="#8A94A6" />
                  </TouchableOpacity>
                </View>

                <TouchableOpacity
                  activeOpacity={0.9}
                  style={[
                    styles.allDayChip,
                    allDay ? styles.allDayChipActive : null,
                    allDay
                      ? {
                          backgroundColor: petTheme.tint,
                          borderColor: petTheme.border,
                        }
                      : null,
                  ]}
                  onPress={() => setAllDay(prev => !prev)}
                >
                  <AppText
                    preset="unifiedMeta"
                    style={[
                      styles.allDayChipText,
                      allDay ? styles.allDayChipTextActive : null,
                      allDay ? { color: petTheme.primary } : null,
                    ]}
                  >
                    하루 종일
                  </AppText>
                </TouchableOpacity>
              </View>

              <AppText preset="unifiedMeta" style={styles.label}>
                카테고리
              </AppText>
              <ScheduleEditOptionGrid testID="schedule-edit-category-grid">
                {categoryOptions.map(option => {
                  const active = category === option.key;
                  const label = option.key === 'other' ? '기타' : option.label;
                  return (
                    <TouchableOpacity
                      key={option.key}
                      activeOpacity={0.9}
                      accessibilityLabel={label}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      style={[
                        styles.optionChip,
                        styles.editOptionGridChip,
                        styles.editCategoryGridChip,
                        active ? styles.optionChipActive : null,
                        active
                          ? {
                              backgroundColor: petTheme.tint,
                              borderColor: petTheme.border,
                            }
                          : null,
                      ]}
                      onPress={() => onSelectCategory(option.key)}
                    >
                      <NuriSemanticIcon
                        family="material"
                        name={option.icon}
                        size={16}
                        color={active ? petTheme.primary : '#556070'}
                      />
                      <AppText
                        preset="unifiedMeta"
                        style={[
                          styles.optionChipText,
                          styles.editOptionGridLabel,
                          active ? styles.optionChipTextActive : null,
                          active ? { color: petTheme.primary } : null,
                        ]}
                      >
                        {label}
                      </AppText>
                    </TouchableOpacity>
                  );
                })}
              </ScheduleEditOptionGrid>

              {category === 'other' ? (
                <>
                  <AppText preset="unifiedMeta" style={styles.label}>
                    기타 분류
                  </AppText>
                  <ScheduleEditOptionGrid testID="schedule-edit-other-grid">
                    {otherSubCategoryOptions.map(option => {
                      const active = otherUiSubCategoryKey === option.key;
                      return (
                        <TouchableOpacity
                          key={option.key}
                          activeOpacity={0.9}
                          accessibilityRole="button"
                          accessibilityState={{ selected: active }}
                          style={[
                            styles.optionChip,
                            styles.editOptionGridChip,
                            active ? styles.optionChipActive : null,
                            active
                              ? {
                                  backgroundColor: petTheme.tint,
                                  borderColor: petTheme.border,
                                }
                              : null,
                          ]}
                          onPress={() => onSelectOtherSubCategory(option.key)}
                        >
                          <AppText
                            preset="unifiedMeta"
                            style={[
                              styles.optionChipText,
                              styles.editOptionGridLabel,
                              active ? styles.optionChipTextActive : null,
                              active ? { color: petTheme.primary } : null,
                            ]}
                          >
                            {option.label}
                          </AppText>
                        </TouchableOpacity>
                      );
                    })}
                  </ScheduleEditOptionGrid>
                </>
              ) : null}

              <AppText preset="unifiedMeta" style={styles.label}>
                아이콘
              </AppText>
              <View style={styles.iconGrid}>
                {SCHEDULE_ICON_OPTIONS.map(option => {
                  const active = iconKey === option.key;
                  return (
                    <TouchableOpacity
                      key={option.key}
                      activeOpacity={0.9}
                      style={[
                        styles.iconCard,
                        active ? styles.iconCardActive : null,
                        active
                          ? {
                              backgroundColor: petTheme.tint,
                              borderColor: petTheme.border,
                            }
                          : null,
                      ]}
                      onPress={() => setIconKey(option.key)}
                    >
                      <NuriSemanticIcon
                        family="material"
                        name={option.icon}
                        size={16}
                        color={active ? petTheme.primary : '#556070'}
                      />
                      <AppText
                        preset="unifiedMeta"
                        style={[
                          styles.iconLabel,
                          active ? styles.iconLabelActive : null,
                          active ? { color: petTheme.primary } : null,
                        ]}
                      >
                        {option.label}
                      </AppText>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <AppText preset="unifiedMeta" style={styles.label}>
                색상
              </AppText>
              <View style={styles.colorRow}>
                {SCHEDULE_COLOR_OPTIONS.map(option => {
                  const active = colorKey === option.key;
                  return (
                    <TouchableOpacity
                      key={option.key}
                      activeOpacity={0.9}
                      style={styles.colorItem}
                      onPress={() => setColorKey(option.key)}
                    >
                      <View
                        style={[
                          styles.colorDot,
                          { backgroundColor: option.color },
                          active ? styles.colorDotActive : null,
                          active ? { borderColor: petTheme.border } : null,
                        ]}
                      />
                      <AppText preset="unifiedMeta" style={styles.colorLabel}>
                        {option.label}
                      </AppText>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <AppText preset="unifiedMeta" style={styles.label}>
                반복
              </AppText>
              <View style={styles.optionRow}>
                {SCHEDULE_REPEAT_OPTIONS.map(option => {
                  const active = repeatRule === option.key;
                  return (
                    <TouchableOpacity
                      key={option.key}
                      activeOpacity={0.9}
                      style={[
                        styles.optionChip,
                        active ? styles.optionChipActive : null,
                        active
                          ? {
                              backgroundColor: petTheme.tint,
                              borderColor: petTheme.border,
                            }
                          : null,
                      ]}
                      onPress={() => setRepeatRule(option.key)}
                    >
                      <AppText
                        preset="unifiedMeta"
                        style={[
                          styles.optionChipText,
                          active ? styles.optionChipTextActive : null,
                          active ? { color: petTheme.primary } : null,
                        ]}
                      >
                        {option.label}
                      </AppText>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <AppText preset="unifiedMeta" style={styles.label}>
                알림
              </AppText>
              <ScheduleEditOptionGrid testID="schedule-edit-reminder-grid">
                {SCHEDULE_REMINDER_OPTIONS.map(option => {
                  const active = reminderKey === option.key;
                  return (
                    <TouchableOpacity
                      key={option.key}
                      activeOpacity={0.9}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      style={[
                        styles.optionChip,
                        styles.editOptionGridChip,
                        active ? styles.optionChipActive : null,
                        active
                          ? {
                              backgroundColor: petTheme.tint,
                              borderColor: petTheme.border,
                            }
                          : null,
                      ]}
                      onPress={() => {
                        onSelectReminder(option.key).catch(() => {
                          // permission alert is handled in the request flow
                        });
                      }}
                    >
                      <AppText
                        preset="unifiedMeta"
                        style={[
                          styles.optionChipText,
                          styles.editOptionGridLabel,
                          active ? styles.optionChipTextActive : null,
                          active ? { color: petTheme.primary } : null,
                        ]}
                      >
                        {option.label}
                      </AppText>
                    </TouchableOpacity>
                  );
                })}
              </ScheduleEditOptionGrid>
              {reminderKey !== 'none' ? (
                <AppText preset="unifiedMeta" style={styles.helperText}>
                  예약 예정: {reminderSummaryText}
                </AppText>
              ) : null}
              {reminderKey === 'custom' ? (
                <View style={styles.inlineFieldCard}>
                  <AppText preset="unifiedMeta" style={styles.inlineFieldLabel}>
                    직접 설정(분)
                  </AppText>
                  <AppTextInput
                    value={customReminderMinutesText}
                    onChangeText={setCustomReminderMinutesText}
                    keyboardType="number-pad"
                    placeholder="예: 1"
                    placeholderTextColor="#8A94A6"
                    style={styles.inlineInput}
                  />
                </View>
              ) : null}
              <AppText preset="unifiedMeta" style={styles.helperText}>
                {reminderHelperText}
              </AppText>

              <AppText preset="unifiedMeta" style={styles.label}>
                메모
              </AppText>
              <AppTextInput
                value={note}
                onChangeText={value => {
                  setNote(value);
                  if (keyboardVisible) revealNote();
                }}
                onFocus={() => {
                  noteFocused.current = true;
                  if (keyboardVisible) revealNote();
                }}
                onBlur={() => { noteFocused.current = false; }}
                placeholder="홈 일정 카드에 보일 짧은 메모를 남겨보세요"
                placeholderTextColor="#8A94A6"
                style={[styles.input, styles.textarea]}
                multiline
              />
            </>
          )}
        </SeasonalFormPanel>
      </KeyboardAwareScrollView>
      <View testID="schedule-edit-save-footer" style={styles.stickySaveFooter}>
          {saveButton}
        </View>
      </KeyboardAvoidingView>
      <ScheduleReminderNotice visible={reminderNoticeVisible} onClose={() => setReminderNoticeVisible(false)} />

      <DatePickerModal
        visible={dateModalVisible}
        title="일정 날짜와 시간"
        initialDate={dateText}
        includeTime={!allDay}
        timeValue={timeText}
        onCancel={() => setDateModalVisible(false)}
        onConfirm={onConfirmDate}
        onConfirmDateTime={onConfirmDateTime}
      />
      <ConfirmDialog
        confirmRole="destructiveConfirm"
        cancelRole="neutral"
        visible={exitConfirmVisible}
        typographyMode="unified"
        title="저장하지 않고 나갈까요?"
        message={
          '수정 중인 일정 내용은 아직 저장되지 않았으며\n지금 나가면 현재 화면에서 사라져요.'
        }
        cancelLabel="계속 수정하기"
        confirmLabel="나가기"
        tone="warning"
        onCancel={() => setExitConfirmVisible(false)}
        onConfirm={() => {
          setExitConfirmVisible(false);
          goBackByEntrySource();
        }}
      />
    </SafeAreaView>
  );
}
