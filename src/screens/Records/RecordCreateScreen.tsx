import { AppHeaderLayout } from '../../components/navigation/AppHeaderLayout';
import { useSeasonActionColors } from '../../app/theme/useSeasonActionColors';
import { APP_HEADER } from '../../components/navigation/headerAppearance';
import CtaButton, { CtaText } from '../../components/records/TimelineButton';
import { RecordFormActionViewport, recordFormFooterButton } from '../../components/records/RecordFormActionViewport';
import { RecordFieldGlass, SeasonalFormBackground, SeasonalFormPanel } from '../../components/records/TimelineFormSurface';
import MedicalRecordFields from '../../components/records/MedicalRecordFields';
// 파일: src/screens/Records/RecordCreateScreen.tsx
// 파일 목적:
// - 반려동물 기록을 작성하고, 저장 직후 홈/타임라인에 즉시 반영하는 작성 화면이다.
// 어디서 쓰이는지:
// - RootNavigator의 `RecordCreate`와 날씨 활동 기록/홈/타임라인 CTA에서 공통 작성 화면으로 사용된다.
// 핵심 역할:
// - 텍스트/감정/카테고리/가격/날짜/이미지 입력을 수집해 `createMemory`를 호출한다.
// - draft 복구, 낙관적 store 반영, 업로드 큐 등록, 작성 후 복귀 경로 처리까지 담당한다.
// 데이터·상태 흐름:
// - 메모리 본문은 Supabase에 먼저 저장하고, 이미지 업로드는 local upload queue가 이어받아 비동기 복구를 지원한다.
// - 저장 직후 recordStore를 먼저 갱신해 홈/타임라인이 즉시 같은 엔티티를 보도록 만든다.
// 수정 시 주의:
// - returnTo와 탭 복귀 규칙은 하단 탭/More 드로어 흐름과 연결돼 있으므로 독립적으로 바꾸면 안 된다.
// - 이미지 업로드는 저장과 분리돼 있어, 폼 성공과 업로드 완료를 같은 시점으로 가정하면 상태가 꼬일 수 있다.

import AppTextInput from '../../app/ui/AppTextInput';
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  BackHandler,
  TouchableOpacity,
  View,
} from 'react-native';
import { NuriAlert as Alert } from '../../app/ui/NuriAlert';
import type { RouteProp } from '@react-navigation/native';
import {
  useFocusEffect,
  useNavigation,
  useRoute,
} from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useQueryClient } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  KeyboardAwareScrollView,
  type KeyboardAwareScrollViewRef,
  useKeyboardState,
} from 'react-native-keyboard-controller';
import Feather from '../../components/icons/NuriFeatherIcon';
import NuriSemanticIcon from '../../components/icons/NuriSemanticIcon';

import AppText from '../../app/ui/AppText';
import { useOwnerOperation } from '../../hooks/useOwnerOperation';
import { createRequestId, isRequestId } from '../../utils/requestId';
import { spacing } from '../../app/theme/tokens/spacing';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import NoticeArtwork from '../../components/common/NoticeArtwork';
import PremiumRewardModal from '../../components/common/PremiumRewardModal';
import RecordPhotoStrip from '../../components/records/RecordPhotoStrip';
import TimelineArtwork from '../../components/records/TimelineArtwork';
import { TIMELINE_DESIGN as C } from '../../theme/timelineDesign';
import RecordChoiceGrid from '../../components/records/RecordChoiceGrid';
import { renderRecordCategoryIcon } from '../../components/records/RecordCategoryIcon';
import RecordCareFields from '../../components/records/RecordCareFields';
import DatePickerModal from '../../components/date-picker/DatePickerModal';
import type { RootStackParamList } from '../../navigation/RootNavigator';
import {
  buildPickedRecordImages,
  formatRecordKoreanDate,
  formatRecordPriceLabel,
  hasPositiveRecordNumber,
  isShoppingRecordCategory,
  isExpenseRecordCategory,
  mergeRecordTags,
  normalizePositiveDecimalInput,
  normalizePositiveIntegerInput,
  parsePositiveRecordNumber,
  parseRecordTags,
  parseRecordPrice,
  parseOptionalWonPrice,
  optionalWonPriceError,
  RECORD_EMOTION_OPTIONS,
  RECORD_MAIN_CATEGORIES,
  RECORD_WRITE_MAIN_CATEGORIES,
  RECORD_WRITE_OTHER_SUBCATEGORIES,
  normalizeRecordPriceInput,
  toRecordYmd,
  type PickedRecordImage,
  type RecordMainCategoryKey,
  type RecordOtherSubCategoryKey,
  validateRecordOccurredAt,
} from '../../services/records/form';
import {
  buildGroomingRecordMetadata,
  buildHealthRecordMetadata,
  emptyHealthCareDetails,
  normalizeHealthCareDetails,
  buildMealRecordMetadata,
  filterRecordCareTypes,
  isRecordCareCategory,
  HEALTH_CONDITION_OPTIONS,
  type GroomingCareType,
  type HealthCondition,
} from '../../services/records/metadata';
import { normalizeMemoryRecord } from '../../services/records/imageSources';
import {
  clearRecordCreateDraft,
  adoptLegacyRecordCreateDraft,
  loadRecordCreateDraft,
  saveRecordCreateDraft,
  type RecordCreateDraft,
  saveScheduleRecordRecovery,
  loadScheduleRecordRecovery,
  clearScheduleRecordRecovery,
} from '../../services/local/recordDraft';
import { fetchScheduleById } from '../../services/supabase/schedules';
import { linkScheduleRecord } from '../../services/schedules/recordLink';
import { mapScheduleToMemoryCategory } from '../../services/schedules/presentation';
import { getDateYmdInKst } from '../../utils/date';
import { useScheduleStore } from '../../store/scheduleStore';
import {
  dismissRewardNoticeForToday,
  isRewardNoticeDismissedToday,
} from '../../services/local/rewardNoticePreference';
import {
  enqueuePendingMemoryUpload,
  processPendingMemoryUploads,
  type PendingMemoryUploadEntry,
} from '../../services/local/uploadQueue';
import { getBrandedErrorMeta } from '../../services/app/errors';
import {
  resolveComposerFocusOffset,
  type ComposerFocusTarget,
} from '../../services/forms/composerFocus';
import { pickPhotoAssets } from '../../services/media/photoPicker';
import {
  createMemory,
  MemoryAlreadySavedError,
  type EmotionTag,
  fetchMemoryById,
  type MemoryRecord,
} from '../../services/supabase/memories';
import { fetchMyPets, updatePetDefaultMealAmount } from '../../services/supabase/pets';
import { resolveSelectedPetId, usePetStore } from '../../store/petStore';
import { useAuthStore } from '../../store/authStore';
import { useRecordStore } from '../../store/recordStore';
import { showToast } from '../../store/uiStore';
import { openMoreDrawer } from '../../store/uiStore';
import { NEUTRAL_UI_PALETTE } from '../../services/pets/themePalette';
import { recordTimelineCreateActivity } from '../../services/activity/timelineActivity';
import RecordTagModal from './components/RecordTagModal';
import { styles } from './RecordCreateScreen.styles';
import { useGpsWalkComposer } from '../../hooks/useGpsWalkComposer';
import type { WalkDraftFields } from '../../services/walk/product/drafts';
import { walkSummaryCopy, walkStartedAt } from '../../services/walk/product/presentation';

type RecordCreateRoute = RouteProp<RootStackParamList, 'RecordCreate'>;
type Nav = NativeStackNavigationProp<RootStackParamList, 'RecordCreate'>;
type RewardNoticeState = {
  xpAwarded: number;
  totalXp: number;
  level: number;
  leveledUp: boolean;
  streakDays: number | null;
  title: string;
  message: string;
};

