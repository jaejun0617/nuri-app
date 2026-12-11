import { AppHeaderLayout } from '../../components/navigation/AppHeaderLayout';
import { MemoryReader, readerSwipeSubtitle } from '../../components/records/MemoryReader';
import { neighbors, useReadingTrail } from '../../services/records/readingTrail';
import { APP_HEADER } from '../../components/navigation/headerAppearance';
import TimelineArtwork from '../../components/records/TimelineArtwork';
import { useNotificationDestinationRead } from '../../hooks/useNotificationDestinationRead';
import { useOwnerOperation } from '../../hooks/useOwnerOperation';
import { LavenderScreenBackground } from '../../components/common/LavenderScreenBackground';
import { MenuGlassSurface } from '../../components/common/MenuGlassSurface';
import { TIMELINE_DESIGN as C } from '../../theme/timelineDesign';
import CtaButton, { CtaText } from '../../components/records/TimelineButton';
import { getRecordCareLabel } from '../../services/records/metadata';
// 파일: src/screens/Records/RecordDetailScreen.tsx
// 역할:
// - 선택한 추억 1개를 집중해서 보여주는 상세 화면
// - 다중 이미지 캐러셀, 수정/삭제 액션, fallback fetch를 담당
// - 타임라인 목록과 상세 화면의 역할을 분리해 렌더 비용을 줄임

