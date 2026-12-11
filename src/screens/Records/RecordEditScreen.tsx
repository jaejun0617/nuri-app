import { AppHeaderLayout } from '../../components/navigation/AppHeaderLayout';
import { APP_HEADER } from '../../components/navigation/headerAppearance';
import CtaButton, { CtaText } from '../../components/records/TimelineButton';
import { RecordFormActionViewport, recordFormFooterButton } from '../../components/records/RecordFormActionViewport';
import RecordPhotoStrip from '../../components/records/RecordPhotoStrip';
import TimelineArtwork from '../../components/records/TimelineArtwork';
import RecordTagModal from './components/RecordTagModal';
import { TIMELINE_DESIGN as C } from '../../theme/timelineDesign';
import { usePetDisplayName } from '../../hooks/usePetDisplayName';
import RecordChoiceGrid from '../../components/records/RecordChoiceGrid';
import { renderRecordCategoryIcon } from '../../components/records/RecordCategoryIcon';
import MedicalRecordFields from '../../components/records/MedicalRecordFields';
import { emptyHealthCareDetails, type HealthCareDetails } from '../../services/records/metadata';
import { buildGroomingRecordMetadata, filterRecordCareTypes, isRecordCareCategory, type GroomingCareType } from '../../services/records/metadata';
import RecordCareFields from '../../components/records/RecordCareFields';
// 파일: src/screens/Records/RecordEditScreen.tsx
// 목적:
// - 기존 memory 수정(완전체)
// - title / content / tags / emotion / occurredAt 수정
// - ✅ 이미지 교체(선택→업로드→DB path 업데이트→(선택)기존 파일 삭제)
// - ✅ 저장 후 "즉시 반영"(refresh 없이도 Detail/Timeline 바로 반영)
//   - updateOneLocal(patch)로 store를 먼저 갱신
//   - 필요하면 마지막에 refresh(petId)로 서버 정합만 맞춤(옵션)
//
// ✅ 안전 규칙
// 1) 기존 imagePath는 서버에서 fetchMemoryImagePath(memoryId)로 “진실”을 가져온다.
// 2) 새 이미지 업로드 성공 + DB 업데이트 성공 이후에만 기존 파일 삭제한다.
// 3) 새 이미지 업로드/DB 업데이트 중 실패하면 기존 이미지는 유지된다(데이터 보호).
// 4) UI 렌더는 imagePath → getMemoryImageSignedUrlCached() 규칙으로 고정.
// 5) “이미지 제거” 의도는 removeRequested 플래그로 관리한다.

import AppTextInput from '../../app/ui/AppTextInput';
import { RecordFieldGlass, SeasonalFormBackground, SeasonalFormPanel } from '../../components/records/TimelineFormSurface';
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ActivityIndicator,
  Image,
  TouchableOpacity,
  View,
} from 'react-native';
import { NuriAlert as Alert } from '../../app/ui/NuriAlert';
import type { CompositeNavigationProp } from '@react-navigation/native';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  KeyboardAwareScrollView,
  type KeyboardAwareScrollViewRef,
} from 'react-native-keyboard-controller';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import Feather from '../../components/icons/NuriFeatherIcon';
import NuriSemanticIcon from '../../components/icons/NuriSemanticIcon';

import DatePickerModal from '../../components/date-picker/DatePickerModal';
import PremiumNoticeModal from '../../components/common/PremiumNoticeModal';
import PremiumRewardModal from '../../components/common/PremiumRewardModal';
import type { RootStackParamList } from '../../navigation/RootNavigator';
import type { TimelineStackParamList } from '../../navigation/TimelineStackNavigator';
import type { TimelineScreenRoute } from '../../navigation/types';
import { createLatestRequestController } from '../../services/app/async';
import { getBrandedErrorMeta } from '../../services/app/errors';
import { recordTimelineCategoryChangeActivity } from '../../services/activity/timelineActivity';
import {
  resolveComposerFocusOffset,
  type ComposerFocusTarget,
} from '../../services/forms/composerFocus';
import {
  enqueuePendingMemoryUpload,
  loadStoppedPhotoPlan,
  processPendingMemoryUploads,
  type PendingMemoryUploadEntry,
} from '../../services/local/uploadQueue';
import {
  dismissRewardNoticeForToday,
  isRewardNoticeDismissedToday,
} from '../../services/local/rewardNoticePreference';
import { pickPhotoAssets } from '../../services/media/photoPicker';
import {
  normalizeCategoryKey,
  normalizeOtherSubKey,
} from '../../services/memories/categoryMeta';
import {
  buildPickedRecordImages,
  formatRecordKoreanDate,
  formatRecordPriceLabel,
  isShoppingRecordCategory,
  isExpenseRecordCategory,
  parseRecordTags,
  parseRecordPrice,
  parseOptionalWonPrice,
  optionalWonPriceError,
  RECORD_MAIN_CATEGORIES,
  RECORD_WRITE_OTHER_SUBCATEGORIES,
  RECORD_EMOTION_OPTIONS,
  RECORD_WRITE_MAIN_CATEGORIES,
  type RecordMainCategoryKey,
  type RecordOtherSubCategoryKey,
  normalizeRecordPriceInput,
  toRecordYmd,
  type PickedRecordImage,
  validateRecordOccurredAt,
} from '../../services/records/form';
import {
  fetchMemoryById,
  updateMemoryFields,
  type EmotionTag,
} from '../../services/supabase/memories';
import { getMemoryImageSignedUrlCached } from '../../services/supabase/storageMemories';
import { useKeyboardInset } from '../../hooks/useKeyboardInset';
import { useAuthStore } from '../../store/authStore';
import { useOwnerOperation } from '../../hooks/useOwnerOperation';
import { useRecordStore } from '../../store/recordStore';
import { showToast } from '../../store/uiStore';
import AppText from '../../app/ui/AppText';
import { styles } from './RecordEditScreen.styles';
import { useWalkScope, useWalkSources } from '../../hooks/useWalkProduct';
import { saveLinkedWalkBody } from '../../services/walk/product/edit';
import { loadWalkDraft, clearCommittedWalkDraft, type WalkDraft } from '../../services/walk/product/drafts';
import { walkRequest, walkErrorCopy } from '../../services/walk/product/requests';
import { walkSourceCopy } from '../../services/walk/product/presentation';
import { invalidateWalkProduct } from '../../services/walk/product/invalidation';