function RecordCreateContent() {
  const navigation = useNavigation<Nav>();
  const route = useRoute<RecordCreateRoute>();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const keyboardVisible = useKeyboardState(state => state.isVisible);

  const userId = useAuthStore(s => s.session?.user?.id ?? null);
  const pets = usePetStore(s => s.pets);
  const selectedPetId = usePetStore(s => s.selectedPetId);
  const upsertPet = usePetStore(s => s.upsertPet);
  const refresh = useRecordStore(s => s.refresh);
  const setFocusedMemoryId = useRecordStore(s => s.setFocusedMemoryId);
  const upsertOneLocal = useRecordStore(s => s.upsertOneLocal);

  const petIdFromParams = route.params?.petId ?? null;
  const gpsSessionId = route.params?.gpsSession?.clientSessionId;
  const isGps = !!gpsSessionId;
  const returnTo = route.params?.returnTo;
  const scheduleContext =
    returnTo?.tab === 'ScheduleDetail' ? returnTo.params : null;
  const initialMainCategoryKey = gpsSessionId ? 'walk' : route.params?.initialMainCategory ?? 'walk';
  const initialOtherSubCategoryKey =
    gpsSessionId ? null : route.params?.initialOtherSubCategory ?? null;
  const allowsHealthWrite =
    returnTo?.tab === 'HealthReport' || initialMainCategoryKey === 'health';

  const petId = useMemo(() => {
    if (gpsSessionId) return petIdFromParams && pets.some(pet => pet.id === petIdFromParams) ? petIdFromParams : null;
    if (scheduleContext) {
      return pets.some(pet => pet.id === scheduleContext.petId)
        ? scheduleContext.petId
        : null;
    }
    return resolveSelectedPetId(pets, selectedPetId, petIdFromParams);
  }, [petIdFromParams, selectedPetId, pets, scheduleContext, gpsSessionId]);
  const draftScope = useMemo(
    () =>
      scheduleContext && userId && petId
        ? { userId, petId, scheduleId: scheduleContext.scheduleId }
        : undefined,
    [scheduleContext, userId, petId],
  );
  const recordDraftScope = useMemo(() => draftScope ?? (userId && petId ? { userId, petId } : undefined), [draftScope, userId, petId]);
  const captureCurrent = useOwnerOperation(`${userId ?? 'guest'}:${petId ?? 'none'}`);
  const submissionIdRef = useRef<string | null>(null);
  const selectedPet = useMemo(
    () => pets.find(item => item.id === petId) ?? null,
    [petId, pets],
  );
  const actionColors = useSeasonActionColors();
  const petTheme = { ...NEUTRAL_UI_PALETTE, primary: actionColors.main, deep: actionColors.main, soft: C.surface, tint: actionColors.sub, border: actionColors.main };

  const todayYmd = useMemo(() => toRecordYmd(new Date()), []);

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [occurredAt, setOccurredAt] = useState(todayYmd);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [tagDraft, setTagDraft] = useState('');
  const [tagModalVisible, setTagModalVisible] = useState(false);
  const [mainCategoryKey, setMainCategoryKey] = useState<RecordMainCategoryKey>(
    initialMainCategoryKey,
  );
  const [otherSubCategoryKey, setOtherSubCategoryKey] =
    useState<RecordOtherSubCategoryKey | null>(initialOtherSubCategoryKey);
  const [priceText, setPriceText] = useState('');
  const [mealAmountText, setMealAmountText] = useState('');
  const [useDefaultMealAmount, setUseDefaultMealAmount] = useState(false);
  const [saveMealAmountAsDefault, setSaveMealAmountAsDefault] = useState(false);
  const [healthCondition, setHealthCondition] =
    useState<HealthCondition | null>(null);
  const [healthWeightText, setHealthWeightText] = useState('');
  const [healthCare, setHealthCare] = useState(() => emptyHealthCareDetails(route.params?.initialHealthRecordKind));
  const [groomingCareTypes, setGroomingCareTypes] = useState<
    GroomingCareType[]
  >([]);
  const [dateModalVisible, setDateModalVisible] = useState(false);
  const [selectedEmotion, setSelectedEmotion] = useState<EmotionTag | null>(
    null,
  );
  const [selectedImages, setSelectedImages] = useState<PickedRecordImage[]>([]);
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [saving, setSaving] = useState(false);
  const [exitConfirmVisible, setExitConfirmVisible] = useState(false);
  const [rewardNotice, setRewardNotice] = useState<RewardNoticeState | null>(
    null,
  );
  const [draftHydrated, setDraftHydrated] = useState(false);
  const [draftLoadAttempt, setDraftLoadAttempt] = useState(0);
  const draftLoadedRef = useRef(false);
  const persistedScheduleMemoryRef = useRef<string | null>(null);
  const hydratedScheduleScopeRef = useRef<typeof draftScope>(undefined);
  const submitLockRef = useRef(false);
  const gpsFields = useMemo<WalkDraftFields>(() => ({ title, content, emotion: selectedEmotion, tags: selectedTags, photos: selectedImages }), [title, content, selectedEmotion, selectedTags, selectedImages]);
  const hydrateGps = useCallback((fields: WalkDraftFields, date: string) => {
    setTitle(fields.title); setContent(fields.content); setSelectedEmotion(fields.emotion);
    setSelectedTags([...fields.tags]); setSelectedImages([...fields.photos]);
    setOccurredAt(date); setMainCategoryKey('walk'); setOtherSubCategoryKey(null);
  }, []);
  const gps = useGpsWalkComposer(gpsSessionId, petId, gpsFields, hydrateGps);
  useEffect(() => {
    if (isGps) {
      submitLockRef.current = false;
      setSaving(false);
      setRewardNotice(null);
      pendingSuccessNavigationRef.current = null;
    }
  }, [gps.contextKey, isGps]);
  const [scheduleSourceReady, setScheduleSourceReady] = useState(
    !scheduleContext,
  );
  const scheduleScopeMatches =
    !scheduleContext ||
    (draftScope !== undefined &&
      hydratedScheduleScopeRef.current?.userId === draftScope.userId &&
      hydratedScheduleScopeRef.current?.petId === draftScope.petId &&
      hydratedScheduleScopeRef.current?.scheduleId === draftScope.scheduleId);
  const pendingSuccessNavigationRef = useRef<(() => Promise<void>) | null>(
    null,
  );
  useEffect(() => useAuthStore.subscribe((next, previous) => {
    if (next.session?.user.id === previous.session?.user.id) return;
    // Invalidate old UI callbacks even if React batches A -> B -> A.
    // Keep A's submission ID: an in-flight request may already be committed.
    submitLockRef.current = false;
    setSaving(false);
    setRewardNotice(null);
    pendingSuccessNavigationRef.current = null;
  }), []);
  const scrollRef = useRef<KeyboardAwareScrollViewRef | null>(null);
  const formPanelOffsetRef = useRef(0);
  const composerFieldOffsetsRef = useRef<
    Partial<Record<ComposerFocusTarget, number>>
  >({});

  const trimmedTitle = useMemo(() => title.trim(), [title]);
  const isMealCategory = mainCategoryKey === 'meal';
  const isHealthCategory = mainCategoryKey === 'health';
  const careCategory = isRecordCareCategory(mainCategoryKey, otherSubCategoryKey) ? otherSubCategoryKey : null;
  const careExpenseLabel = careCategory === 'bathing' ? '목욕·위생 비용 (원)' : '미용 비용 (원)';
  const careTypes = careCategory ? filterRecordCareTypes(careCategory, groomingCareTypes) : [];
  const priceError = careCategory ? optionalWonPriceError(priceText) : null;
  const hasValidCategoryFields =
    (!isMealCategory || hasPositiveRecordNumber(mealAmountText)) &&
    (!isHealthCategory || healthCare.kind !== 'condition' || healthCondition !== null) &&
    (!careCategory || careTypes.length > 0);
  const disabled =
    saving ||
    (!isGps && !draftHydrated) ||
    (isGps && !gps.ready) ||
    !scheduleSourceReady ||
    !scheduleScopeMatches ||
    trimmedTitle.length === 0 ||
    !petId ||
    Boolean(priceError) ||
    !hasValidCategoryFields;
  const isShoppingCategory = useMemo(
    () => isShoppingRecordCategory(mainCategoryKey, otherSubCategoryKey),
    [mainCategoryKey, otherSubCategoryKey],
  );
  const isExpenseCategory = isExpenseRecordCategory(mainCategoryKey, otherSubCategoryKey);
  const priceLabel = useMemo(
    () => priceError ? '' : formatRecordPriceLabel(careCategory ? parseOptionalWonPrice(priceText) : parseRecordPrice(priceText)),
    [priceText, priceError, careCategory],
  );
  const formattedDate = useMemo(
    () => formatRecordKoreanDate(occurredAt || todayYmd),
    [occurredAt, todayYmd],
  );
  const mergedPreviewTags = useMemo(
    () => mergeRecordTags(selectedTags, mainCategoryKey, otherSubCategoryKey),
    [selectedTags, mainCategoryKey, otherSubCategoryKey],
  );

  const hasDraftContent = useMemo(() => {
    return (
      title.trim().length > 0 ||
      content.trim().length > 0 ||
      selectedTags.length > 0 ||
      priceText.trim().length > 0 ||
      selectedImages.length > 0 ||
      occurredAt !== todayYmd ||
      mainCategoryKey !== initialMainCategoryKey ||
      otherSubCategoryKey !== initialOtherSubCategoryKey ||
      selectedEmotion !== null ||
      mealAmountText.trim().length > 0 ||
      healthCondition !== null ||
      healthWeightText.trim().length > 0 ||
      healthCare.kind !== (route.params?.initialHealthRecordKind ?? 'condition') ||
      Boolean(healthCare.hospitalName || healthCare.diagnosis || healthCare.medication) ||
      groomingCareTypes.length > 0
    );
  }, [
    content,
    initialMainCategoryKey,
    initialOtherSubCategoryKey,
    mainCategoryKey,
    occurredAt,
    otherSubCategoryKey,
    priceText,
    selectedEmotion,
    selectedImages.length,
    selectedTags.length,
    mealAmountText,
    healthCondition,
    healthWeightText,
    healthCare,
    route.params?.initialHealthRecordKind,
    groomingCareTypes.length,
    title,
    todayYmd,
  ]);
  const draftSnapshot = useMemo<RecordCreateDraft>(() => ({
    petId, title, content, occurredAt, selectedTags, mainCategoryKey,
    otherSubCategoryKey, priceText, mealAmountText, useDefaultMealAmount,
    saveMealAmountAsDefault, healthCondition, healthWeightText, healthCare,
    groomingCareTypes, selectedEmotion, selectedImages, updatedAt: new Date().toISOString(),
  }), [petId, title, content, occurredAt, selectedTags, mainCategoryKey,
    otherSubCategoryKey, priceText, mealAmountText, useDefaultMealAmount,
    saveMealAmountAsDefault, healthCondition, healthWeightText, healthCare,
    groomingCareTypes, selectedEmotion, selectedImages]);
  const headerTopInset = useMemo(() => Math.max(insets.top, 12), [insets.top]);
  const handleFocusField = useCallback(() => {
    requestAnimationFrame(() => {
      scrollRef.current?.assureFocusedInputVisible();
    });
  }, []);
  const handleComposerFieldLayout = useCallback(
    (field: ComposerFocusTarget, offsetY: number) => {
      composerFieldOffsetsRef.current[field] = offsetY;
    },
    [],
  );
  const handleComposerFocus = useCallback((field: ComposerFocusTarget) => {
    requestAnimationFrame(() => {
      const offsetY = composerFieldOffsetsRef.current[field];
      if (offsetY === undefined) {
        scrollRef.current?.assureFocusedInputVisible();
        return;
      }
      scrollRef.current?.scrollTo({
        x: 0,
        y: resolveComposerFocusOffset(formPanelOffsetRef.current + offsetY),
        animated: true,
      });
    });
  }, []);
  const resetForm = useCallback(() => {
    submissionIdRef.current = null;
    setTitle('');
    setContent('');
    setOccurredAt(todayYmd);
    setSelectedTags([]);
    setTagDraft('');
    setTagModalVisible(false);
    setMainCategoryKey(initialMainCategoryKey);
    setOtherSubCategoryKey(initialOtherSubCategoryKey);
    setPriceText('');
    setMealAmountText('');
    setUseDefaultMealAmount(false);
    setSaveMealAmountAsDefault(false);
    setHealthCondition(null);
    setHealthWeightText('');
    setHealthCare(emptyHealthCareDetails(route.params?.initialHealthRecordKind));
    setGroomingCareTypes([]);
    setDateModalVisible(false);
    setSelectedEmotion(null);
    setSelectedImages([]);
    setActiveImageIndex(0);
    setSaving(false);
    setDraftHydrated(true);
  }, [initialMainCategoryKey, initialOtherSubCategoryKey, todayYmd, route.params?.initialHealthRecordKind]);

  useEffect(() => {
    if (selectedImages.length === 0 && activeImageIndex !== 0) {
      setActiveImageIndex(0);
      return;
    }
    if (
      activeImageIndex >= selectedImages.length &&
      selectedImages.length > 0
    ) {
      setActiveImageIndex(selectedImages.length - 1);
    }
  }, [activeImageIndex, selectedImages.length]);

  useEffect(() => {
    if (!isMealCategory || draftHydrated === false) return;
    const defaultAmount = selectedPet?.defaultMealAmountGrams;
    if (typeof defaultAmount === 'number' && defaultAmount > 0) {
      setMealAmountText(`${defaultAmount}`);
      setUseDefaultMealAmount(true);
      return;
    }
    setUseDefaultMealAmount(false);
  }, [draftHydrated, isMealCategory, selectedPet?.defaultMealAmountGrams]);

  useEffect(() => {
    if (isGps) return;
    let mounted = true;
    const current = captureCurrent();

    async function hydrateDraft() {
      if (draftLoadedRef.current) return;
      draftLoadedRef.current = true;
      let hydrated = false;

      try {
        if (!recordDraftScope) throw new Error('로그인과 아이 정보를 확인해 주세요.');
        if (scheduleContext) {
          if (!draftScope)
            throw new Error('일정의 아이와 로그인 상태를 확인해 주세요.');
          const source = await fetchScheduleById(scheduleContext.scheduleId);
          if (!mounted || !current()) return;
          if (
            source.petId !== draftScope.petId ||
            source.userId !== draftScope.userId ||
            !source.completedAt
          ) {
            throw new Error('완료한 이 아이의 일정에서 기록을 남겨 주세요.');
          }
          const pending = await loadScheduleRecordRecovery(draftScope);
          if (!mounted || !current()) return;
          if (source.linkedMemoryId || pending) {
            navigation.popTo('ScheduleDetail', scheduleContext);
            return;
          }
          const mapped = mapScheduleToMemoryCategory(source);
          setTitle(source.title);
          setContent(source.note ?? '');
          const sourceDay = getDateYmdInKst(source.startsAt);
          setOccurredAt(
            sourceDay && sourceDay <= todayYmd ? sourceDay : todayYmd,
          );
          setMainCategoryKey(mapped.mainCategory);
          setOtherSubCategoryKey(mapped.otherSubCategory ?? null);
          hydratedScheduleScopeRef.current = draftScope;
          setScheduleSourceReady(true);
        }
        let draft = await loadRecordCreateDraft(recordDraftScope);
        if (!mounted || !current()) return;
        if (!draft && !scheduleContext) {
          const legacy = await loadRecordCreateDraft();
          if (!mounted || !current()) return;
          if (legacy?.petId === petId) {
            const owned = await fetchMyPets(recordDraftScope.userId);
            if (!mounted || !current()) return;
            if (!owned.some(pet => pet.id === recordDraftScope.petId)) throw new Error('RECORD_DRAFT_SCOPE_MISMATCH');
            draft = await adoptLegacyRecordCreateDraft(recordDraftScope);
            if (!mounted || !current()) return;
          }
        }
        submissionIdRef.current = draft?.submissionId ?? null;

        if (draft) {
          if (scheduleContext && draft.petId !== draftScope?.petId) {
            throw new Error('이 아이의 작성 중인 기록을 확인하지 못했어요.');
          }
          const draftMainCategoryKey =
            draft.mainCategoryKey === 'health' && !allowsHealthWrite
              ? initialMainCategoryKey
              : draft.mainCategoryKey ?? initialMainCategoryKey;
          setTitle(draft.title ?? '');
          setContent(draft.content ?? '');
          setOccurredAt(draft.occurredAt || todayYmd);
          setSelectedTags(
            Array.isArray(draft.selectedTags) ? draft.selectedTags : [],
          );
          setMainCategoryKey(draftMainCategoryKey);
          setOtherSubCategoryKey(
            draftMainCategoryKey === 'other'
              ? draft.otherSubCategoryKey ?? initialOtherSubCategoryKey
              : null,
          );
          // A restored invalid care-cost draft must stay invalid, never become a different amount.
          const draftSubCategoryKey = draftMainCategoryKey === 'other'
            ? draft.otherSubCategoryKey ?? initialOtherSubCategoryKey : null;
          setPriceText(isRecordCareCategory(draftMainCategoryKey, draftSubCategoryKey)
            ? draft.priceText ?? '' : normalizeRecordPriceInput(draft.priceText ?? ''));
          setMealAmountText(draft.mealAmountText ?? '');
          setUseDefaultMealAmount(draft.useDefaultMealAmount ?? false);
          setSaveMealAmountAsDefault(draft.saveMealAmountAsDefault ?? false);
          setHealthCondition(draft.healthCondition ?? null);
          setHealthWeightText(draft.healthWeightText ?? '');
          setHealthCare(normalizeHealthCareDetails(draft.healthCare) ?? emptyHealthCareDetails(route.params?.initialHealthRecordKind));
          setGroomingCareTypes(
            Array.isArray(draft.groomingCareTypes)
              ? draft.groomingCareTypes
              : [],
          );
          setSelectedEmotion(draft.selectedEmotion ?? null);
          setSelectedImages(
            Array.isArray(draft.selectedImages) ? draft.selectedImages : [],
          );
          setActiveImageIndex(0);
        }
        hydrated = true;
      } catch (error: unknown) {
        if (mounted && current()) {
          if (scheduleContext) setScheduleSourceReady(false);
          draftLoadedRef.current = false;
          const feedback = getBrandedErrorMeta(error, 'record-create');
          Alert.alert(feedback.title, feedback.message, [
            { text: '닫기', style: 'cancel' },
            { text: '다시 시도', onPress: () => { if (current()) setDraftLoadAttempt(value => value + 1); } },
          ]);
        }
      } finally {
        if (mounted && current()) setDraftHydrated(hydrated);
      }
    }

    hydrateDraft().catch(() => {
      if (mounted && current()) setDraftHydrated(false);
    });

    return () => {
      mounted = false;
    };
  }, [
    allowsHealthWrite,
    initialMainCategoryKey,
    initialOtherSubCategoryKey,
    todayYmd,
    draftScope,
    scheduleContext,
    navigation,
    route.params?.initialHealthRecordKind,
    isGps,
    recordDraftScope,
    captureCurrent,
    petId,
    draftLoadAttempt,
  ]);

  useEffect(() => {
    if (
      isGps ||
      !draftHydrated ||
      !recordDraftScope ||
      saving ||
      !scheduleSourceReady ||
      !scheduleScopeMatches
    )
      return;

    const hasContent =
      title.trim().length > 0 ||
      content.trim().length > 0 ||
      selectedTags.length > 0 ||
      priceText.trim().length > 0 ||
      mealAmountText.trim().length > 0 ||
      healthCondition !== null ||
      healthWeightText.trim().length > 0 ||
      healthCare.kind !== (route.params?.initialHealthRecordKind ?? 'condition') ||
      Boolean(healthCare.hospitalName || healthCare.diagnosis || healthCare.medication) ||
      groomingCareTypes.length > 0 ||
      selectedImages.length > 0;

    if (!hasContent) {
      clearRecordCreateDraft(recordDraftScope).catch(() => {});
      return;
    }

    saveRecordCreateDraft(
      { ...draftSnapshot, submissionId: submissionIdRef.current ?? undefined },
      recordDraftScope,
    ).catch(() => {});
  }, [
    content,
    draftHydrated,
    isGps,
    mainCategoryKey,
    occurredAt,
    otherSubCategoryKey,
    mealAmountText,
    useDefaultMealAmount,
    saveMealAmountAsDefault,
    petId,
    priceText,
    saving,
    selectedEmotion,
    selectedImages,
    selectedTags,
    title,
    healthCondition,
    healthWeightText,
    healthCare,
    route.params?.initialHealthRecordKind,
    groomingCareTypes,
    draftScope,
    scheduleSourceReady,
    scheduleScopeMatches,
    recordDraftScope,
    draftSnapshot,
  ]);

  const pickImage = useCallback(async () => {
    if (saving) return;
    const current = captureCurrent();

    try {
      const result = await pickPhotoAssets({
        selectionLimit: 10,
        quality: 0.9,
      });
      if (!current()) return;
      if (result.status === 'cancelled') return;

      const assets = result.assets.map(asset => ({
        uri: asset.uri,
        type: asset.mimeType ?? undefined,
        fileName: asset.fileName ?? undefined,
      }));

      setSelectedImages(prev => {
        return [
          ...prev,
          ...buildPickedRecordImages(assets, {
            existingUris: prev.map(image => image.uri),
            keyPrefix: `${Date.now()}`,
            limit: 10 - prev.length,
          }),
        ].slice(0, 10);
      });
    } catch (error) {
      if (!current()) return;
      const { title: alertTitle, message } = getBrandedErrorMeta(
        error,
        'image-pick',
      );
      showToast({ tone: 'error', title: alertTitle, message });
    }
  }, [saving, captureCurrent]);

  const removeActiveImage = useCallback((targetIndex = activeImageIndex) => {
    setSelectedImages(prev => {
      if (prev.length === 0) return prev;
      return prev.filter((_, index) => index !== targetIndex);
    });
  }, [activeImageIndex]);

  const navigateBackToOrigin = useCallback(() => {
    if (returnTo?.tab === 'WalkHistory') {
      navigation.popTo('WalkHistory', { petId: returnTo.petId });
      return;
    }
    if (scheduleContext) {
      navigation.popTo('ScheduleDetail', scheduleContext);
      return;
    }
    if (returnTo?.tab === 'TimelineTab') {
      navigation.popTo('AppTabs', {
        screen: 'TimelineTab',
        params: returnTo.params,
      });
      return;
    }

    if (returnTo?.tab === 'MoreTab') {
      navigation.navigate('AppTabs', { screen: 'HomeTab' });
      openMoreDrawer();
      return;
    }

    if (returnTo?.tab === 'HealthReport') {
      if (navigation.canGoBack()) {
        navigation.goBack();
        return;
      }

      navigation.navigate('HealthReport', {
        petId: returnTo.petId ?? petId ?? undefined,
        initialTab: returnTo.initialTab ?? 'records',
        focusYmd: returnTo.focusYmd ?? undefined,
        entrySource: 'more',
      });
      return;
    }

    if (returnTo?.tab === 'GuestbookTab') {
      navigation.navigate('AppTabs', { screen: 'GuestbookTab' });
      return;
    }

    if (returnTo?.tab === 'HomeTab') {
      navigation.navigate('AppTabs', { screen: 'HomeTab' });
      return;
    }

    if (navigation.canGoBack()) {
      navigation.goBack();
      return;
    }

    navigation.navigate('AppTabs', { screen: 'HomeTab' });
  }, [navigation, petId, returnTo, scheduleContext]);

  const navigateAfterCreateSuccess = useCallback(
    async (input: {
      petId: string;
      memoryId: string;
      occurred: string | null;
    }) => {
      if (scheduleContext) {
        await queryClient.invalidateQueries({
          queryKey: ['health-report', 'month', input.petId],
        });
        useScheduleStore
          .getState()
          .refresh(input.petId)
          .catch(() => {});
        navigation.popTo('ScheduleDetail', scheduleContext);
        return;
      }
      if (returnTo?.tab === 'HealthReport') {
        await queryClient.invalidateQueries({
          queryKey: ['health-report', 'month', input.petId],
        });
        navigation.navigate('HealthReport', {
          petId: returnTo.petId ?? input.petId,
          initialTab: returnTo.initialTab ?? 'records',
          focusYmd: input.occurred ?? undefined,
          entrySource: 'more',
        });
        return;
      }

      if (returnTo?.tab === 'HomeTab' && returnTo.afterCreate === 'home') {
        await refresh(input.petId);
        navigation.navigate('AppTabs', { screen: 'HomeTab' });
        return;
      }

      const detailEntrySource =
        returnTo?.tab === 'TimelineTab'
          ? 'timeline'
          : returnTo?.tab === 'HomeTab'
          ? 'home'
          : returnTo?.tab === 'MoreTab'
          ? 'more'
          : undefined;
      // Return to the existing tabs; a new tab tree can lose the immediate list.
      navigation.popTo('AppTabs', {
        screen: 'TimelineTab',
        params: {
          screen: 'RecordDetail',
          initial: false,
          params: {
            petId: input.petId,
            memoryId: input.memoryId,
            entrySource: detailEntrySource,
          },
        },
      });
    },
    [navigation, queryClient, refresh, returnTo, scheduleContext],
  );

  const closeRewardNotice = useCallback(() => {
    setRewardNotice(null);
    const pendingNavigation = pendingSuccessNavigationRef.current;
    pendingSuccessNavigationRef.current = null;
    if (pendingNavigation) {
      pendingNavigation().catch(() => {});
    }
  }, []);

  const dismissRewardNoticeToday = useCallback(() => {
    dismissRewardNoticeForToday(userId)
      .catch(() => {})
      .finally(closeRewardNotice);
  }, [closeRewardNotice, userId]);

  const onPressCancel = useCallback(() => {
    if (saving) return;
    if (isGps) { navigateBackToOrigin(); return; }
    if (hasDraftContent) {
      setExitConfirmVisible(true);
      return;
    }
    if (recordDraftScope) clearRecordCreateDraft(recordDraftScope).catch(() => {});
    resetForm();
    navigateBackToOrigin();
  }, [hasDraftContent, navigateBackToOrigin, resetForm, saving, recordDraftScope, isGps]);

  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener(
        'hardwareBackPress',
        () => {
          onPressCancel();
          return true;
        },
      );

      return () => {
        subscription.remove();
      };
    }, [onPressCancel]),
  );

  const onSelectMainCategory = useCallback((nextKey: RecordMainCategoryKey) => {
    if (nextKey !== mainCategoryKey) setPriceText('');
    setMainCategoryKey(nextKey);
    if (nextKey !== 'other') {
      setOtherSubCategoryKey(null);
      if (nextKey !== 'health') setPriceText('');
    }
    if (nextKey !== 'meal') {
      setMealAmountText('');
      setUseDefaultMealAmount(false);
      setSaveMealAmountAsDefault(false);
    }
    if (nextKey !== 'health') {
      setHealthCondition(null);
      setHealthWeightText('');
    }
    if (nextKey !== 'other') setGroomingCareTypes([]);
  }, [mainCategoryKey]);

  const onSelectOtherSubCategory = useCallback(
    (nextKey: RecordOtherSubCategoryKey) => {
      if (nextKey !== otherSubCategoryKey) {
        setPriceText('');
        setGroomingCareTypes([]);
      }
      setMainCategoryKey('other');
      setOtherSubCategoryKey(nextKey);
      if (!isExpenseRecordCategory('other', nextKey)) {
        setPriceText('');
      }
    },
    [otherSubCategoryKey],
  );

  const clearOtherSubCategory = useCallback(() => {
    setOtherSubCategoryKey(null);
    setPriceText('');
    setGroomingCareTypes([]);
  }, []);

  const onChangePriceText = useCallback((value: string) => {
    setPriceText(careCategory ? value : normalizeRecordPriceInput(value));
  }, [careCategory]);

  const onChangeMealAmountText = useCallback((value: string) => {
    setMealAmountText(normalizePositiveIntegerInput(value));
  }, []);

  const onChangeHealthWeightText = useCallback((value: string) => {
    setHealthWeightText(normalizePositiveDecimalInput(value));
  }, []);

  const onOpenDateModal = useCallback(() => {
    setDateModalVisible(true);
  }, []);

  const onCloseDateModal = useCallback(() => {
    setDateModalVisible(false);
  }, []);

  const onConfirmDate = useCallback((nextDate: Date) => {
    setOccurredAt(toRecordYmd(nextDate));
    setDateModalVisible(false);
  }, []);

  const onOpenTagModal = useCallback(() => {
    setTagModalVisible(true);
  }, []);

  const onCloseTagModal = useCallback(() => {
    setTagModalVisible(false);
    setTagDraft('');
  }, []);

  const appendTag = useCallback((raw: string) => {
    const parsed = parseRecordTags(raw);
    if (!parsed.length) return;

    setSelectedTags(prev => {
      const next = [...prev];
      for (const tag of parsed) {
        if (!next.includes(tag)) next.push(tag);
      }
      return next.slice(0, isGps ? 20 : 10);
    });
  }, [isGps]);

  const onSubmitDraftTag = useCallback(() => {
    appendTag(tagDraft);
    setTagDraft('');
  }, [appendTag, tagDraft]);

  const onRemoveTag = useCallback((target: string) => {
    setSelectedTags(prev => prev.filter(tag => tag !== target));
  }, []);

  const onSubmit = useCallback(async () => {
    if (disabled || !petId || submitLockRef.current) return;
    const current = captureCurrent();
    if (!current()) return;
    submitLockRef.current = true;
    let completed = false;

    try {
      setSaving(true);

      if (isGps) {
        const result = await gps.submit();
        if (!current()) return;
        if (!result || !gps.draftScope) return;
        const canonical = result.commit.record.memory!;
        const openDetail = () => navigation.navigate('AppTabs', { screen: 'TimelineTab', params: { screen: 'RecordDetail', params: { petId: canonical.petId, memoryId: canonical.id } } });
        if (result.retained) {
          Alert.alert('저장된 기록을 확인했어요', '기존 기록을 표시하고 이 기기의 내용과 사진은 초안으로 보관했어요. 적용하려면 기존 기록 수정에서 직접 확인해 주세요.', [
            { text: '계속 작성', style: 'cancel' },
            { text: '기존 기록 수정', onPress: () => navigation.navigate('AppTabs', { screen: 'TimelineTab', params: { screen: 'RecordEdit', params: { petId: canonical.petId, memoryId: canonical.id, walkDraftSessionId: gpsSessionId } } }) },
            { text: '기록 보기', onPress: openDetail },
          ]);
          return;
        }
        completed = true;
        const reward = result.commit.reward;
        if (reward?.awarded) {
          pendingSuccessNavigationRef.current = async () => openDetail();
          setRewardNotice({ ...reward, streakDays: result.commit.activity?.showCelebration ? result.commit.activity.currentStreak : null, title: '산책 기록을 남겼어요', message: '기록과 활동을 함께 반영했어요.' });
        } else openDetail();
        return;
      }

      if (scheduleContext) {
        if (!draftScope) throw new Error('로그인 상태를 확인해 주세요.');
        const savedId =
          persistedScheduleMemoryRef.current ??
          (await loadScheduleRecordRecovery(draftScope));
        if (!current()) return;
        if (savedId) {
          await linkScheduleRecord({
            petId,
            scheduleId: scheduleContext.scheduleId,
            memoryId: savedId,
          });
          if (!current()) return;
          await clearScheduleRecordRecovery(draftScope);
          if (!current()) return;
          await clearRecordCreateDraft(recordDraftScope);
          if (!current()) return;
          completed = true;
          await navigateAfterCreateSuccess({
            petId,
            memoryId: savedId,
            occurred: null,
          });
          return;
        }
        const source = await fetchScheduleById(scheduleContext.scheduleId);
        if (!current()) return;
        if (
          source.petId !== petId ||
          source.userId !== draftScope.userId ||
          !source.completedAt ||
          source.linkedMemoryId
        ) {
          throw new Error(
            '일정 상태가 바뀌었어요. 상세 화면에서 다시 확인해 주세요.',
          );
        }
      }

      const occurred = validateRecordOccurredAt(occurredAt);
      const createdAt = new Date().toISOString();
      const mergedTags = mergeRecordTags(
        selectedTags,
        mainCategoryKey,
        otherSubCategoryKey,
      );
      const price = isExpenseCategory ? (careCategory ? parseOptionalWonPrice(priceText) : parseRecordPrice(priceText)) : null;
      const mealAmount = isMealCategory
        ? parsePositiveRecordNumber(mealAmountText, '급여량')
        : null;
      const healthWeight = isHealthCategory
        ? parsePositiveRecordNumber(healthWeightText, '체중', 999.99)
        : null;
      const metadata =
        isMealCategory && mealAmount
          ? buildMealRecordMetadata({ amountGrams: mealAmount })
          : isHealthCategory
          ? buildHealthRecordMetadata({
              condition: healthCondition,
              weightKg: healthWeight,
              care: healthCare,
            })
          : careCategory
          ? buildGroomingRecordMetadata(filterRecordCareTypes(careCategory, groomingCareTypes))
          : null;

      if (!recordDraftScope || !userId) throw new Error('로그인 상태를 확인해 주세요.');
      const submissionId = submissionIdRef.current ?? createRequestId();
      if (!isRequestId(submissionId)) throw new Error('MEMORY_SUBMISSION_INVALID');
      submissionIdRef.current = submissionId;
      // A failed disk write must not send a request with an unretained ID.
      await saveRecordCreateDraft({ ...draftSnapshot, submissionId }, recordDraftScope);
      if (!current()) return;
      const memoryId = await createMemory({
        submission: { id: submissionId, ownerId: userId },
        petId,
        title: trimmedTitle,
        content: content.trim() || null,
        emotion: selectedEmotion,
        tags: mergedTags,
        category: mainCategoryKey,
        subCategory: otherSubCategoryKey,
        price,
        occurredAt: occurred,
        imagePath: null,
        metadata,
      });
      if (!current()) return;

      let queuedPhotoTaskId: string | null = null;
      if (selectedImages.length > 0 && userId) {
        const finalEntries: PendingMemoryUploadEntry[] = selectedImages.map(image => ({
          kind: 'pending', key: image.key, uri: image.uri, mimeType: image.mimeType,
        }));
        const queued = await enqueuePendingMemoryUpload({ userId, petId, memoryId, mode: 'create', finalEntries });
        if (!current()) return;
        queuedPhotoTaskId = queued.taskId;
      }

      if (draftScope) {
        persistedScheduleMemoryRef.current = memoryId;
        try {
          await saveScheduleRecordRecovery(draftScope, memoryId);
        } catch {
          if (!current()) return;
          showToast({
            tone: 'warning',
            title: '기록은 저장됐어요',
            message:
              '이 기기에 연결 복구 정보를 남기지 못했어요. 기록은 타임라인에서 확인할 수 있어요.',
            durationMs: 4000,
          });
        }
      }
      if (!current()) return;

      if (
        isMealCategory &&
        mealAmount !== null &&
        saveMealAmountAsDefault &&
        selectedPet
      ) {
        try {
          await updatePetDefaultMealAmount({
            petId,
            amountGrams: mealAmount,
          });
          if (!current()) return;
          upsertPet(
            {
              ...selectedPet,
              defaultMealAmountGrams: mealAmount,
            },
            { persist: true },
          );
        } catch {
          if (!current()) return;
          showToast({
            tone: 'warning',
            title: '기록은 저장됐어요',
            message:
              '기본 급여량 저장에 실패해 다음 기록에는 다시 입력해 주세요.',
            durationMs: 3600,
          });
        }
      }
      const activityResult = await recordTimelineCreateActivity({
        petId,
        memoryId,
        category: mainCategoryKey,
      });
      if (!current()) return;

      const optimisticRecord: MemoryRecord = normalizeMemoryRecord({
        id: memoryId,
        petId,
        title: trimmedTitle,
        content: content.trim() || null,
        emotion: selectedEmotion,
        tags: mergedTags,
        category: mainCategoryKey,
        subCategory: otherSubCategoryKey,
        price,
        occurredAt: occurred,
        createdAt,
        metadata,
        imagePath: null,
        imagePaths: [],
        imageUrl: selectedImages[0]?.uri ?? null,
      });

      upsertOneLocal(petId, optimisticRecord);
      setFocusedMemoryId(petId, memoryId);

      (async () => {
        let latestLocal: MemoryRecord = optimisticRecord;
        let shouldHydrateFromServer = true;

        try {
          if (queuedPhotoTaskId && userId) {
            const queueResult = await processPendingMemoryUploads({
              userId,
            });
            if (!current()) return;

            if (!queueResult.succeededTaskIds.includes(queuedPhotoTaskId)) {
              shouldHydrateFromServer = false;
              showToast({
                tone: 'warning',
                title: '이미지 업로드 복구 대기',
                message:
                  '기록은 저장됐고 사진 업로드는 큐에서 이어서 처리합니다. 앱 복귀 시 자동 재시도됩니다.',
                durationMs: 3600,
              });
            }
          }

          if (shouldHydrateFromServer) {
            const created = await fetchMemoryById(memoryId);
            if (!current()) return;
            upsertOneLocal(petId, created);
            refresh(petId).catch(() => {});
          } else {
            if (current()) upsertOneLocal(petId, latestLocal);
          }
        } catch {
          if (current()) upsertOneLocal(petId, latestLocal);
        }
      })().catch(() => {});

      if (scheduleContext && draftScope) {
        try {
          await linkScheduleRecord({
            petId,
            scheduleId: scheduleContext.scheduleId,
            memoryId,
          });
          if (!current()) return;
          await clearScheduleRecordRecovery(draftScope);
        } catch {
          if (!current()) return;
          showToast({
            tone: 'warning',
            title: '기록은 저장됐어요',
            message: '일정 연결은 상세 화면에서 다시 시도해 주세요.',
            durationMs: 4000,
          });
        }
      }
      if (!current()) return;
      await clearRecordCreateDraft(recordDraftScope);
      if (!current()) return;
      completed = true;
      showToast({
        tone: 'success',
        title:
          activityResult.xp?.awarded && activityResult.xp.xpAwarded > 0
            ? `기록 저장 완료 · ${activityResult.xp.xpAwarded} XP`
            : '기록 저장 완료',
        message: '방금 기록을 먼저 반영했고, 상세에서 바로 확인할 수 있어요.',
      });
      const xpReward = activityResult.xp;
      const streakDays = activityResult.streak?.showCelebration
        ? activityResult.streak.currentStreak
        : null;
      const hasRewardNotice =
        Boolean(xpReward?.awarded && xpReward.xpAwarded > 0) ||
        Boolean(streakDays && streakDays > 0);
      const dismissedToday = await isRewardNoticeDismissedToday(userId).catch(
        () => false,
      );
      if (!current()) return;

      if (hasRewardNotice && !dismissedToday) {
        pendingSuccessNavigationRef.current = () =>
          navigateAfterCreateSuccess({ petId, memoryId, occurred });
        setRewardNotice({
          xpAwarded: xpReward?.xpAwarded ?? 0,
          totalXp: xpReward?.totalXp ?? 0,
          level: xpReward?.level ?? 1,
          leveledUp: xpReward?.leveledUp ?? false,
          streakDays,
          title: xpReward?.leveledUp
            ? '레벨이 한 단계 올랐어요'
            : '경험치가 예쁘게 쌓였어요',
          message: streakDays
            ? '산책 루틴과 성장 기록을 함께 반영했어요.'
            : '방금 남긴 기록이 활동·칭호에 반영됐어요.',
        });
        return;
      }

      await navigateAfterCreateSuccess({ petId, memoryId, occurred });
    } catch (error) {
      completed = false;
      if (!current()) return;
      if (error instanceof MemoryAlreadySavedError) {
        const savedId = error.memoryId;
        const savedCategory = RECORD_MAIN_CATEGORIES.find(option => option.key === error.category)?.key;
        if (savedCategory) await recordTimelineCreateActivity({ petId, memoryId: savedId, category: savedCategory });
        if (!current()) return;
        Alert.alert('저장된 기록을 확인했어요', '현재 내용과 사진은 초안으로 보관했어요. 변경할 내용은 저장된 기록의 수정 화면에서 확인해 주세요.', [
          { text: '계속 작성', style: 'cancel' },
          { text: '기록 보기', onPress: () => { if (current()) navigateAfterCreateSuccess({ petId, memoryId: savedId, occurred: null }).catch(() => {}); } },
        ]);
        return;
      }
      if (isGps && !gps.current()) return;
      if (scheduleContext && persistedScheduleMemoryRef.current) {
        showToast({
          tone: 'warning',
          title: '기록은 저장됐어요',
          message:
            '새 기록을 만들지 않고 저장한 기록의 연결을 다시 시도할 수 있어요.',
          durationMs: 4000,
        });
        return;
      }
      const { title: alertTitle, message } = getBrandedErrorMeta(
        error,
        'record-create',
      );
      Alert.alert(alertTitle, message);
      showToast({
        tone: 'error',
        title: alertTitle,
        message:
          '입력 중인 내용은 draft로 남겨둘게요. 네트워크가 안정되면 다시 저장해 주세요.',
        durationMs: 3200,
      });
    } finally {
      // Android native removal can retain this tree during its transition.
      // Keep the saved form and busy state stable until unmount; only failures retry.
      if (!completed && current() && (!isGps || gps.current())) {
        setSaving(false);
        submitLockRef.current = false;
      }
    }
  }, [
    captureCurrent,
    draftSnapshot,
    recordDraftScope,
    content,
    disabled,
    groomingCareTypes,
    healthCondition,
    healthWeightText,
    healthCare,
    isExpenseCategory,
    isMealCategory,
    isHealthCategory,
    careCategory,
    mealAmountText,
    mainCategoryKey,
    otherSubCategoryKey,
    occurredAt,
    petId,
    priceText,
    refresh,
    selectedEmotion,
    selectedImages,
    selectedTags,
    saveMealAmountAsDefault,
    selectedPet,
    setFocusedMemoryId,
    trimmedTitle,
    upsertOneLocal,
    upsertPet,
    userId,
    navigateAfterCreateSuccess,
    scheduleContext,
    draftScope,
    isGps,
    gps,
    gpsSessionId,
    navigation,
  ]);

  const fixedSave = !isGps;
  const saveAction = (
    <CtaButton
      role="primary"
      variant={fixedSave ? 'seasonAccent' : undefined}
      loading={saving}
      activeOpacity={0.9}
      accessibilityLabel={saving ? '기록 저장 중' : '기록 남기기'}
      accessibilityHint={
        saving
          ? '기록 저장이 완료될 때까지 잠시 기다려 주세요.'
          : '두 번 탭하면 현재 기록을 저장합니다.'
      }
      style={[
        styles.bottomSubmitBtn,
        disabled && styles.bottomSubmitBtnDisabled,
        fixedSave && recordFormFooterButton,
      ]}
      disabled={disabled}
      testID="record-create-submit"
      onPress={onSubmit}
    >
      <CtaText preset="unifiedBody" styleOverridesPreset style={styles.bottomSubmitText}>
        기록 남기기
      </CtaText>
    </CtaButton>
  );

  return (
    <View style={styles.screen}>
      <SeasonalFormBackground uniform />
      <AppHeaderLayout descriptionHelp="기록 작성 안내" balanceHelpTitle={{ start: styles.headerSideSlot.width }} subtitle="오늘의 순간을 아이의 기록으로 남겨요" style={[styles.header, { paddingTop: headerTopInset + 4 }]}>
        <View style={styles.headerSideSlot}>
          <TouchableOpacity
            activeOpacity={0.88}
            style={styles.headerBackButton}
            onPress={onPressCancel}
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
          {isHealthCategory ? '건강 기록하기' : '기록하기'}
        </AppText>

      </AppHeaderLayout>

      <RecordFormActionViewport action={fixedSave ? saveAction : undefined} bottomInset={insets.bottom} keyboardVisible={keyboardVisible}>
        {footerOffset => <KeyboardAwareScrollView
        ref={scrollRef}
        bottomOffset={footerOffset || spacing.md}
        style={styles.scroll}
        contentContainerStyle={[
          styles.content,
          {
            paddingBottom: fixedSave
              ? footerOffset
              : keyboardVisible ? spacing.md : insets.bottom + spacing.xxl,
          },
        ]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="none"
        showsVerticalScrollIndicator={false}
      >
        <SeasonalFormPanel pointerEvents={isGps && saving ? 'none' : 'auto'} style={styles.formPanel}
          onLayout={event => { formPanelOffsetRef.current = event.nativeEvent.layout.y; }}>
        {isGps && <View testID="gps-composer-summary">
          <AppText preset="unifiedBody">{selectedPet?.name} · GPS 산책</AppText>
          <AppText preset="unifiedMeta">{gps.view?.summary ? walkSummaryCopy(gps.view.summary) : gps.error ?? '산책 결과를 확인하는 중이에요.'}</AppText>
          <AppText preset="unifiedMeta">{gps.view?.summary ? `${walkStartedAt(gps.view.summary.startedAt)} 시작 · ${occurredAt}` : ''}</AppText>
          {gps.error && <TouchableOpacity onPress={gps.retry} style={{ minHeight: 44, justifyContent: 'center' }}><AppText preset="unifiedMeta">다시 확인</AppText></TouchableOpacity>}
        </View>}
        <TouchableOpacity
          disabled={isGps}
          activeOpacity={0.9}
          style={styles.dateCard}
          onPress={onOpenDateModal}
        >
          <RecordFieldGlass />
          <AppText preset="unifiedLabel" style={styles.dateText}>
            {isGps && !gps.ready ? '산책 날짜 확인 중' : formattedDate}
          </AppText>
          <NuriSemanticIcon family="feather" name="chevron-right" preserveOriginal
            testID="record-date-chevron" size={18} color="#000000" accessible={false} />
        </TouchableOpacity>

        <RecordPhotoStrip surfaceVariant="homeGlass" items={selectedImages} onAdd={pickImage} onRemove={removeActiveImage} disabled={saving} />

        {!isGps && <View style={styles.field}>
          <AppText preset="unifiedLabel" styleOverridesPreset style={[styles.fieldLabel, styles.categoryHeading]}>어떤 기록인가요?</AppText>
          <RecordChoiceGrid surfaceVariant="homeGlass" textOnly options={RECORD_WRITE_MAIN_CATEGORIES} selected={mainCategoryKey ? [mainCategoryKey] : []} columns={4} onSelect={onSelectMainCategory} disabled={saving} />
        </View>}

        {mainCategoryKey === 'other' ? (
          <RecordChoiceGrid
            surfaceVariant="homeGlass"
            renderIcon={renderRecordCategoryIcon}
            options={RECORD_WRITE_OTHER_SUBCATEGORIES}
            selected={otherSubCategoryKey ? [otherSubCategoryKey] : []}
            onSelect={onSelectOtherSubCategory}
            onClear={clearOtherSubCategory}
            disabled={saving}
          />
        ) : null}

        {isHealthCategory ? (
          <MedicalRecordFields surfaceVariant="homeGlass" value={healthCare} onChange={setHealthCare} onFocus={handleFocusField} disabled={saving} />
        ) : null}
        {careCategory ? (
          <RecordCareFields surfaceVariant="homeGlass" category={careCategory} selected={careTypes} onChange={setGroomingCareTypes} disabled={saving} />
        ) : null}

        {isExpenseCategory ? (
          <View style={styles.field}>
            <AppText preset="unifiedLabel" style={styles.fieldLabel}>
              {careCategory ? careExpenseLabel : isShoppingCategory ? '구매 가격 (선택)' : '병원·건강 비용 (선택)'}
            </AppText>
            <View style={styles.inputSurface}>
            <RecordFieldGlass />
            <AppTextInput
              style={styles.input}
              value={priceText}
              onChangeText={onChangePriceText}
              onFocus={handleFocusField}
              placeholder="예: 25000"
              placeholderTextColor="#8A94A6"
              keyboardType="number-pad"
              accessibilityLabel={careCategory ? careExpenseLabel : undefined}
              testID="record-create-price"
              editable={!saving}
            />
            </View>
            {priceError ? (
              <AppText accessibilityRole="alert" preset="unifiedMeta" style={styles.helperText}>{priceError}</AppText>
            ) : priceLabel ? (
              <AppText preset="unifiedMeta" style={styles.helperText}>
                저장 예정 금액: {priceLabel}
              </AppText>
            ) : (
              <AppText preset="unifiedMeta" style={styles.helperText}>
                원 단위로 입력해 주세요. 비워 두면 지출 합계에 포함되지 않아요.
              </AppText>
            )}
          </View>
        ) : null}

        {isMealCategory ? (
          <View style={styles.field}>
            <AppText preset="unifiedLabel" style={styles.fieldLabel}>
              급여량
            </AppText>
            {typeof selectedPet?.defaultMealAmountGrams === 'number' &&
            selectedPet.defaultMealAmountGrams > 0 ? (
              <TouchableOpacity
                activeOpacity={0.85}
                style={styles.checkRow}
                onPress={() => setUseDefaultMealAmount(previous => !previous)}
              >
                <Feather
                  name={useDefaultMealAmount ? 'check-square' : 'square'}
                  size={20}
                  color={useDefaultMealAmount ? petTheme.primary : '#9AA4B6'}
                />
                <AppText preset="unifiedBody" style={styles.checkLabel}>
                  기본 급여량 사용 ({selectedPet.defaultMealAmountGrams}g)
                </AppText>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                activeOpacity={0.85}
                style={styles.checkRow}
                onPress={() =>
                  setSaveMealAmountAsDefault(previous => !previous)
                }
              >
                <Feather
                  name={saveMealAmountAsDefault ? 'check-square' : 'square'}
                  size={20}
                  color={saveMealAmountAsDefault ? petTheme.primary : '#9AA4B6'}
                />
                <AppText preset="unifiedBody" style={styles.checkLabel}>
                  이 급여량을 기본값으로 저장
                </AppText>
              </TouchableOpacity>
            )}
            <View style={styles.inputSurface}>
              <RecordFieldGlass />
              <AppTextInput
                style={[
                  styles.input,
                  useDefaultMealAmount ? styles.inputDisabled : null,
                ]}
                value={mealAmountText}
                onChangeText={onChangeMealAmountText}
                onFocus={handleFocusField}
                placeholder="예: 180g"
                accessibilityLabel="급여량 (g)"
                testID="record-create-meal-amount"
                placeholderTextColor="#8A94A6"
                keyboardType="number-pad"
                editable={!saving && !useDefaultMealAmount}
              />
            </View>
            <AppText preset="unifiedMeta" style={styles.helperText}>
              음식 종류는 사료로 저장돼요.
            </AppText>
          </View>
        ) : null}

        {isHealthCategory ? (
          <View style={styles.field}>
            <AppText preset="unifiedLabel" style={styles.fieldLabel}>
              오늘 컨디션
            </AppText>
            <View style={styles.optionGrid}>
              {HEALTH_CONDITION_OPTIONS.map(option => {
                const active = healthCondition === option.value;
                return (
                  <TouchableOpacity
                    key={option.value}
                    activeOpacity={0.88}
                    style={[
                      styles.optionChip,
                      active ? styles.optionChipActive : null,
                    ]}
                    onPress={() => setHealthCondition(option.value)}
                  >
                    <RecordFieldGlass selected={active} borderRadius={14} />
                    <AppText
                      preset="unifiedMeta"
                      style={[
                        styles.optionChipText,
                        active ? { color: petTheme.deep } : null,
                      ]}
                    >
                      {option.label}
                    </AppText>
                  </TouchableOpacity>
                );
              })}
            </View>
            <AppText preset="unifiedLabel" style={styles.fieldLabel}>
              체중 (선택)
            </AppText>
            <View style={styles.unitInputRow}>
              <View style={[styles.inputSurface, styles.unitInput]}>
              <RecordFieldGlass />
              <AppTextInput
                style={styles.input}
                value={healthWeightText}
                onChangeText={onChangeHealthWeightText}
                onFocus={handleFocusField}
                placeholder="예: 4.8"
                placeholderTextColor="#8A94A6"
                keyboardType="decimal-pad"
                editable={!saving}
              />
              </View>
              <AppText preset="unifiedBody" style={styles.unitLabel}>
                kg
              </AppText>
            </View>
          </View>
        ) : null}

        <View
          testID="timeline-composer-title-section"
          style={styles.field}
          onLayout={event =>
            handleComposerFieldLayout('title', event.nativeEvent.layout.y)
          }
        >
          <AppText preset="unifiedLabel" style={styles.fieldLabel}>
            제목
          </AppText>
          <View style={styles.inputSurface}>
          <RecordFieldGlass />
          <AppTextInput
            style={styles.input}
            value={title}
            maxLength={isGps ? 100 : undefined}
            editable={!isGps || !saving}
            onChangeText={setTitle}
            onFocus={() => handleComposerFocus('title')}
            placeholder="제목을 입력하세요"
            placeholderTextColor="#B5BDCB"
          />
          </View>
        </View>

        <View
          testID="timeline-composer-body-section"
          style={styles.field}
          onLayout={event =>
            handleComposerFieldLayout('body', event.nativeEvent.layout.y)
          }
        >
          <AppText preset="unifiedLabel" style={styles.fieldLabel}>
            내용 · 선택
          </AppText>
          <View style={styles.inputSurface}>
          <RecordFieldGlass />
          <AppTextInput
            style={[styles.input, styles.textArea]}
            value={content}
            maxLength={isGps ? 5000 : undefined}
            editable={!isGps || !saving}
            onChangeText={setContent}
            onFocus={() => handleComposerFocus('body')}
            multiline
            placeholder="오늘의 추억을 남겨주세요"
            placeholderTextColor="#B5BDCB"
            textAlignVertical="top"
          />
          </View>
        </View>

        <View style={styles.field}>
          <AppText preset="unifiedLabel" style={styles.fieldLabel}>
            태그
          </AppText>
          <TouchableOpacity
            activeOpacity={0.9}
            style={styles.tagSelector}
            testID="record-create-tags"
            accessibilityRole="button"
            accessibilityLabel="태그 추가 및 수정"
            onPress={onOpenTagModal}
          >
            <RecordFieldGlass borderRadius={16} />
            {mergedPreviewTags.length ? (
              <View style={styles.selectedTagsWrap}>
                {mergedPreviewTags.map(tag => (
                  <View
                    key={tag}
                    style={[
                      styles.selectedTagChip,
                      { backgroundColor: petTheme.tint },
                    ]}
                  >
                    <AppText
                      preset="unifiedMeta"
                      style={[styles.selectedTagText, { color: petTheme.deep }]}
                    >
                      {tag}
                    </AppText>
                  </View>
                ))}
              </View>
            ) : (
              <AppText preset="unifiedBody" style={styles.tagPlaceholder}>
                태그를 추가하세요
              </AppText>
            )}
            <Feather name="chevron-right" size={18} color="#B5BDCB" />
          </TouchableOpacity>
          <AppText preset="unifiedMeta" style={styles.helperText}>
            빠른 태그와 함께 최대 10개까지 저장됩니다.
          </AppText>
        </View>

        {!isHealthCategory ? (
          <View style={styles.field}>
            <AppText preset="unifiedLabel" style={styles.fieldLabel}>
              오늘의 기분 · 선택
            </AppText>
            <View style={styles.moodGrid}>
              {RECORD_EMOTION_OPTIONS.map(mood => {
                const active = selectedEmotion === mood.value;
                return (
                  <TouchableOpacity
                    key={mood.value}
                    activeOpacity={0.88}
                    style={[
                      styles.moodChip,
                      active ? styles.moodChipActive : null,
                    ]}
                    onPress={() =>
                      setSelectedEmotion(prev =>
                        prev === mood.value ? null : mood.value,
                      )
                    }
                  >
                    <RecordFieldGlass selected={active} />
                    <TimelineArtwork name={mood.value} size={28} />
                    <AppText
                      preset="unifiedMeta"
                      style={[
                        styles.moodText,
                        active ? styles.moodTextActive : null,
                        active ? { color: petTheme.deep } : null,
                      ]}
                    >
                      {mood.label}
                    </AppText>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        ) : null}

        {!fixedSave && saveAction}
        </SeasonalFormPanel>
      </KeyboardAwareScrollView>}
      </RecordFormActionViewport>

      <DatePickerModal
        visible={dateModalVisible}
        initialDate={occurredAt || todayYmd}
        onCancel={onCloseDateModal}
        onConfirm={onConfirmDate}
      />

      <PremiumRewardModal
        petName={selectedPet?.name}
        roleBasedActions
        visible={rewardNotice !== null}
        xpAwarded={rewardNotice?.xpAwarded ?? 0}
        totalXp={rewardNotice?.totalXp ?? 0}
        level={rewardNotice?.level ?? 1}
        leveledUp={rewardNotice?.leveledUp ?? false}
        streakDays={rewardNotice?.streakDays ?? null}
        title={rewardNotice?.title}
        message={rewardNotice?.message}
        accentColor={C.primary}
        onClose={closeRewardNotice}
        onDismissToday={dismissRewardNoticeToday}
      />

      <RecordTagModal
        visible={tagModalVisible}
        tagDraft={tagDraft}
        selectedTags={selectedTags}
        onClose={onCloseTagModal}
        onChangeTagDraft={setTagDraft}
        onSubmitDraftTag={onSubmitDraftTag}
        onRemoveTag={onRemoveTag}
      />
      <ConfirmDialog
        surfaceVariant="menuGlass"
        confirmRole="neutral"
        cancelRole="primary"
        visible={exitConfirmVisible}
        typographyMode="unified"
        illustration={<NoticeArtwork name="discard" />}
        illustratedActions
        title="작성을 멈추고 나갈까요?"
        message={
          '입력 중인 기록 내용은 임시 저장된 상태로 남아\n다음에 다시 이어서 작성할 수 있어요.'
        }
        cancelLabel="계속 작성하기"
        confirmLabel="나가기"
        tone="warning"
        onCancel={() => setExitConfirmVisible(false)}
        onConfirm={() => {
          setExitConfirmVisible(false);
          navigateBackToOrigin();
        }}
      />
    </View>
  );
}

export default function RecordCreateScreen() {
  const { params } = useRoute<RecordCreateRoute>();
  const owner = useAuthStore(state => state.session?.user.id ?? null);
  const pets = usePetStore(state => state.pets);
  const selected = usePetStore(state => state.selectedPetId);
  const explicitPet = params?.returnTo?.tab === 'ScheduleDetail'
    ? params.returnTo.params.petId : params?.petId;
  const scopePet = resolveSelectedPetId(pets, selected, explicitPet);
  return <RecordCreateContent key={`${owner ?? 'guest'}:${scopePet ?? 'none'}:${params?.gpsSession?.clientSessionId ?? 'manual'}`} />;
}