import React, {
  memo,
  useCallback,

  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  type LayoutChangeEvent,
  Modal,
  Pressable,
  Platform,
  ScrollView,
  Switch,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { NuriAlert as Alert } from '../../app/ui/NuriAlert';

import type {
  CompositeNavigationProp,
  RouteProp,
} from '@react-navigation/native';
import {
  useNavigation,
  useRoute,
} from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import Feather from '../../components/icons/NuriFeatherIcon';
import { type NuriIconName } from '../../components/icons/NuriIcon';
import NuriSemanticIcon from '../../components/icons/NuriSemanticIcon';

import AppText from '../../app/ui/AppText';
import TimelineDeleteDialog from '../../components/records/TimelineDeleteDialog';
import { useEntryAwareBackAction } from '../../hooks/useEntryAwareBackAction';
import OptimizedImage from '../../components/images/OptimizedImage';
import type { RootStackParamList } from '../../navigation/RootNavigator';
import type { TimelineStackParamList } from '../../navigation/TimelineStackNavigator';
import { getBrandedErrorMeta } from '../../services/app/errors';
import {
  getRecordDisplayYmd,
} from '../../services/records/date';
import { getMemoryImageRefs } from '../../services/records/imageSources';
import { getMemoryCategoryChipLabel } from '../../services/memories/categoryMeta';
import { formatMemoryDetailDate } from '../../services/records/detail';
import { formatRecordPriceLabel } from '../../services/records/form';
import type { MemoryRecord } from '../../services/supabase/memories';
import {
  deleteMemoryWithFile,
  fetchMemoryById,
} from '../../services/supabase/memories';
import { getMemoryImageSignedUrlsCached } from '../../services/supabase/storageMemories';
import { removeTimelineWalkActivity } from '../../services/activity/timelineActivity';
import { useWalkScope, useWalkSources } from '../../hooks/useWalkProduct';
import { walkSourceCopy } from '../../services/walk/product/presentation';
import { invalidateWalkProduct } from '../../services/walk/product/invalidation';
import { walkRequest } from '../../services/walk/product/requests';
import { walkRecordRepository } from '../../services/walk/server/supabaseWalkRecordRepository';
import { canonicalWalkMemory } from '../../services/walk/product/presentation';
import { usePetStore } from '../../store/petStore';
import { isMemorialPet } from '../../services/pets/memorial';
import { useRecordStore } from '../../store/recordStore';
import { openMoreDrawer } from '../../store/uiStore';
import { styles } from './RecordDetailScreen.styles';
import { manageRemembranceRecord } from '../../services/activity/titleVaultV2';
import { useAuthStore } from '../../store/authStore';
import { appQueryClient } from '../../services/query/appQueryClient';

type TimelineNav = CompositeNavigationProp<
  NativeStackNavigationProp<TimelineStackParamList, 'RecordDetail'>,
  NativeStackNavigationProp<RootStackParamList, 'AppTabs'>
>;
type Route = RouteProp<TimelineStackParamList, 'RecordDetail'>;
type PreviewImageSource = {
  key: string;
  uri: string;
};

const DETAIL_IMAGE_HYDRATION_DELAY_MS = 140;
const DETAIL_EAGER_IMAGE_COUNT = 4;
function toPreviewImageSources(
  imagePaths: ReturnType<typeof getMemoryImageRefs>,
  urls: Array<string | null>,
  itemId: string,
) {
  return urls.flatMap((url, index) => {
    const uri = `${url ?? ''}`.trim();
    if (!uri) return [];
    return [
      {
        key: imagePaths[index]?.key ?? `${itemId}:${index}:${uri}`,
        uri,
      },
    ];
  });
}

const EMOTION_META: Record<
  string,
  {
    icon: NuriIconName;
    label: string;
  }
> = {
  happy: { icon: 'smile', label: '행복해요' },
  calm: { icon: 'calm', label: '평온해요' },
  excited: { icon: 'excited', label: '신나요' },
  neutral: { icon: 'neutral', label: '무난해요' },
  sad: { icon: 'sad', label: '아쉬워요' },
  anxious: { icon: 'anxious', label: '걱정돼요' },
  angry: { icon: 'angry', label: '예민해요' },
  tired: { icon: 'tired', label: '피곤해요' },
};

const FeedPostCard = memo(function FeedPostCardView({
  item,
  petName,
  petAvatarUrl,
  healthReport,
}: {
  item: MemoryRecord;
  petName: string;
  petAvatarUrl: string | null;
  healthReport: boolean;
}) {
  const [previewImageSources, setPreviewImageSources] = useState<
    PreviewImageSource[]
  >([]);
  const [imageIndex, setImageIndex] = useState(0);
  const [carouselWidth, setCarouselWidth] = useState(0);
  const [imagesResolved, setImagesResolved] = useState(false);
  const [imageRetry, setImageRetry] = useState(0);
  const [imageRatios, setImageRatios] = useState<Record<string, number>>({});
  const [expandedImage, setExpandedImage] = useState<string | null>(null);
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const moodMeta = item.emotion ? EMOTION_META[item.emotion] : null;
  const imagePaths = useMemo(() => {
    return getMemoryImageRefs(item);
  }, [item]);

  useEffect(() => {
    let active = true;
    for (const source of previewImageSources) {
      Image.getSize(
        source.uri,
        (width, height) => {
          if (active && width > 0 && height > 0) {
            setImageRatios(current => ({
              ...current,
              [source.key]: width / height,
            }));
          }
        },
        () => {
          /* A failed metadata read keeps contain mode; it never crops the image. */
        },
      );
    }
    return () => {
      active = false;
    };
  }, [previewImageSources]);

  useEffect(() => {
    let mounted = true;
    let delayTimer: ReturnType<typeof setTimeout> | null = null;
    let frameId: number | null = null;
    setPreviewImageSources([]);
    setImagesResolved(imagePaths.length === 0);

    async function hydratePrimaryFirstImage() {
      if (imagePaths.length === 0) {
        if (mounted) setPreviewImageSources([]);
        return;
      }

      const firstImage = imagePaths[0];
      const firstUrls = await getMemoryImageSignedUrlsCached(
        firstImage ? [firstImage.value] : [],
      );
      if (!mounted) return;

      setPreviewImageSources(
        toPreviewImageSources(imagePaths, firstUrls, item.id),
      );

      if (imagePaths.length <= 1) {
        setImagesResolved(true);
        return;
      }

      frameId = requestAnimationFrame(() => {
        const eagerRefs = imagePaths
          .slice(1, DETAIL_EAGER_IMAGE_COUNT)
          .map(image => image.value);
        getMemoryImageSignedUrlsCached(eagerRefs)
          .then(urls => {
            if (!mounted) return;
            const merged = toPreviewImageSources(
              imagePaths.slice(0, DETAIL_EAGER_IMAGE_COUNT),
              [firstUrls[0] ?? null, ...urls],
              item.id,
            );
            setPreviewImageSources(merged);

            if (imagePaths.length <= DETAIL_EAGER_IMAGE_COUNT) {
              setImagesResolved(true);
              return;
            }

            delayTimer = setTimeout(() => {
              getMemoryImageSignedUrlsCached(
                imagePaths.map(image => image.value),
              )
                .then(allUrls => {
                  if (!mounted) return;
                  setPreviewImageSources(
                    toPreviewImageSources(imagePaths, allUrls, item.id),
                  );
                })
                .catch(() => null)
                .finally(() => {
                  if (mounted) setImagesResolved(true);
                });
            }, DETAIL_IMAGE_HYDRATION_DELAY_MS);
          })
          .catch(() => {
            if (mounted) {
              setPreviewImageSources(prev => (prev.length > 0 ? prev : []));
              setImagesResolved(true);
            }
          });
      });
    }

    hydratePrimaryFirstImage().catch(() => {
      if (mounted) {
        setPreviewImageSources([]);
        setImagesResolved(true);
      }
    });

    return () => {
      mounted = false;
      if (delayTimer) clearTimeout(delayTimer);
      if (frameId !== null) cancelAnimationFrame(frameId);
    };
  }, [imagePaths, imageRetry, item.id]);

  useEffect(() => {
    if (imageIndex < imagePaths.length) return;
    setImageIndex(0);
  }, [imageIndex, imagePaths.length]);

  const displayDate = useMemo(() => formatMemoryDetailDate(item), [item]);

  const avatarFallback = useMemo(
    () => petName.trim().charAt(0) || 'N',
    [petName],
  );
  const contentText = useMemo(() => item.content?.trim() || '', [item.content]);
  const priceText = useMemo(
    () => formatRecordPriceLabel(item.price),
    [item.price],
  );
  const slideWidth = Math.max(carouselWidth || window.width, 1);

  const onImageViewportLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const nextWidth = Math.round(event.nativeEvent.layout.width);
      if (!nextWidth || nextWidth === carouselWidth) return;
      setCarouselWidth(nextWidth);
    },
    [carouselWidth],
  );

  const onMomentumEnd = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const width = event.nativeEvent.layoutMeasurement.width || slideWidth;
      if (!width) return;
      const nextIndex = Math.round(event.nativeEvent.contentOffset.x / width);
      setImageIndex(nextIndex);
    },
    [slideWidth],
  );

  const activeRatio = imageRatios[imagePaths[imageIndex]?.key ?? ''] ?? 1.55;
  const photoHeight = Math.min(slideWidth / activeRatio, window.height * 0.7);
  const renderPreviewImage = useCallback(
    ({ item: previewImage }: { item: PreviewImageSource }) => (
      <View
        style={[
          styles.postImageSlide,
          { width: slideWidth, height: photoHeight },
        ]}
      >
        {previewImage.uri ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`사진 ${imageIndex + 1} 크게 보기`}
            onPress={() => setExpandedImage(previewImage.uri)}
            style={styles.fullPhoto}
          >
            <OptimizedImage
              uri={previewImage.uri}
              style={styles.postImage}
              resizeMode="contain"
              priority="high"
            />
          </Pressable>
        ) : (
          <View style={styles.postImageFallback}>
            {imagesResolved ? (
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="사진 다시 불러오기"
                style={styles.imageRetry}
                onPress={() => setImageRetry(current => current + 1)}
              >
                <AppText preset="unifiedMeta">사진 다시 불러오기</AppText>
              </TouchableOpacity>
            ) : (
              <ActivityIndicator accessibilityLabel="사진 불러오는 중" />
            )}
          </View>
        )}
      </View>
    ),
    [imageIndex, imagesResolved, photoHeight, slideWidth],
  );

  const moodAndTags = moodMeta || item.tags.length ? (
    <>
      {moodMeta ? (
        <View style={styles.postMoodRow}>
          <TimelineArtwork name={item.emotion??'neutral'} size={20} />
          <AppText preset="unifiedMeta" style={styles.postMoodLabel}>
            {moodMeta.label}
          </AppText>
        </View>
      ) : null}

      {item.tags.length ? (
        <View style={styles.tags}>
          {Array.from(new Set(item.tags)).map(tag => (
            <View key={tag} style={styles.tagChip}>
              <AppText
                preset="unifiedMeta"
                styleOverridesPreset
                style={styles.tagText}
              >
                {tag.startsWith('#') ? tag : `#${tag}`}
              </AppText>
            </View>
          ))}
        </View>
      ) : null}
    </>
  ) : null;

  const photos = imagePaths.length > 0 ? (
    <View
      testID="memory-detail-photo-viewport"
      style={[styles.postImageViewport, { height: photoHeight }]}
      onLayout={onImageViewportLayout}
    >
      <FlatList
        data={imagePaths.map(image => ({
          key: image.key,
          uri:
            previewImageSources.find(source => source.key === image.key)
              ?.uri ?? '',
        }))}
        horizontal
        pagingEnabled
        keyExtractor={previewImage => previewImage.key}
        renderItem={renderPreviewImage}
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onMomentumEnd}
        removeClippedSubviews={false}
        extraData={{ imagesResolved, photoHeight }}
      />
      {imagePaths.length > 1 ? (
        <View style={styles.postImagePager}>
          <AppText preset="unifiedMeta" style={styles.postImagePagerText}>
            {Math.min(imageIndex + 1, imagePaths.length)} /{' '}
            {imagePaths.length}
          </AppText>
        </View>
      ) : null}
      {imagePaths.length > 1 ? (
        <View style={styles.imageDots} pointerEvents="none">
          {imagePaths.map((image, index) => (
            <View
              key={image.key}
              style={[
                styles.imageDot,
                {
                  backgroundColor:
                    index === imageIndex
                      ? '#FFFFFF'
                      : 'rgba(255,255,255,0.45)',
                },
              ]}
            />
          ))}
        </View>
      ) : null}
    </View>
  ) : null;

  return (
    <View style={styles.article}>
      {healthReport ? photos : null}

      <View
        testID="memory-detail-post-glass"
        style={[styles.postGlass, !healthReport && styles.fullArticle, healthReport && imagePaths.length > 0 && styles.postGlassAfterPhoto]}
      >
        <MenuGlassSurface radius={8} />
        <View style={styles.postHeader}>
          <View style={styles.postHeaderLeft}>
            {petAvatarUrl ? (
              <OptimizedImage
                uri={petAvatarUrl}
                style={styles.postAvatar}
                resizeMode="cover"
                priority="low"
              />
            ) : (
              <View style={[styles.postAvatar, styles.postAvatarFallback]}>
                <AppText
                  preset="unifiedMeta"
                  style={styles.postAvatarFallbackText}
                >
                  {avatarFallback}
                </AppText>
              </View>
            )}

            <View style={styles.postHeaderTextWrap}>
              <View style={styles.petNameRow}>
                <AppText
                  preset="unifiedBody"
                  styleOverridesPreset
                  style={styles.postPetName}
                >
                  {petName}
                </AppText>
                <View
                  style={[
                    styles.categoryChip,
                    { backgroundColor: C.selected },
                  ]}
                >
                  <AppText
                    preset="unifiedMeta"
                    styleOverridesPreset
                    style={[
                      styles.categoryText,
                      { color: C.primary },
                    ]}
                  >
                    {getMemoryCategoryChipLabel(item)}
                  </AppText>
                </View>
              </View>
              <AppText preset="unifiedMeta" style={styles.postMetaLine}>
                {displayDate}
              </AppText>
            </View>
          </View>
        </View>
        <View style={styles.postBody}>
          <AppText
            preset="unifiedBody"
            styleOverridesPreset
            style={styles.postTitleText}
          >
            {item.title.trim()}
          </AppText>
          {!healthReport ? photos : null}

          {contentText ? (
            <AppText
              preset="unifiedBody"
              styleOverridesPreset
              style={styles.postContentText}
            >
              {contentText}
            </AppText>
          ) : null}

          {item.metadata?.grooming?.careTypes.length || (priceText && (item.subCategory==='grooming'||item.subCategory==='bathing')) ? (
            <View testID="memory-detail-care-card" style={{padding:16,borderRadius:14,borderWidth:1,borderColor:'rgba(255,255,255,0.78)',backgroundColor:'transparent',gap:12}}>
              <AppText preset="unifiedLabel" style={{color:C.ink}}>관리 항목</AppText>
              <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>
                {item.metadata?.grooming?.careTypes.map(code=><View key={code} style={{backgroundColor:C.selected,borderRadius:20,paddingHorizontal:14,paddingVertical:8}}><AppText preset="unifiedMeta" style={{color:C.primary}}>{getRecordCareLabel(code,item.subCategory==='bathing'?'bathing':'grooming')}</AppText></View>)}
              </View>
              {priceText && <View style={{borderTopWidth:1,borderColor:C.border,paddingTop:12,gap:6}}><View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:12}}><AppText preset="unifiedMeta" style={{color:C.muted}}>{item.subCategory==='bathing'?'목욕·위생 비용':'미용 비용'}</AppText><AppText preset="unifiedTitle" style={{color:C.ink}}>{priceText}</AppText></View><AppText preset="unifiedMeta" style={{color:C.muted,textAlign:'right'}}>기록한 달의 지출에 함께 반영돼요.</AppText></View>}
            </View>
          ) : null}
          {priceText && item.subCategory!=='grooming' && item.subCategory!=='bathing' ? (
            <AppText preset="unifiedMeta" style={styles.postTagsText}>
              {item.category === 'health' || item.subCategory === 'hospital' ? '병원·건강 비용' : item.subCategory === 'grooming' ? '미용 비용' : item.subCategory === 'bathing' ? '목욕·위생 비용' : '구매 가격'} {priceText}
            </AppText>
          ) : null}
          {healthReport ? moodAndTags : null}

          {item.category === 'health' && item.metadata?.health?.care ? (
            <View style={{ gap: 8, marginTop: 16 }}>
              {[
                ['병원', item.metadata.health.care.hospitalName],
                ['진단·진료', item.metadata.health.care.diagnosis],
                ['약·복약', item.metadata.health.care.medication],
              ].filter(([, value]) => Boolean(value)).map(([label, value]) => (
                <AppText key={label} preset="unifiedBody" style={styles.postTagsText}>{label} · {value}</AppText>
              ))}
            </View>
          ) : null}
        </View>
        {!healthReport && moodAndTags ? (
          <View testID="memory-detail-footer" style={styles.articleFooter}>
            {moodMeta ? (
              <AppText preset="unifiedLabel" style={styles.footerHeading}>오늘 어땠나요?</AppText>
            ) : null}
            {moodAndTags}
          </View>
        ) : null}
      </View>
      <Modal
        visible={expandedImage !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setExpandedImage(null)}
      >
        <View style={styles.photoOverlay}>
          {expandedImage ? (
            <OptimizedImage
              uri={expandedImage}
              style={styles.fullPhoto}
              resizeMode="contain"
              priority="high"
            />
          ) : null}
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="확대 사진 닫기"
            style={[styles.photoClose, { top: insets.top + 12 }]}
            onPress={() => setExpandedImage(null)}
          >
            <NuriSemanticIcon
              family="feather"
              name="x"
              preserveOriginal
              size={24}
              color="#FFFFFF"
            />
          </TouchableOpacity>
        </View>
      </Modal>
    </View>
  );
});