type TimelineNav = NativeStackNavigationProp<
  TimelineStackParamList,
  'RecordEdit'
>;
type RootNav = NativeStackNavigationProp<RootStackParamList>;
type Nav = CompositeNavigationProp<TimelineNav, RootNav>;
type Route = TimelineScreenRoute<'RecordEdit'>;

type AddedImage = PickedRecordImage;
type RewardNoticeState = {
  xpAwarded: number;
  totalXp: number;
  level: number;
  leveledUp: boolean;
};
type PreviewItem =
  | { kind: 'existing'; key: string; path: string; uri: string | null }
  | { kind: 'added'; key: string; uri: string };

function RecordEditContent() {
  // ---------------------------------------------------------
  // 1) nav / params
  // ---------------------------------------------------------
  const navigation = useNavigation<Nav>();
  const route = useRoute<Route>();
  const insets = useSafeAreaInsets();
  const petId = route.params.petId;
  const petName = usePetDisplayName(petId);
  const memoryId = route.params.memoryId;
  const isHealthEntry = route.params.entrySource === 'health_report';
  const walkScope = useWalkScope(petId);

  // ---------------------------------------------------------
  // 2) auth/store
  // ---------------------------------------------------------
  const userId = useAuthStore(s => s.session?.user?.id ?? null);
  const captureCurrent = useOwnerOperation(`${userId ?? 'guest'}:${petId}:${memoryId}`);

  const updateOneLocal = useRecordStore(s => s.updateOneLocal);
  const upsertOneLocal = useRecordStore(s => s.upsertOneLocal);
  const refresh = useRecordStore(s => s.refresh);
  const setFocusedMemoryId = useRecordStore(s => s.setFocusedMemoryId);

  const petState = useRecordStore(s => {
    if (!petId) return undefined;
    return s.byPetId[petId];
  });

  const record = useMemo(() => {
    if (!memoryId) return null;
    const items = petState?.items ?? [];
    return items.find(r => r.id === memoryId) ?? null;
  }, [petState?.items, memoryId]);
  const candidateWalk = record?.category === 'walk';
  const walkSources = useWalkSources(petId, candidateWalk ? [memoryId] : [], candidateWalk);
  const walkSource = candidateWalk ? walkSources.data?.find(source => source.memoryId === memoryId) : undefined;
  const sourceReady = !candidateWalk || (walkSources.isSuccess && !!walkScope?.current());

  useEffect(() => {
    let mounted = true;
    const current = captureCurrent();

    async function hydrateMissingRecord() {
      if (!petId || !memoryId || record) return;
      try {
        const fetched = await fetchMemoryById(memoryId);
        if (!mounted || !current() || fetched.petId !== petId) return;
        upsertOneLocal(petId, fetched);
      } catch {
        // 화면 하단 가드가 처리한다.
      }
    }

    hydrateMissingRecord();
    return () => {
      mounted = false;
    };
  }, [memoryId, petId, record, upsertOneLocal, captureCurrent]);

  // ---------------------------------------------------------
  // 3) form state
  // ---------------------------------------------------------
  // Detail normally supplies a cached record. Avoid mounting a blank/default
  // form and rebuilding it during the native push transition.
  const [title, setTitle] = useState(() => record?.title ?? '');
  const [content, setContent] = useState(() => record?.content ?? '');
  const [occurredAt, setOccurredAt] = useState(() => record?.occurredAt ?? '');
  const [tagsText, setTagsText] = useState(() => record?.tags.join(' ') ?? '');
  const [tagModalVisible, setTagModalVisible] = useState(false);
  const [tagDraft, setTagDraft] = useState('');
  const visibleTags = useMemo(() => Array.from(new Set(parseRecordTags(tagsText))), [tagsText]);
  const [emotion, setEmotion] = useState<EmotionTag | null>(() => record?.emotion ?? null);
  const [mainCategoryKey, setMainCategoryKey] =
    useState<RecordMainCategoryKey>(() => {
      if (!record) return 'walk';
      const category = normalizeCategoryKey(record.category ?? record.tags.join(' '));
      return category === 'all' ? 'walk' : category;
    });
  const [otherSubCategoryKey, setOtherSubCategoryKey] =
    useState<RecordOtherSubCategoryKey | null>(() => record && mainCategoryKey === 'other'
      ? normalizeOtherSubKey(record.subCategory ?? record.tags.join(' ')) : null);
  const [priceText, setPriceText] = useState(() => typeof record?.price === 'number' && Number.isFinite(record.price) ? `${record.price}` : '');
  const [careTypes, setCareTypes] = useState<GroomingCareType[]>(() => record?.metadata?.grooming?.careTypes ?? []);
  const [careCategoryChanged, setCareCategoryChanged] = useState(false);
  const [priceTouched, setPriceTouched] = useState(false);
  const [healthCare, setHealthCare] = useState<HealthCareDetails>(() => record?.metadata?.health?.care ?? emptyHealthCareDetails());
  const [dateModalVisible, setDateModalVisible] = useState(false);

  const [saving, setSaving] = useState(false);
  const submitInFlightRef = useRef(false);
  useEffect(() => { if (candidateWalk) { submitInFlightRef.current = false; setSaving(false); } }, [walkScope?.generation, petId, memoryId, candidateWalk]);
  const [dirty, setDirty] = useState(false);
  const [successModalVisible, setSuccessModalVisible] = useState(false);
  const [rewardNotice, setRewardNotice] = useState<RewardNoticeState | null>(
    null,
  );
  useEffect(() => useAuthStore.subscribe((next, previous) => {
    if (next.session?.user.id === previous.session?.user.id) return;
    submitInFlightRef.current = false;
    setSaving(false);
    setRewardNotice(null);
    setSuccessModalVisible(false);
  }), []);
  const scrollRef = useRef<KeyboardAwareScrollViewRef | null>(null);
  const composerFieldOffsetsRef = useRef<
    Partial<Record<ComposerFocusTarget, number>>
  >({});
  const keyboardInset = useKeyboardInset();
  const keyboardVisible = keyboardInset > 0;
  const [bodyReady, setBodyReady] = useState(false);
  useEffect(() => {
    // Mount native form controls after the entering animation, without resetting edits on exit.
    return navigation.addListener('transitionEnd', event => {
      if (!event.data.closing) setBodyReady(true);
    });
  }, [navigation]);
  const hydratedRecordRef = useRef(record);

  useEffect(() => {
    if (!record) return;
    if (dirty || hydratedRecordRef.current === record) return;
    hydratedRecordRef.current = record;

    setTitle(record.title ?? '');
    setCareTypes(record.metadata?.grooming?.careTypes ?? []);
    setCareCategoryChanged(false);
    setPriceTouched(false);
    setHealthCare(record.metadata?.health?.care ?? emptyHealthCareDetails());
    setContent(record.content ?? '');
    setOccurredAt(record.occurredAt ?? '');
    setTagsText(record.tags?.join(' ') ?? '');
    setEmotion(record.emotion ?? null);
    const nextMainCategory = normalizeCategoryKey(
      record.category ?? record.tags.join(' '),
    );
    setMainCategoryKey(nextMainCategory === 'all' ? 'walk' : nextMainCategory);
    setOtherSubCategoryKey(
      nextMainCategory === 'other'
        ? normalizeOtherSubKey(record.subCategory ?? record.tags.join(' '))
        : null,
    );
    setPriceText(
      typeof record.price === 'number' && Number.isFinite(record.price)
        ? `${record.price}`
        : '',
    );
  }, [record, dirty]);

  const isShoppingCategory = useMemo(
    () => isShoppingRecordCategory(mainCategoryKey, otherSubCategoryKey),
    [mainCategoryKey, otherSubCategoryKey],
  );
  const isExpenseCategory = isExpenseRecordCategory(mainCategoryKey, otherSubCategoryKey);
  const careCategory = isRecordCareCategory(mainCategoryKey, otherSubCategoryKey) ? otherSubCategoryKey : null;
  const careExpenseLabel = careCategory === 'bathing' ? '목욕·위생 비용 (원)' : '미용 비용 (원)';
  const legacyCareTypes = !careCategoryChanged ? record?.metadata?.grooming?.careTypes ?? [] : [];
  const effectiveCareTypes = useMemo(() => careCategory && careCategoryChanged ? filterRecordCareTypes(careCategory, careTypes) : careTypes, [careCategory, careCategoryChanged, careTypes]);
  const invalidCareSelection = careCategory !== null && effectiveCareTypes.length === 0 &&
    (careCategoryChanged || legacyCareTypes.length > 0);
  // Optional bathing costs are now supported; untouched legacy amounts are never rewritten.
  const preserveCarePrice = careCategory !== null && !priceTouched && !careCategoryChanged;
  const priceError = careCategory && !preserveCarePrice ? optionalWonPriceError(priceText) : null;
  const priceLabel = useMemo(
    () => priceError ? '' : formatRecordPriceLabel(preserveCarePrice ? record?.price : careCategory ? parseOptionalWonPrice(priceText) : parseRecordPrice(priceText)),
    [priceText, priceError, careCategory, preserveCarePrice, record?.price],
  );

  const occurredAtLabel = useMemo(() => {
    const normalized = validateRecordOccurredAt(occurredAt);
    if (!normalized) return '날짜를 선택해 주세요';
    return formatRecordKoreanDate(normalized);
  }, [occurredAt]);
  const visibleMainCategories = useMemo(
    () =>
      isHealthEntry && mainCategoryKey === 'health'
        ? RECORD_MAIN_CATEGORIES.filter(category => category.key === 'health')
        : RECORD_WRITE_MAIN_CATEGORIES,
    [isHealthEntry, mainCategoryKey],
  );

  // ---------------------------------------------------------
  // 4) navigation helpers
  // ---------------------------------------------------------
  const safeGoBack = useCallback(() => {
    if (navigation.canGoBack()) {
      navigation.goBack();
      return;
    }

    if (route.params.entrySource === 'health_report') {
      navigation.navigate('HealthReport', {
        petId,
        initialTab: 'records',
        focusYmd: record?.occurredAt ?? undefined,
        entrySource: 'more',
      });
      return;
    }

    navigation.navigate('TimelineMain', { petId });
  }, [navigation, petId, record?.occurredAt, route.params.entrySource]);

  // ---------------------------------------------------------
  // 5) image state (preview + replace flow)
  // ---------------------------------------------------------
  const [_imgLoading, setImgLoading] = useState(() => Boolean(record?.imagePaths?.length || record?.imagePath));
  const [baseImagePaths, setBaseImagePaths] = useState<string[]>(() => record?.imagePaths?.length
    ? record.imagePaths : record?.imagePath ? [record.imagePath] : []);
  const imageRecordRef = useRef(record);
  const [removedPaths, setRemovedPaths] = useState<Set<string>>(new Set());
  const [addedImages, setAddedImages] = useState<AddedImage[]>([]);
  const [stoppedPhoto, setStoppedPhoto] = useState<{
    plan: NonNullable<Awaited<ReturnType<typeof loadStoppedPhotoPlan>>>;
    previews: string[];
  } | null>(null);
  const [loadedRecoveryPreviews, setLoadedRecoveryPreviews] = useState<string[]>([]);
  useEffect(() => {
    setStoppedPhoto(null);
    setLoadedRecoveryPreviews([]);
    if (!userId || !bodyReady || candidateWalk) return;
    const current = captureCurrent();
    let active = true;
    (async () => {
      const plan = await loadStoppedPhotoPlan({ userId, memoryId, petId });
      if (!plan || !active || !current()) return;
      const previews = await Promise.all(plan.paths.map(path => getMemoryImageSignedUrlCached(path)));
      if (active && current() && previews.every((uri): uri is string => Boolean(uri))) {
        setStoppedPhoto({ plan, previews });
      }
    })().catch(() => {});
    return () => { active = false; };
  }, [userId, memoryId, petId, bodyReady, candidateWalk, captureCurrent]);

  function confirmStoppedPhoto() {
    if (!stoppedPhoto || !userId || dirty || submitInFlightRef.current ||
      !stoppedPhoto.previews.every(uri => loadedRecoveryPreviews.includes(uri))) return;
    const { plan } = stoppedPhoto;
    const currentPaths = [...baseImagePaths];
    const current = captureCurrent();
    Alert.alert('대기 중인 사진을 저장할까요?', '현재 사진을 화면에 표시된 대기 사진으로 바꿉니다. 다른 기기에서 사진이 바뀌었다면 저장하지 않습니다.', [
      { text: '취소', style: 'cancel' },
      { text: '한 번 다시 저장', onPress: () => {
        if (!current() || submitInFlightRef.current) return;
        submitInFlightRef.current = true;
        setSaving(true);
        (async () => {
          const result = await processPendingMemoryUploads({
            userId,
            confirmedPhotoRetry: { ...plan, currentPaths },
          });
          if (!current()) return;
          if (!result.succeededTaskIds.includes(plan.taskId)) throw new Error('MEMORY_IMAGE_RECOVERY_UNCONFIRMED');
          setStoppedPhoto(null);
          const latest = await fetchMemoryById(memoryId);
          if (!current()) return;
          upsertOneLocal(petId, latest);
          setBaseImagePaths(latest.imagePaths);
          showToast({ tone: 'success', title: '대기 중인 사진을 저장했어요', message: '기록의 사진이 갱신됐어요.' });
        })().catch(() => {
          if (current()) Alert.alert('사진 저장을 확인하지 못했어요', '현재 사진과 대기 상태를 다시 확인해 주세요.');
        }).finally(() => {
          if (current()) {
            submitInFlightRef.current = false;
            setSaving(false);
          }
        });
      } },
    ]);
  }
  const [recoveryDraft, setRecoveryDraft] = useState<WalkDraft | null>(null);
  const [recoveryApplied, setRecoveryApplied] = useState(false);
  useEffect(() => {
    if (!walkScope || !walkSource || !route.params.walkDraftSessionId || walkSource.clientSessionId !== route.params.walkDraftSessionId) return;
    const controller = new AbortController();
    walkRequest(walkScope, () => loadWalkDraft({ ownerId: walkScope.ownerId, petId, clientSessionId: walkSource.clientSessionId }), controller.signal).then(draft => { if (walkScope.current() && !controller.signal.aborted) setRecoveryDraft(draft); }).catch(() => undefined);
    return () => controller.abort();
  }, [walkScope, walkSource, route.params.walkDraftSessionId, petId]);
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [signedByPath, setSignedByPath] = useState<
    Record<string, string | null>
  >({});

  useEffect(() => {
    if (!record || imageRecordRef.current === record) return;
    imageRecordRef.current = record;
    const nextPaths =
      record.imagePaths && record.imagePaths.length > 0
        ? record.imagePaths
        : record.imagePath
        ? [record.imagePath]
        : [];
    setBaseImagePaths(nextPaths);
    setRemovedPaths(new Set());
    setAddedImages([]);
    setActiveImageIndex(0);
  }, [record]);

  const visibleExistingPaths = useMemo(
    () => baseImagePaths.filter(path => !removedPaths.has(path)),
    [baseImagePaths, removedPaths],
  );

  useEffect(() => {
    const request = createLatestRequestController();

    async function run() {
      const requestId = request.begin();
      if (visibleExistingPaths.length === 0) {
        if (request.isCurrent(requestId)) {
          setSignedByPath(previous => Object.keys(previous).length === 0 ? previous : {});
          setImgLoading(false);
        }
        return;
      }

      try {
        if (request.isCurrent(requestId)) setImgLoading(true);
        const urls = await Promise.all(
          visibleExistingPaths.map(async path => {
            const url = await getMemoryImageSignedUrlCached(path);
            return [path, url] as const;
          }),
        );
        if (!request.isCurrent(requestId)) return;
        const nextMap: Record<string, string | null> = {};
        for (const [path, url] of urls) nextMap[path] = url ?? null;
        setSignedByPath(nextMap);
      } catch {
        if (request.isCurrent(requestId)) setSignedByPath({});
      } finally {
        if (request.isCurrent(requestId)) setImgLoading(false);
      }
    }

    run();
    return () => {
      request.cancel();
    };
  }, [visibleExistingPaths]);

  const previewItems = useMemo<PreviewItem[]>(() => {
    const existing: PreviewItem[] = visibleExistingPaths.map(path => ({
      kind: 'existing',
      key: `e:${path}`,
      path,
      uri: signedByPath[path] ?? null,
    }));
    const added: PreviewItem[] = addedImages.map(img => ({
      kind: 'added',
      key: img.key,
      uri: img.uri,
    }));
    return [...existing, ...added];
  }, [visibleExistingPaths, signedByPath, addedImages]);

  useEffect(() => {
    if (activeImageIndex < previewItems.length) return;
    setActiveImageIndex(previewItems.length > 0 ? previewItems.length - 1 : 0);
  }, [activeImageIndex, previewItems.length]);

  // ---------------------------------------------------------
  // 7) image actions
  // ---------------------------------------------------------
  const onPickImage = useCallback(async () => {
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

      setDirty(true);
      setAddedImages(prev => {
        return [
          ...prev,
          ...buildPickedRecordImages(assets, {
            existingUris: prev.map(image => image.uri),
            keyPrefix: `a:${Date.now()}`,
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

  const openDateModal = useCallback(() => {
    if (saving) return;
    setDateModalVisible(true);
  }, [saving]);

  const closeDateModal = useCallback(() => {
    setDateModalVisible(false);
  }, []);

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
        y: resolveComposerFocusOffset(offsetY),
        animated: true,
      });
    });
  }, []);

  const applyDateModal = useCallback((nextDate: Date) => {
    setDirty(true);
    setOccurredAt(toRecordYmd(nextDate));
    setDateModalVisible(false);
  }, []);

  const onSelectMainCategory = useCallback((nextKey: RecordMainCategoryKey) => {
    if (nextKey !== mainCategoryKey) {
      setCareCategoryChanged(true);
      setCareTypes([]);
      setPriceText('');
    }
    setDirty(true);
    setMainCategoryKey(nextKey);
    if (nextKey !== 'other') {
      setOtherSubCategoryKey(null);
      if (nextKey !== 'health') setPriceText('');
    }
  }, [mainCategoryKey]);

  const onSelectOtherSubCategory = useCallback(
    (nextKey: RecordOtherSubCategoryKey) => {
      if (nextKey !== otherSubCategoryKey) {
        setCareCategoryChanged(true);
        setCareTypes([]);
        setPriceText('');
      }
      setDirty(true);
      setMainCategoryKey('other');
      setOtherSubCategoryKey(nextKey);
    },
    [otherSubCategoryKey],
  );

  const clearOtherSubCategory = useCallback(() => {
    setDirty(true);
    setCareCategoryChanged(true);
    setCareTypes([]);
    setOtherSubCategoryKey(null);
    setPriceText('');
  }, []);

  const onChangePriceText = useCallback((value: string) => {
    setDirty(true);
    setPriceTouched(true);
    setPriceText(careCategory ? value : normalizeRecordPriceInput(value));
  }, [careCategory]);

  const onRemoveActiveImage = useCallback((targetIndex = activeImageIndex) => {
    if (saving) return;
    const target = previewItems[targetIndex];
    if (!target) return;

    setDirty(true);
    if (target.kind === 'added') {
      setAddedImages(prev => prev.filter(i => i.key !== target.key));
      return;
    }

    setRemovedPaths(prev => {
      const next = new Set(prev);
      next.add(target.path);
      return next;
    });
  }, [saving, previewItems, activeImageIndex]);

  // ---------------------------------------------------------
  // 8) submit (text + image replace) ✅ 즉시 반영
  // ---------------------------------------------------------
  const onSubmit = useCallback(async () => {
    if (!dirty) return;
    if (!bodyReady || !sourceReady) return;
    if (submitInFlightRef.current) return;
    if (!petId || !memoryId) return;
    if (!record) return;
    if (invalidCareSelection) {
      Alert.alert('관리 항목을 1개 이상 선택해 주세요.');
      return;
    }
    if (priceError) { Alert.alert('금액을 확인해 주세요.', priceError); return; }

    const nextTitle = title.trim();
    if (!nextTitle) {
      Alert.alert('제목을 입력해 주세요.');
      return;
    }

    if (!userId) {
      Alert.alert('로그인 정보가 없어요', '다시 로그인 후 시도해 주세요.');
      return;
    }
    const current = captureCurrent();
    if (!current()) return;

    try {
      submitInFlightRef.current = true;
      setSaving(true);

      if (walkSource && walkScope) {
        const imagePlan = removedPaths.size || addedImages.length ? [
          ...baseImagePaths.filter(path => !removedPaths.has(path)).map(path => ({ kind: 'existing' as const, path })),
          ...addedImages.map(image => ({ kind: 'pending' as const, key: image.key, uri: image.uri, mimeType: image.mimeType })),
        ] : null;
        const canonical = await saveLinkedWalkBody(walkScope, walkSource, { title, content, emotion, tags: parseRecordTags(tagsText), photos: addedImages }, imagePlan);
        if (!current() || !walkScope.current()) return;
        upsertOneLocal(petId, canonical);
        setFocusedMemoryId(petId, memoryId);
        invalidateWalkProduct(walkScope, 'MEMORY_COMMIT');
        if (recoveryApplied && recoveryDraft) await walkRequest(walkScope, () => clearCommittedWalkDraft({ ownerId: walkScope.ownerId, petId, clientSessionId: walkSource.clientSessionId }, recoveryDraft));
        if (current() && walkScope.current()) setSuccessModalVisible(true);
        return;
      }

      // 1) 텍스트 저장
      const occurred = validateRecordOccurredAt(occurredAt);
      const nextContent = content.trim() || null;
      const nextTags = parseRecordTags(tagsText);
      const nextPrice = preserveCarePrice ? record.price ?? null : isExpenseCategory ? (careCategory ? parseOptionalWonPrice(priceText) : parseRecordPrice(priceText)) : null;
      let nextMetadata = mainCategoryKey === 'health'
        ? { ...record.metadata, version: 1 as const, health: {
            condition: record.metadata?.health?.condition ?? null,
            weightKg: record.metadata?.health?.weightKg ?? null,
            care: healthCare,
          } }
        : record.metadata;
      if (careCategory && effectiveCareTypes.length > 0) {
        nextMetadata = { ...nextMetadata, ...buildGroomingRecordMetadata(effectiveCareTypes) };
      } else if (careCategoryChanged && nextMetadata?.grooming) {
        const remaining = { ...nextMetadata };
        delete remaining.grooming;
        nextMetadata = remaining;
      }

      await updateMemoryFields({
        memoryId,
        title: nextTitle,
        content: nextContent,
        emotion,
        tags: nextTags,
        category: mainCategoryKey,
        subCategory: otherSubCategoryKey,
        price: nextPrice,
        metadata: nextMetadata,
        occurredAt: occurred,
      });
      if (!current()) return;
      const activityResult = await recordTimelineCategoryChangeActivity({
        petId,
        memoryId,
        previousCategory: record.category,
        nextCategory: mainCategoryKey,
      });
      if (!current()) return;
      const presentCompletionModal = async () => {
        const xpReward = activityResult.xp;
        const canShowReward =
          Boolean(xpReward?.awarded && xpReward.xpAwarded > 0) &&
          !(await isRewardNoticeDismissedToday(userId).catch(() => false));
        if (!current()) return;

        if (canShowReward && xpReward) {
          setRewardNotice({
            xpAwarded: xpReward.xpAwarded,
            totalXp: xpReward.totalXp,
            level: xpReward.level,
            leveledUp: xpReward.leveledUp,
          });
          return;
        }

        setSuccessModalVisible(true);
        if (xpReward?.awarded && xpReward.xpAwarded > 0) {
          showToast({
            tone: 'success',
            title: `활동 경험치 ${xpReward.xpAwarded} XP`,
            message: '카테고리 변경을 반영했어요.',
          });
        }
      };

      // ✅ 즉시 반영(텍스트)
      updateOneLocal(petId, memoryId, {
        title: nextTitle,
        content: nextContent,
        emotion,
        tags: nextTags,
        category: mainCategoryKey,
        subCategory: otherSubCategoryKey,
        price: nextPrice,
        metadata: nextMetadata,
        occurredAt: occurred,
      });
      setFocusedMemoryId(petId, memoryId);

      // 2) 이미지 저장(다중)
      const imagePlanChanged = removedPaths.size > 0 || addedImages.length > 0;
      const keptExisting = baseImagePaths.filter(
        path => !removedPaths.has(path),
      );
      const finalEntries: PendingMemoryUploadEntry[] = [
        ...keptExisting.map(path => ({ kind: 'existing' as const, path })),
        ...addedImages.map(image => ({
          kind: 'pending' as const,
          key: image.key,
          uri: image.uri,
          mimeType: image.mimeType,
        })),
      ];

      if (!imagePlanChanged) {
        await presentCompletionModal();

        (async () => {
          try {
            const latest = await fetchMemoryById(memoryId);
            if (!current()) return;
            upsertOneLocal(petId, latest);
            setFocusedMemoryId(petId, memoryId);
            refresh(petId).catch(() => {});
          } catch {
            if (!current()) return;
            upsertOneLocal(petId, {
              ...record,
              title: nextTitle,
              content: nextContent,
              emotion,
              tags: nextTags,
              category: mainCategoryKey,
              subCategory: otherSubCategoryKey,
              price: nextPrice,
              metadata: nextMetadata,
              occurredAt: occurred,
            });
            setFocusedMemoryId(petId, memoryId);
          }
        })().catch(() => {});
        return;
      }

      const queuedTask = await enqueuePendingMemoryUpload({
        userId,
        petId,
        memoryId,
        mode: 'edit',
        finalEntries,
        expectedPaths: baseImagePaths,
      });
      if (!current()) return;
      const queueResult = await processPendingMemoryUploads({ userId });
      if (!current()) return;
      const imageSaveSucceeded = queueResult.succeededTaskIds.includes(
        queuedTask.taskId,
      );

      if (!imageSaveSucceeded) {
        showToast({
          tone: 'warning',
          title: '이미지 변경 복구 대기',
          message:
            '텍스트 변경은 저장됐고 사진 변경은 큐에서 이어서 처리합니다. 앱 복귀 시 자동 재시도됩니다.',
          durationMs: 3600,
        });
        navigation.goBack();
        return;
      }

      const latest = await fetchMemoryById(memoryId);
      if (!current()) return;
      upsertOneLocal(petId, latest);
      setFocusedMemoryId(petId, memoryId);
      await presentCompletionModal();
      refresh(petId).catch(() => {});
    } catch (err) {
      if (!current()) return;
      if (walkSource && !walkScope?.current()) return;
      const { title: alertTitle, message } = getBrandedErrorMeta(
        err,
        'record-update',
      );
      Alert.alert(alertTitle, walkSource ? walkErrorCopy(err) : message);
    } finally {
      if (current() && (!walkSource || walkScope?.current())) {
        submitInFlightRef.current = false;
        setSaving(false);
      }
    }
  }, [
    petId,
    memoryId,
    record,
    dirty,
    title,
    content,
    occurredAt,
    isExpenseCategory,
    mainCategoryKey,
    otherSubCategoryKey,
    priceText,
    careCategory,
    effectiveCareTypes,
    careCategoryChanged,
    invalidCareSelection,
    preserveCarePrice,
    priceError,
    healthCare,
    emotion,
    tagsText,
    userId,
    addedImages,
    baseImagePaths,
    removedPaths,
    navigation,
    refresh,
    setFocusedMemoryId,
    updateOneLocal,
    upsertOneLocal,
    bodyReady, sourceReady, walkSource, walkScope, recoveryApplied, recoveryDraft,
    captureCurrent,
  ]);

  const onConfirmSuccess = useCallback(() => {
    const current = captureCurrent();
    if (!current()) return;
    setSuccessModalVisible(false);
    setRewardNotice(null);
    setFocusedMemoryId(petId, memoryId);
    if (navigation.canGoBack()) {
      navigation.goBack();
      return;
    }
    navigation.navigate('RecordDetail', {
      petId,
      memoryId,
      entrySource: route.params.entrySource,
      scheduleReturn: route.params.scheduleReturn,
    });
  }, [
    memoryId,
    navigation,
    petId,
    route.params.entrySource,
    route.params.scheduleReturn,
    setFocusedMemoryId,
    captureCurrent,
  ]);

  const dismissRewardNoticeToday = useCallback(() => {
    const current = captureCurrent();
    dismissRewardNoticeForToday(userId)
      .catch(() => {})
      .finally(() => { if (current()) onConfirmSuccess(); });
  }, [onConfirmSuccess, userId, captureCurrent]);

  // ---------------------------------------------------------
  // 9) guard
  // ---------------------------------------------------------
  if (!record) {
    return (
      <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
        <View style={styles.card}>
          <AppText preset="unifiedTitle">기록을 찾을 수 없어요</AppText>
          <AppText preset="unifiedBody" style={styles.desc}>
            목록으로 돌아가서 새로고침 해주세요.
          </AppText>

          <CtaButton role="neutral" style={styles.ghost} onPress={safeGoBack}>
            <CtaText preset="unifiedMeta" style={styles.ghostText}>
              뒤로
            </CtaText>
          </CtaButton>
        </View>
      </SafeAreaView>
    );
  }

  // ---------------------------------------------------------
  // 10) UI
  // ---------------------------------------------------------
  const fixedSave = !candidateWalk;
  const saveAction = (
    <CtaButton
      role="primary" variant="seasonAccent"
      loading={saving}
      style={[styles.primary, saving && styles.primaryDisabled, fixedSave && recordFormFooterButton]}
      onPress={onSubmit}
      testID="record-edit-submit"
      disabled={!dirty || !title.trim() || saving || !sourceReady || invalidCareSelection || Boolean(priceError)}
      accessibilityLabel={saving ? '기록 수정 중' : '기록 수정 완료'}
      accessibilityHint={
        saving
          ? '기록 수정을 완료할 때까지 잠시 기다려 주세요.'
          : '두 번 탭하면 수정한 기록을 저장합니다.'
      }
      activeOpacity={0.9}
    >
      <CtaText preset="unifiedBody" styleOverridesPreset style={styles.primaryText}>
        변경사항 저장
      </CtaText>
    </CtaButton>
  );

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <SeasonalFormBackground uniform />
      <AppHeaderLayout descriptionHelp="기록 수정 안내"
        balanceHelpTitle={{ start: styles.headerSideSlot.width, end: styles.headerSideSlot.width }}
        subtitle="남겨둔 순간에 이야기를 더해요" style={styles.header}>
        <View style={styles.headerSideSlot}>
          <TouchableOpacity
            activeOpacity={0.88}
            style={styles.backBtn}
            onPress={safeGoBack}
            disabled={saving}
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
          {isHealthEntry ? '건강 기록 수정' : '기록 수정'}
        </AppText>

        <View style={[styles.headerSideSlot, styles.headerSideSlotRight]}>
          {dirty ? <AppText preset="unifiedMeta">수정 중</AppText> : null}
        </View>
      </AppHeaderLayout>

      {walkSource && <AppText preset="unifiedMeta" style={{ paddingHorizontal: 18, paddingVertical: 8 }}>{walkSourceCopy(walkSource)} · 아이·분류·날짜는 변경할 수 없어요.</AppText>}
      {walkSources.isError && <TouchableOpacity onPress={() => { walkSources.refetch().catch(() => undefined); }}><AppText preset="unifiedMeta">산책 연결 정보를 다시 확인</AppText></TouchableOpacity>}
      {recoveryDraft && !recoveryApplied && <TouchableOpacity style={{ minHeight: 48, paddingHorizontal: 18, justifyContent: 'center' }} onPress={() => Alert.alert('이 기기의 초안을 불러올까요?', '저장된 본문을 초안으로 바꿔 수정합니다. 기존 사진은 유지하고 초안의 사진을 추가합니다. 저장 전 내용을 확인해 주세요.', [{ text: '취소', style: 'cancel' }, { text: '불러오기', onPress: () => {
        setTitle(recoveryDraft.fields.title); setContent(recoveryDraft.fields.content); setEmotion(recoveryDraft.fields.emotion); setTagsText(recoveryDraft.fields.tags.join(' ')); setAddedImages([...recoveryDraft.fields.photos]); setDirty(true); setRecoveryApplied(true);
      } }])}><AppText preset="unifiedMeta">이 기기의 내용·사진 초안 불러오기</AppText></TouchableOpacity>}

      {!bodyReady ? (
        <View testID="record-edit-entering" style={[styles.scroll, { alignItems: 'center', justifyContent: 'center' }]}
          accessibilityRole="progressbar" accessibilityLabel="기록 불러오는 중">
          <ActivityIndicator color="#8A94A6" />
        </View>
      ) : <RecordFormActionViewport action={fixedSave ? saveAction : undefined} compactFooter bottomInset={insets.bottom} keyboardVisible={keyboardVisible}>
        {footerOffset => <KeyboardAwareScrollView
        ref={scrollRef}
        bottomOffset={footerOffset || undefined}
        style={[styles.scroll, { marginBottom: fixedSave || keyboardVisible ? 0 : insets.bottom }]}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: fixedSave ? footerOffset : 16 }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="none"
        extraKeyboardSpace={-10}
      >
        <SeasonalFormPanel
          style={[
            styles.card,
            keyboardVisible ? styles.cardKeyboardVisible : null,
          ]}
        >
          <TouchableOpacity
            activeOpacity={0.9}
            style={styles.dateCard}
            onPress={openDateModal}
            testID="record-edit-date"
            disabled={saving || !sourceReady || !!walkSource}
          >
            <RecordFieldGlass />
            <View style={styles.dateLeft}>
            <NuriSemanticIcon family="feather" name="calendar" preserveOriginal size={16} color={C.primary} accessible={false} />
            <AppText
              preset="unifiedLabel"
              style={{ color: occurredAt ? '#0B1220' : '#8A94A6' }}
            >
              {occurredAt ? occurredAtLabel : '날짜를 선택해 주세요'}
            </AppText>
            </View>
            <NuriSemanticIcon family="feather" name="chevron-right" preserveOriginal size={18} color="#000000" accessible={false} />
          </TouchableOpacity>

          <RecordPhotoStrip surfaceVariant="homeGlass" items={previewItems} onAdd={onPickImage} onRemove={onRemoveActiveImage} disabled={saving} />
          {stoppedPhoto && !dirty ? (
            <View testID="record-edit-stopped-photo">
              <AppText preset="unifiedMeta">저장 대기 사진</AppText>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {stoppedPhoto.previews.map((uri, index) => (
                  <Image
                    key={stoppedPhoto.plan.paths[index]}
                    source={{ uri }}
                    accessibilityLabel={`대기 사진 ${index + 1}`}
                    onLoad={() => setLoadedRecoveryPreviews(previous => previous.includes(uri) ? previous : [...previous, uri])}
                    onError={() => setLoadedRecoveryPreviews(previous => previous.filter(item => item !== uri))}
                    style={{ width: 64, height: 64, borderRadius: 8 }}
                  />
                ))}
              </View>
              <TouchableOpacity accessibilityRole="button" disabled={saving || !stoppedPhoto.previews.every(uri => loadedRecoveryPreviews.includes(uri))} onPress={confirmStoppedPhoto} style={{ minHeight: 48, justifyContent: 'center' }}>
                <AppText preset="unifiedMeta">대기 중인 사진 다시 저장</AppText>
              </TouchableOpacity>
            </View>
          ) : null}

          <AppText preset="unifiedLabel" style={styles.label}>
            어떤 기록인가요?
          </AppText>
          <RecordChoiceGrid
            surfaceVariant="homeGlass"
            renderIcon={renderRecordCategoryIcon}
            columns={4}
            options={visibleMainCategories}
            selected={[mainCategoryKey]}
            onSelect={onSelectMainCategory}
            disabled={saving || !sourceReady || !!walkSource}
          />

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

          {mainCategoryKey === 'health' ? (
            <MedicalRecordFields surfaceVariant="homeGlass" value={healthCare} disabled={saving}
              onChange={value => { setDirty(true); setHealthCare(value); }}
              onFocus={() => scrollRef.current?.assureFocusedInputVisible()} />
          ) : null}
          {careCategory ? (
            <RecordCareFields surfaceVariant="homeGlass" category={careCategory} selected={effectiveCareTypes} legacy={legacyCareTypes}
              onChange={values => { setDirty(true); setCareTypes(values); }} disabled={saving} />
          ) : null}
          {isExpenseCategory ? (
            <>
              <AppText preset="unifiedLabel" style={styles.label}>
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
                testID="record-edit-price"
                editable={!saving}
              />
              </View>
              <AppText preset="unifiedMeta" style={styles.helperText}>
                {priceError ?? (priceLabel
                  ? `저장 예정 금액: ${priceLabel}`
                  : '원 단위로 입력해 주세요. 비워 두면 지출 합계에 포함되지 않아요.')}
              </AppText>
            </>
          ) : null}

          <View
            testID="timeline-edit-composer-title-section"
            collapsable={false}
            onLayout={event =>
              handleComposerFieldLayout('title', event.nativeEvent.layout.y)
            }
          >
            <AppText preset="unifiedLabel" style={styles.label}>
              제목
            </AppText>
            <View style={styles.inputSurface}>
            <RecordFieldGlass />
            <AppTextInput
              style={styles.input}
              value={title}
              maxLength={walkSource ? 100 : undefined}
              onChangeText={v => {
                setDirty(true);
                setTitle(v);
              }}
              onFocus={() => handleComposerFocus('title')}
              placeholder="제목"
              placeholderTextColor="#8A94A6"
              editable={!saving}
            />
            </View>
          </View>

          <View
            testID="timeline-edit-composer-body-section"
            collapsable={false}
            onLayout={event =>
              handleComposerFieldLayout('body', event.nativeEvent.layout.y)
            }
          >
            <AppText preset="unifiedLabel" style={styles.label}>
              내용 · 선택
            </AppText>
            <View style={styles.inputSurface}>
            <RecordFieldGlass />
            <AppTextInput
              style={[styles.input, styles.multiline]}
              value={content ?? ''}
              maxLength={walkSource ? 5000 : undefined}
              onChangeText={v => {
                setDirty(true);
                setContent(v);
              }}
              onFocus={() => handleComposerFocus('body')}
              placeholder="내용"
              placeholderTextColor="#8A94A6"
              multiline
              editable={!saving}
            />
            </View>
          </View>

          <AppText preset="unifiedLabel" style={styles.label}>
            태그 · 선택
          </AppText>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="태그 추가"
            testID="record-edit-tags" disabled={saving} onPress={()=>setTagModalVisible(true)} style={styles.tagSelector}>
            <RecordFieldGlass borderRadius={16} />
            {visibleTags.length > 0 ? <View style={styles.selectedTagsWrap}>
              {visibleTags.map(tag=><View key={tag} style={styles.selectedTagChip}><AppText preset="unifiedMeta" color={C.primary}>{tag}</AppText></View>)}
            </View> : <AppText preset="unifiedBody" color={C.muted}>태그를 추가하세요</AppText>}
            <NuriSemanticIcon family="feather" name="chevron-right" preserveOriginal size={18} color={C.muted} accessible={false} />
          </TouchableOpacity>

          <AppText preset="unifiedLabel" style={styles.label}>
            오늘의 기분 · 선택
          </AppText>

          <View style={styles.emotionGrid}>
            {RECORD_EMOTION_OPTIONS.map(em => {
              const active = emotion === em.value;
              return (
                <TouchableOpacity
                  key={em.value}
                  style={[
                    styles.moodChip,
                    active ? styles.moodChipActive : null,
                  ]}
                  onPress={() => {
                    setDirty(true);
                    setEmotion(prev => (prev === em.value ? null : em.value));
                  }}
                  disabled={saving}
                  activeOpacity={0.9}
                >
                  <RecordFieldGlass selected={active} />
                  <TimelineArtwork name={em.value} size={28} />
                  <AppText
                    preset="unifiedMeta"
                    style={[
                      styles.moodText,
                      active ? styles.moodTextActive : null,
                    ]}
                  >
                    {em.label}
                  </AppText>
                </TouchableOpacity>
              );
            })}
          </View>

          {!fixedSave && saveAction}

        </SeasonalFormPanel>
      </KeyboardAwareScrollView>}
      </RecordFormActionViewport>}

      {tagModalVisible && <RecordTagModal visible tagDraft={tagDraft} selectedTags={visibleTags} onClose={()=>setTagModalVisible(false)} onChangeTagDraft={setTagDraft} onSubmitDraftTag={()=>{if(!tagDraft.trim())return;setDirty(true);setTagsText(Array.from(new Set(parseRecordTags([...visibleTags,tagDraft].join(' ')))).join(' '));setTagDraft('');}} onRemoveTag={tag=>{setDirty(true);setTagsText(visibleTags.filter(value=>value!==tag).join(' '));}} />}
      {successModalVisible && <PremiumNoticeModal
        surfaceVariant="menuGlass"
        confirmRole="primary"
        visible
        typographyMode="unified"
        eyebrow="NURI MEMORY"
        iconName="check"
        titleLines={['수정이 완료되었어요']}
        bodyLines={['소중한 추억을 안전하게 업데이트했어요.']}
        confirmLabel="확인"
        accentColor="#6D6AF8"
        onClose={onConfirmSuccess}
      />}

      {rewardNotice !== null && <PremiumRewardModal
        petName={petName}
        roleBasedActions
        visible
        xpAwarded={rewardNotice?.xpAwarded ?? 0}
        totalXp={rewardNotice?.totalXp ?? 0}
        level={rewardNotice?.level ?? 1}
        leveledUp={rewardNotice?.leveledUp ?? false}
        title={
          rewardNotice?.leveledUp
            ? '레벨이 한 단계 올랐어요'
            : '활동 경험치가 쌓였어요'
        }
        message="수정한 기록이 활동·칭호 성장에 반영됐어요."
        accentColor="#6D6AF8"
        onClose={onConfirmSuccess}
        onDismissToday={dismissRewardNoticeToday}
      />}

      {dateModalVisible && <DatePickerModal
        visible
        initialDate={occurredAt || null}
        onCancel={closeDateModal}
        onConfirm={applyDateModal}
      />}
    </SafeAreaView>
  );
}

export default function RecordEditScreen() {
  const owner = useAuthStore(state => state.session?.user.id ?? null);
  const { params } = useRoute<Route>();
  return <RecordEditContent key={`${owner ?? 'guest'}:${params.petId}:${params.memoryId}`} />;
}