function DetailHeader({
  topInset,
  subtitle,
  healthDetail,
  accent,
  onBack,
  onMore,
}: {
  topInset: number;
  subtitle: string;
  healthDetail: boolean;
  accent: string;
  onBack: () => void;
  onMore?: () => void;
}) {
  return (
    <AppHeaderLayout subtitle={subtitle}
      descriptionHelp={healthDetail || subtitle !== readerSwipeSubtitle ? (healthDetail ? '건강 기록 안내' : '추억 상세 안내') : undefined}
      balanceHelpTitle={{ start: styles.headerSideSlot.width, end: styles.headerSideSlot.width }}
      style={[styles.headerLink, { paddingTop: Math.max(topInset + 4, 12) }]}
    >
      <View style={styles.headerSideSlot}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="추억 상세 뒤로가기"
          activeOpacity={0.88}
          style={styles.backButton}
          onPress={onBack}
        >
          <Feather name="chevron-left" size={APP_HEADER.backIconSize} color="#102033" />
        </TouchableOpacity>
      </View>
      <AppText styleOverridesPreset preset="unifiedTitle" style={[styles.headerLinkText, APP_HEADER.title]}>
        {healthDetail ? '건강 기록 상세' : '추억 상세'}
      </AppText>
      <View style={[styles.headerSideSlot, styles.headerSideSlotRight]}>
        {onMore ? (
          <TouchableOpacity
            testID="memory-detail-more"
            accessibilityRole="button"
            accessibilityLabel="추억 더보기"
            activeOpacity={0.88}
            style={styles.postMoreBtn}
            onPress={onMore}
          >
            <NuriSemanticIcon
              family="feather"
              name="more-horizontal"
              size={APP_HEADER.actionIconSize}
              color={accent}
              preserveOriginal
            />
          </TouchableOpacity>
        ) : null}
      </View>
    </AppHeaderLayout>
  );
}

export default function RecordDetailScreen() {
  const insets = useSafeAreaInsets();

  const seasonColors = { statsValue: C.primary, selectedCategory: C.primary };
  const navigation = useNavigation<TimelineNav>();
  const route = useRoute<Route>();
  const petId = route.params?.petId?.trim() || null;
  const memoryId = route.params?.memoryId?.trim() || null;
  const returnToGallery = route.params?.entrySource === 'record-gallery';
  const titleOwnerId = useAuthStore(state => state.session?.user.id ?? null);

  const record = useRecordStore(s => s.selectRecordById(memoryId));
  const removeOneLocal = useRecordStore(s => s.removeOneLocal);
  const refresh = useRecordStore(s => s.refresh);
  const upsertOneLocal = useRecordStore(s => s.upsertOneLocal);
  const pets = usePetStore(s => s.pets);

  const trail = useReadingTrail(s => s.current);
  const browsing = !!trail && !!route.params?.readingTrail && trail.key === route.params.readingTrail &&
    trail.pet === petId && trail.owner === titleOwnerId && trail.ids.includes(memoryId ?? '');
  const adjacent = neighbors(browsing && trail ? trail.ids : [], memoryId);
  const canBrowse = Platform.OS === 'android' && browsing && !!(adjacent.next || adjacent.previous);
  const [zoomed, setZoomed] = useState(false);
  const movedFrom = useRef<string | null>(null);
  useEffect(() => { movedFrom.current = null; setZoomed(false); }, [memoryId]);
  const arrival = useRef<{id: string; direction: 'previous' | 'next'} | null>(null);
  const move = async (direction: 'previous' | 'next') => {
    const id = adjacent[direction];
    if (!canBrowse || !id || zoomed || movedFrom.current === memoryId || !navigation.isFocused()) return;
    movedFrom.current = memoryId;
    const current = captureCurrent();
    try {
      let target = useRecordStore.getState().selectRecordById(id);
      if (!target) {
        target = await fetchMemoryById(id);
        if (!current() || !navigation.isFocused() || target.petId !== petId || target.id !== id) return;
        upsertOneLocal(target.petId, target);
      }
      if (!current() || !navigation.isFocused() || target.petId !== petId ||
        useReadingTrail.getState().current?.key !== trail?.key) return;
      arrival.current = {id, direction};
      navigation.setParams({ memoryId: id });
    } catch {
      if (current() && navigation.isFocused()) Alert.alert('글을 열지 못했어요', '현재 글에서 다시 시도해 주세요.');
    } finally {
      if (arrival.current?.id !== id && movedFrom.current === memoryId) movedFrom.current = null;
    }
  };

  const resolvedPetId = record?.petId?.trim() || petId;
  const captureCurrent = useOwnerOperation(`${titleOwnerId ?? 'guest'}:${resolvedPetId ?? 'none'}:${memoryId ?? 'none'}`);
  const walkScope = useWalkScope(resolvedPetId);
  const isWalkRecord = record?.category === 'walk';
  const walkSources = useWalkSources(resolvedPetId, isWalkRecord && memoryId ? [memoryId] : [], isWalkRecord);
  const walkSource = isWalkRecord ? walkSources.data?.find(s => s.memoryId === memoryId) : undefined;
  const selectedPet = useMemo(
    () => pets.find(item => item.id === resolvedPetId) ?? null,
    [pets, resolvedPetId],
  );
  const showRemembrance = isMemorialPet(selectedPet?.deathDate);
  const petName = useMemo(
    () => selectedPet?.name?.trim() || '반려동물',
    [selectedPet?.name],
  );
  const petAvatarUrl = useMemo(
    () => selectedPet?.avatarUrl?.trim() || null,
    [selectedPet?.avatarUrl],
  );
  const [hydratingMissingRecord, setHydratingMissingRecord] = useState(() =>
    Boolean(petId && memoryId && !record),
  );
  const [hydrateErrorMessage, setHydrateErrorMessage] = useState<string | null>(
    null,
  );
  const [hydrateAttempt, setHydrateAttempt] = useState(0);
  useNotificationDestinationRead(route.params.notificationOpen,
    Boolean(record?.id === memoryId && record?.petId === petId && !hydratingMissingRecord && !hydrateErrorMessage));

  const isRecordMissingError = useCallback((error: unknown) => {
    if (!error || typeof error !== 'object') return false;
    const message = 'message' in error ? String(error.message ?? '') : '';
    const code = 'code' in error ? String(error.code ?? '') : '';
    const details = 'details' in error ? String(error.details ?? '') : '';
    const joined = `${code} ${message} ${details}`.toLowerCase();
    return (
      joined.includes('pgrst116') ||
      joined.includes('json object requested') ||
      joined.includes('0 rows')
    );
  }, []);

  useEffect(() => {
    let mounted = true;

    async function hydrateMissingRecord() {
      if (mounted) setHydrateErrorMessage(null);
      if (!memoryId) {
        if (mounted) setHydratingMissingRecord(false);
        return;
      }
      if (record) {
        if (mounted) setHydratingMissingRecord(false);
        return;
      }
      try {
        const fetched = await fetchMemoryById(memoryId);
        if (!mounted) return;
        upsertOneLocal(fetched.petId, fetched);
      } catch (error) {
        if (!mounted) return;
        if (!isRecordMissingError(error)) {
          const { message } = getBrandedErrorMeta(error, 'generic');
          setHydrateErrorMessage(message);
        }
      } finally {
        if (mounted) setHydratingMissingRecord(false);
      }
    }

    hydrateMissingRecord();
    return () => {
      mounted = false;
    };
  }, [hydrateAttempt, isRecordMissingError, memoryId, record, upsertOneLocal]);

  const [deleting, setDeleting] = useState(false);
  const interruptedWalkDelete = useRef<{ memoryId: string; petId: string; clientSessionId: string } | null>(null);
  useEffect(() => {
    if (!isWalkRecord) return;
    setDeleting(false);
    const pending = interruptedWalkDelete.current;
    if (!walkScope || !pending || pending.memoryId !== memoryId || pending.petId !== resolvedPetId) return;
    const controller = new AbortController();
    walkRequest(walkScope, () => walkRecordRepository.get(pending.clientSessionId, pending.petId), controller.signal)
      .then(async canonical => {
        if (!walkScope.current() || controller.signal.aborted) return;
        if (canonical.memory) upsertOneLocal(pending.petId, canonicalWalkMemory(canonical.memory));
        else if (canonical.recordState === 'RECORD_DELETED') {
          await walkRequest(walkScope, () => removeTimelineWalkActivity({ petId: pending.petId, memoryId: pending.memoryId, category: 'walk' }), controller.signal);
          if (!walkScope.current() || controller.signal.aborted) return;
          removeOneLocal(pending.petId, pending.memoryId);
          invalidateWalkProduct(walkScope, 'MEMORY_DELETE');
          setDeleteModalVisible(false);
          if (route.params.notificationOpen || returnToGallery) navigation.goBack();
          else navigation.navigate('TimelineMain', { petId: pending.petId, mainCategory: 'all' });
        }
        if (walkScope.current()) interruptedWalkDelete.current = null;
      }).catch(() => undefined);
    return () => controller.abort();
  }, [walkScope, isWalkRecord, memoryId, resolvedPetId, upsertOneLocal, removeOneLocal, navigation, route.params.notificationOpen, returnToGallery]);
  const [deleteModalVisible, setDeleteModalVisible] = useState(false);
  const [actionMenuVisible, setActionMenuVisible] = useState(false);
  const [remembrance, setRemembrance] = useState<{
    owner: string; memory: string; included: boolean | null; error: boolean;
  } | null>(null);
  const [remembranceRetry, setRemembranceRetry] = useState(0);
  const [savingRemembrance, setSavingRemembrance] = useState(false);
  const remembranceWrite = useRef(false);
  const remembranceReads = useRef(0);
  const remembranceScope = useRef({ owner: titleOwnerId, memory: memoryId, mounted: true });
  remembranceScope.current.owner = titleOwnerId;
  remembranceScope.current.memory = memoryId;
  useEffect(() => {
    const scope = remembranceScope.current;
    scope.mounted = true;
    return () => { scope.mounted = false; };
  }, []);
  useEffect(() => {
    setSavingRemembrance(false);
  }, [titleOwnerId, memoryId]);
  useEffect(() => {
    if (!showRemembrance || !actionMenuVisible || !memoryId || !titleOwnerId) return;
    let cancelled = false;
    const request = ++remembranceReads.current;
    setRemembrance({ owner: titleOwnerId, memory: memoryId, included: null, error: false });
    manageRemembranceRecord(memoryId, null).then(included => {
      if (!cancelled && request === remembranceReads.current) setRemembrance({ owner: titleOwnerId, memory: memoryId, included, error: false });
    }).catch(() => {
      if (!cancelled && request === remembranceReads.current) setRemembrance({ owner: titleOwnerId, memory: memoryId, included: null, error: true });
    });
    return () => { cancelled = true; };
  }, [showRemembrance, actionMenuVisible, memoryId, titleOwnerId, remembranceRetry]);
  const currentRemembrance = remembrance?.owner === titleOwnerId && remembrance?.memory === memoryId ? remembrance : null;
  const changeRemembrance = async (included: boolean) => {
    if (!showRemembrance || !memoryId || !titleOwnerId || currentRemembrance?.included === null || !currentRemembrance || remembranceWrite.current || deleting) return;
    const owner = titleOwnerId, memory = memoryId;
    const current = () => remembranceScope.current.mounted && remembranceScope.current.owner === owner &&
      remembranceScope.current.memory === memory && useAuthStore.getState().session?.user.id === owner;
    remembranceWrite.current = true;
    remembranceReads.current++;
    setSavingRemembrance(true);
    try {
      const canonical = await manageRemembranceRecord(memory, included);
      if (current()) {
        setRemembrance({ owner, memory, included: canonical, error: false });
        appQueryClient.setQueryData<number>(['walk', owner, 'activity-revision'], value => (value ?? 0) + 1);
      }
    } catch {
      if (current()) setRemembrance({ owner, memory, included: null, error: true });
    } finally {
      remembranceWrite.current = false;
      if (current()) setSavingRemembrance(false);
    }
  };
  const openActionMenu = useCallback(() => {
    setActionMenuVisible(true);
  }, []);

  const closeActionMenu = useCallback(() => {
    setActionMenuVisible(false);
  }, []);
  const hideActionMenu = useCallback(() => {
    setActionMenuVisible(false);
  }, []);

  const onPressEdit = useCallback(() => {
    if (!resolvedPetId || !record) return;
    closeActionMenu();
    navigation.navigate('RecordEdit', {
      petId: resolvedPetId,
      memoryId: record.id,
      entrySource: route.params?.entrySource,
      scheduleReturn: route.params?.scheduleReturn,
    });
  }, [
    closeActionMenu,
    navigation,
    record,
    resolvedPetId,
    route.params?.entrySource,
    route.params?.scheduleReturn,
  ]);

  const navigateToHealthReport = useCallback(() => {
    if (!resolvedPetId) return;
    const parent = navigation.getParent<NativeStackNavigationProp<RootStackParamList>>();
    const state = parent?.getState();
    if (
      state?.routes[state.index]?.name === 'HealthTimeline' &&
      state.routes[state.index - 1]?.name === 'HealthReport'
    ) {
      // Pop only the detail stack so the report's date, tab and scroll remain intact.
      // Reconcile any child edits/deletion in the still-mounted report, not a replacement scene.
      appQueryClient.invalidateQueries({ queryKey: ['health-report', 'month', resolvedPetId] });
      parent.goBack();
      return;
    }
    navigation.navigate('HealthReport', {
      petId: resolvedPetId,
      initialTab: 'records',
      focusYmd: record ? getRecordDisplayYmd(record) ?? undefined : undefined,
      entrySource: 'more',
    });
  }, [navigation, record, resolvedPetId]);

  const onPressBack = useEntryAwareBackAction({
    entrySource: route.params?.scheduleReturn
      ? undefined
      : route.params?.entrySource,
    onHome: () => {
      navigation.navigate('AppTabs', { screen: 'HomeTab' });
    },
    onHealthReport: navigateToHealthReport,
    onMore: () => {
      navigation.navigate('AppTabs', { screen: 'HomeTab' });
      openMoreDrawer();
    },
    onFallback: () => {
      if (route.params?.scheduleReturn) {
        navigation.popTo('ScheduleDetail', route.params.scheduleReturn);
        return;
      }
      if (navigation.canGoBack()) {
        navigation.goBack();
        return;
      }
      navigation.navigate('TimelineMain');
    },
  });

  const onPressDelete = useCallback(() => {
    if (!resolvedPetId || !record) return;
    hideActionMenu();
    setDeleteModalVisible(true);
  }, [hideActionMenu, record, resolvedPetId]);

  const isHealthDetail = route.params?.entrySource === 'health_report';

  const onConfirmDelete = useCallback(async () => {
    if (!resolvedPetId || !record || deleting) return;
    if (isWalkRecord && !walkScope?.current()) return;
    const current = captureCurrent();
    if (!current()) return;
    const scoped = <T,>(operation: () => Promise<T>) => isWalkRecord && walkScope ? walkRequest(walkScope, operation) : operation();

    try {
      setDeleting(true);
      if (walkSource) interruptedWalkDelete.current = { memoryId: record.id, petId: resolvedPetId, clientSessionId: walkSource.clientSessionId };
      await scoped(() => deleteMemoryWithFile({
        memoryId: record.id,
        imagePath: record.imagePath,
        imagePaths: record.imagePaths,
      }));
      if (!current()) return;
      await scoped(() => removeTimelineWalkActivity({
        petId: resolvedPetId,
        memoryId: record.id,
        category: record.category,
      }));
      if (!current()) return;

      removeOneLocal(resolvedPetId, record.id);
      interruptedWalkDelete.current = null;
      if (isWalkRecord && walkScope?.current()) invalidateWalkProduct(walkScope, 'MEMORY_DELETE');
      setDeleteModalVisible(false);

      if (route.params?.scheduleReturn) {
        navigation.popTo('ScheduleDetail', route.params.scheduleReturn);
      } else if (route.params?.entrySource === 'health_report') {
        navigateToHealthReport();
      } else if (route.params.notificationOpen || returnToGallery) {
        navigation.goBack();
      } else {
        navigation.navigate('TimelineMain', {
          petId: resolvedPetId,
          mainCategory: 'all',
        });
      }
      refresh(resolvedPetId).catch(() => {});
    } catch (error: unknown) {
      if (!current()) return;
      if (isWalkRecord && !walkScope?.current()) return;
      const { title, message } = getBrandedErrorMeta(error, 'record-delete');
      Alert.alert(title, message);
    } finally {
      if (current() && (!isWalkRecord || walkScope?.current())) setDeleting(false);
    }
  }, [
    captureCurrent,
    deleting,
    navigation,
    record,
    refresh,
    removeOneLocal,
    resolvedPetId,
    route.params?.entrySource,
    route.params?.scheduleReturn,
    route.params.notificationOpen,
    returnToGallery,
    navigateToHealthReport,
    walkScope,
    isWalkRecord,
    walkSource,
  ]);

  const retryHydrateRecord = useCallback(() => {
    setHydrateErrorMessage(null);
    setHydratingMissingRecord(true);
    setHydrateAttempt(current => current + 1);
  }, []);

  const detailHeader = (
    <DetailHeader
      topInset={insets.top}
      subtitle={record && canBrowse ? readerSwipeSubtitle : '아이와 함께 남긴 순간을 돌아봐요'}
      healthDetail={isHealthDetail}
      accent={seasonColors.selectedCategory}
      onBack={onPressBack}
      onMore={record ? openActionMenu : undefined}
    />
  );

  if (!record && hydratingMissingRecord) {
    return (
      <View style={styles.screen}>
        {detailHeader}

        <View style={styles.empty}>
          <ActivityIndicator size="small" />
          <AppText preset="unifiedBody" style={styles.emptyDesc}>
            기록을 불러오는 중이에요.
          </AppText>
        </View>
      </View>
    );
  }

  if (!record) {
    if (hydrateErrorMessage) {
      return (
        <View style={styles.screen}>
          {detailHeader}

          <View style={styles.empty}>
            <AppText
              typographyRole="celebration"
              preset="unifiedTitle"
              style={styles.emptyTitle}
            >
              기록을 불러오지 못했어요
            </AppText>
            <AppText preset="unifiedBody" style={styles.emptyDesc}>
              {hydrateErrorMessage}
            </AppText>
            <CtaButton
              role="primary"
              activeOpacity={0.9}
              style={styles.modalPrimaryBtn}
              onPress={retryHydrateRecord}
            >
              <CtaText preset="unifiedBody" style={styles.modalPrimaryBtnText}>
                다시 시도
              </CtaText>
            </CtaButton>
          </View>
        </View>
      );
    }

    return (
      <View style={styles.screen}>
        {detailHeader}

        <View style={styles.empty}>
          <AppText
            typographyRole="celebration"
            preset="unifiedTitle"
            style={styles.emptyTitle}
          >
            기록을 찾을 수 없어요
          </AppText>
          <AppText preset="unifiedBody" style={styles.emptyDesc}>
            목록으로 돌아가서 새로고침 해주세요.
          </AppText>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <LavenderScreenBackground />
      {detailHeader}

      <View style={styles.scroll}>
      <MemoryReader key={record.id} style={styles.scroll} browse={canBrowse}
        arrival={arrival.current?.id === record.id ? arrival.current.direction : undefined}
        onReaderAction={({nativeEvent}) => {
          if (nativeEvent.action === 'zoomed' || nativeEvent.action === 'normal') setZoomed(nativeEvent.action === 'zoomed');
          else move(nativeEvent.action);
        }}>
      <ScrollView
        testID="memory-detail-scroll"
        style={styles.scroll}
        contentContainerStyle={[
          styles.body,
          { paddingBottom: insets.bottom + 16 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {walkSource && record.id === memoryId ? (
          <AppText preset="unifiedMeta" style={styles.walkSource}>
            {walkSourceCopy(walkSource)}
          </AppText>
        ) : null}
        <FeedPostCard
          key={record.id}
          item={record}
          petName={petName}
          petAvatarUrl={petAvatarUrl}
          healthReport={isHealthDetail}
        />
        {isHealthDetail ? null : (
          <CtaButton
            role="primary"
            activeOpacity={0.9}
            style={styles.returnButton}
            onPress={onPressBack}
            accessibilityLabel="돌아가기"
          >
            <CtaText preset="unifiedBody">돌아가기</CtaText>
          </CtaButton>
        )}
      </ScrollView>
      </MemoryReader>
      </View>

      <Modal visible={actionMenuVisible} transparent animationType="slide" onRequestClose={closeActionMenu}>
        <View style={[styles.sheetBackdrop,{backgroundColor:C.overlay,justifyContent:'flex-end',paddingHorizontal:0}]}>
          <Pressable style={styles.sheetDismiss} onPress={closeActionMenu}/>
          <View accessibilityViewIsModal testID="memory-management-sheet"
            style={[styles.actionSheet, styles.sheetRedesign, { paddingBottom: insets.bottom + 12 }]}>
            <MenuGlassSurface radius={0} backed />
            <View style={styles.sheetHandle}/>
            <AppText accessibilityRole="header" preset="unifiedTitle" style={styles.sheetTitle}>이 기록 관리</AppText>
            <ScrollView testID="memory-management-scroll" style={styles.sheetScrollable}
              contentContainerStyle={styles.sheetContent} keyboardShouldPersistTaps="handled">
            {showRemembrance ? <View style={styles.sheetActionRow} testID="memory-remembrance-control">
              <Feather name="heart" size={24} color={C.primary}/>
              <AppText style={styles.sheetActionText}>추억으로 함께하기</AppText>
              {currentRemembrance?.error ? (
                <Pressable accessibilityRole="button" accessibilityLabel="추억 활동 다시 확인" style={{ minWidth: 48, minHeight: 48, justifyContent: 'center' }}
                  onPress={() => setRemembranceRetry(value => value + 1)}><Feather name="refresh-cw" size={20} color={C.primary}/></Pressable>
              ) : currentRemembrance?.included !== null && currentRemembrance ? (
                <Switch testID="memory-remembrance-switch" accessibilityLabel="추억 기록에 포함"
                  value={currentRemembrance.included} disabled={savingRemembrance || deleting} style={{ minWidth: 52, minHeight: 48 }}
                  onValueChange={changeRemembrance} trackColor={{ false: C.border, true: C.primary }}/>
              ) : <ActivityIndicator accessibilityLabel="추억 활동 확인 중" size="small"/>}
            </View> : null}
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="기록 수정하기"
              style={[styles.sheetActionRow, styles.sheetEditEntry]} onPress={onPressEdit} disabled={deleting || savingRemembrance}>
              <AppText style={styles.sheetActionText}>기록 수정하기</AppText>
              <View style={styles.sheetChevron} testID="record-edit-chevron">
                <NuriSemanticIcon family="feather" name="chevron-right" size={18} color={C.muted} preserveOriginal />
              </View>
            </TouchableOpacity>
            <Pressable
              accessibilityRole="button"
              testID="memory-management-delete"
              accessibilityLabel="기록 삭제하기"
              style={({ pressed }) => [styles.sheetActionRow, styles.sheetDangerEntry, pressed && styles.sheetDangerPressed]}
              onPress={onPressDelete}
              disabled={deleting || savingRemembrance}
            >
              <AppText style={[styles.sheetActionText, styles.sheetDangerText]}>기록 삭제하기</AppText>
              <View style={styles.sheetChevron} testID="record-delete-chevron">
                <NuriSemanticIcon family="feather" name="chevron-right" size={18} color={styles.sheetDangerText.color} preserveOriginal />
              </View>
            </Pressable>
            </ScrollView>
            <CtaButton role="neutral" testID="memory-management-close" style={styles.sheetClose} onPress={closeActionMenu}><CtaText>닫기</CtaText></CtaButton>
          </View>
        </View>
      </Modal>

      <TimelineDeleteDialog visible={deleteModalVisible} recordTitle={record.title.trim()} loading={deleting} onCancel={()=>setDeleteModalVisible(false)} onConfirm={()=>{onConfirmDelete().catch(()=>{});}} />
    </View>
  );
}
