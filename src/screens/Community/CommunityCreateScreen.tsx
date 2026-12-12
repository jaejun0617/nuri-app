import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { BackHandler, Keyboard, Pressable, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  KeyboardAwareScrollView,
  KeyboardStickyView,
  type KeyboardAwareScrollViewRef,
  useReanimatedKeyboardAnimation,
} from 'react-native-keyboard-controller';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import RNBlobUtil from 'react-native-blob-util';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { useTheme } from 'styled-components/native';

import ConfirmDialog from '../../components/common/ConfirmDialog';
import NoticeArtwork from '../../components/common/NoticeArtwork';
import { spacing } from '../../app/theme/tokens/spacing';
import AppText from '../../app/ui/AppText';
import { useEffectiveSeason } from '../../app/providers/SeasonPreferenceProvider';
import { SEASON_CTA } from '../../app/theme/ctaPalette';
import { PRODUCT_CTA } from '../../app/theme/tokens/productAccent';
import type { RootStackParamList } from '../../navigation/RootNavigator';
import { getBrandedErrorMeta } from '../../services/app/errors';
import { getCommunityMutationErrorMeta } from '../../services/community/errors';
import {
  pickPhotoAssets,
  type PickedPhotoAsset,
} from '../../services/media/photoPicker';
import { flushPendingCommunityImageCleanup } from '../../services/supabase/storageCommunity';
import { useCommunityAuth } from '../../hooks/useCommunityAuth';
import { useCommunityStore } from '../../store/communityStore';
import { showToast } from '../../store/uiStore';
import type { CommunityPollDraft, CommunityPostCategory } from '../../types/community';
import {
  decodeAuthorVisibility, privateAuthorVisibility, communitySubmissionEnabled,
  type AuthorVisibility,
} from '../../services/community/submissionPolicy';
import { SubmissionError, submitCommunityPostV1 } from '../../services/community/submission';
import { decodePollDraft, isCompletePollDraft } from '../../services/community/pollDraft';
import { createRequestId, isRequestId } from '../../utils/requestId';
import CommunityCreateForm from './components/CommunityCreateForm';
import CommunityCreateAttachments from './components/CommunityCreateAttachments';
import CommunitySubmitProgress from './components/CommunitySubmitProgress';
import CommunityPollEditor from './components/CommunityPollEditor';
import CommunityAuthorVisibilityFields from './components/CommunityAuthorVisibilityFields';
import {
  COMMUNITY_CREATE_PHOTO_LIMIT,
  getCommunityEditorExitDialogCopy,
  hasCommunityEditorDraftChanges,
} from './communityPostEditor.shared';
import { runCommunityCreateSubmitFlow } from './communityPostSubmit.shared';

type Nav = NativeStackNavigationProp<RootStackParamList, 'CommunityCreate'>;

type DraftPayload = {
  title: string;
  content: string;
  category: CommunityPostCategory;
  pickedImages: PickedPhotoAsset[];
  avatar?: PickedPhotoAsset;
  poll?: CommunityPollDraft;
  visibility?: AuthorVisibility;
  protectedRequest?: string;
};

const DRAFT_KEY = 'nuri.community.draft.v1';
// A delayed autosave must finish before an exit save, deletion or subsequent visit reads this key.
let pendingDraftWrite: Promise<void> = Promise.resolve();
function writeDraft(key: string, raw: string | null) {
  const write = pendingDraftWrite.then(() =>
    raw === null ? AsyncStorage.removeItem(key) : AsyncStorage.setItem(key, raw),
  );
  pendingDraftWrite = write.catch(() => {});
  return write;
}

function isValidCategory(value: unknown): value is CommunityPostCategory {
  return (
    value === 'question' ||
    value === 'info' ||
    value === 'daily' ||
    value === 'free'
  );
}

function draftPhoto(value: unknown): PickedPhotoAsset | null {
  if (!value || typeof value !== 'object') return null;
  const image = value as Record<string, unknown>;
  if (typeof image.uri !== 'string') return null;
  return { uri: image.uri, mimeType: typeof image.mimeType === 'string' ? image.mimeType : null,
    fileName: typeof image.fileName === 'string' ? image.fileName : null };
}

function parseDraft(raw: string | null): DraftPayload | null {
  if (!raw) return null;

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const record = parsed as Record<string, unknown>;
    const title = typeof record.title === 'string' ? record.title : '';
    const content = typeof record.content === 'string' ? record.content : '';
    const category = isValidCategory(record.category)
      ? record.category
      : 'question';
    const rawPickedImages = Array.isArray(record.pickedImages)
      ? record.pickedImages
      : record.pickedImage
      ? [record.pickedImage]
      : [];
    const pickedImages = rawPickedImages
      .map(draftPhoto)
      .filter((item): item is PickedPhotoAsset => item !== null)
      .slice(0, COMMUNITY_CREATE_PHOTO_LIMIT);
    const poll = decodePollDraft(record.poll);
    const visibility = decodeAuthorVisibility(record.visibility);
    const avatar = draftPhoto(record.avatar);
    const protectedRequest = isRequestId(record.protectedRequest) ? record.protectedRequest : null;
    if (!title.trim() && !content.trim() && pickedImages.length === 0 && category === 'question' && !poll &&
        !visibility?.publishNickname && !visibility?.publishPhoto && !avatar)
      return null;
    return {
      title, content, category, pickedImages, ...(poll ? { poll } : {}), ...(avatar ? { avatar } : {}),
      ...(visibility ? { visibility } : {}), ...(protectedRequest ? { protectedRequest } : {}),
    };
  } catch {
    return null;
  }
}

async function validateRestoredPickedImages(
  assets: PickedPhotoAsset[],
): Promise<PickedPhotoAsset[]> {
  const restored: PickedPhotoAsset[] = [];
  for (const asset of assets) {
    if (!asset?.uri) continue;

    const rawUri = asset.uri.trim();
    if (!rawUri) continue;
    if (rawUri.startsWith('content://')) {
      restored.push(asset);
      continue;
    }

    if (!RNBlobUtil?.fs?.exists) {
      restored.push(asset);
      continue;
    }

    const normalizedPath = rawUri.startsWith('file://')
      ? rawUri.replace('file://', '')
      : rawUri;

    try {
      const exists = await RNBlobUtil.fs.exists(normalizedPath);
      if (exists) restored.push(asset);
    } catch {
      continue;
    }
  }

  return restored;
}

export default function CommunityCreateScreen() {
  const auth = useCommunityAuth();
  return <CommunityCreateContent key={auth.currentUserId ?? 'guest'} {...auth} />;
}

function CommunityCreateContent({
  isLoggedIn, currentUserId,
}: Pick<ReturnType<typeof useCommunityAuth>, 'isLoggedIn' | 'currentUserId'>) {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const seasonColors = PRODUCT_CTA;
  const pollAccent = SEASON_CTA[useEffectiveSeason()].primary;
  const { progress: keyboardProgress } = useReanimatedKeyboardAnimation();
  const toolbarInset = useAnimatedStyle(
    () => ({
      paddingBottom: insets.bottom * (1 - keyboardProgress.value),
    }),
  );
  const [toolbarHeight, setToolbarHeight] = useState(68);
  const submittingRef = useRef(false);
  const photoPickerOpenRef = useRef(false);
  const revealNewPoll = useRef(false);
  const scrollViewRef = useRef<KeyboardAwareScrollViewRef | null>(null);

  const editorAccent = useMemo(
    () => ({
      primary: seasonColors.primary,
      onPrimary: '#FFFFFF',
      deep: seasonColors.pressed,
    }),
    [seasonColors],
  );
  const protectedMode = communitySubmissionEnabled;
  const pollEnabled = protectedMode;
  const draftKey = protectedMode
    ? `${DRAFT_KEY}.submission-v1.${currentUserId ?? 'guest'}`
    : DRAFT_KEY;
  const submitPost = useCommunityStore(s => s.submitPost);
  const editPost = useCommunityStore(s => s.editPost);

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState<CommunityPostCategory>('question');
  const [pickedImages, setPickedImages] = useState<PickedPhotoAsset[]>([]);
  const [pollDraft, setPollDraft] = useState<CommunityPollDraft | null>(null);
  const [visibility, setVisibility] = useState(privateAuthorVisibility);
  const [avatar, setAvatar] = useState<PickedPhotoAsset | null>(null);
  const protectedId = useRef<string | null>(null);
  const submissionComplete = useRef(false);
  const [submissionWarning, setSubmissionWarning] = useState<'retry' | 'conflict' | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [exitConfirmVisible, setExitConfirmVisible] = useState(false);
  const [draftRead, setDraftRead] = useState<'loading' | 'failed' | 'ready'>('loading');
  const [readAttempt, setReadAttempt] = useState(0);
  const [exitSave, setExitSave] = useState<'idle' | 'saving' | 'failed'>('idle');
  const savingExit = useRef(false);
  const mounted = useRef(false);
  const lastQueuedDraft = useRef<string | null>(null);
  const clearUnconfirmed = useRef(false);
  const autosaveWarningShown = useRef(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const resolvingDraft = useRef(false);
  const [pendingDraft, setPendingDraft] = useState<DraftPayload | null>(null);
  const [imageRestoreWarningVisible, setImageRestoreWarningVisible] =
    useState(false);
  const editorReady = draftRead === 'ready' && !pendingDraft;
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  useEffect(() => {
    if (isLoggedIn) return;
    navigation.replace('SignIn');
  }, [isLoggedIn, navigation]);

  useEffect(() => {
    let active = true;
    const read = async () => {
      await pendingDraftWrite;
      for (let attempt = 0; active && attempt < 2; attempt += 1) {
        let raw: string | null;
        try {
          raw = await AsyncStorage.getItem(draftKey);
        } catch {
          if (active && attempt === 1) setDraftRead('failed');
          continue;
        }
        if (!active) return;
        const draft = parseDraft(raw);
        setPendingDraft(draft);
        setDraftRead('ready');
        return;
      }
    };
    read();
    return () => { active = false; };
  }, [draftKey, readAttempt]);

  useEffect(() => {
    flushPendingCommunityImageCleanup().catch(() => {});
  }, []);

  const hasUnsavedChanges = useMemo(
    () =>
      pollDraft !== null || (protectedMode && (visibility.publishNickname || visibility.publishPhoto || avatar !== null)) || hasCommunityEditorDraftChanges(
        {
          title,
          content,
          category,
          hasPickedImage: pickedImages.length > 0,
        },
        {
          title: '',
          content: '',
          category: 'question',
          hasImage: false,
        },
      ),
    [avatar, category, content, pickedImages, pollDraft, protectedMode, title, visibility],
  );
  const draft = useMemo((): DraftPayload => ({
    title, content, category, pickedImages, ...(pollDraft ? { poll: pollDraft } : {}),
    ...(protectedMode ? { visibility, ...(avatar ? { avatar } : {}) } : {}),
  }), [avatar, category, content, pickedImages, pollDraft, protectedMode, title, visibility]);
  const serializedDraft = hasUnsavedChanges ? JSON.stringify({
    ...draft, ...(protectedMode && protectedId.current ? { protectedRequest: protectedId.current } : {}),
  }) : null;

  useEffect(() => {
    if (!editorReady || submissionComplete.current || lastQueuedDraft.current === serializedDraft) return;
    let current = true;
    lastQueuedDraft.current = serializedDraft;
    clearUnconfirmed.current = serializedDraft === null;
    writeDraft(draftKey, serializedDraft).then(() => {
      if (!current) return;
      clearUnconfirmed.current = false;
      autosaveWarningShown.current = false;
    }, () => {
      // The exit action retries the current form, even after a failed autosave.
      if (current && !autosaveWarningShown.current) {
        autosaveWarningShown.current = true;
        showToast({ tone: 'warning', message: '글을 임시저장하지 못했어요. 나갈 때 다시 저장할게요.' });
      }
    });
    return () => { current = false; };
  }, [draftKey, editorReady, serializedDraft]);

  const saveAndLeave = async () => {
    if (!editorReady || savingExit.current) return;
    savingExit.current = true;
    setExitSave('saving');
    try {
      await writeDraft(draftKey, serializedDraft);
    } catch {
      if (mounted.current) setExitSave('failed');
      savingExit.current = false;
      return;
    }
    if (mounted.current) navigation.goBack();
  };

  const handleBack = useCallback(() => {
    if (submitting || savingExit.current) return;
    if (hasUnsavedChanges || clearUnconfirmed.current || lastQueuedDraft.current !== null) {
      setExitConfirmVisible(true);
      return;
    }
    navigation.goBack();
  }, [hasUnsavedChanges, navigation, submitting]);
  const renderHeaderLeft = useCallback(
    () => (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="작성 취소"
        accessibilityState={{ disabled: submitting }}
        style={styles.headerAction}
        onPress={handleBack}
        disabled={submitting}
      >
        <AppText
          preset="body"
          style={[
            styles.headerActionText,
            { color: theme.colors.textSecondary },
            submitting ? styles.headerDisabled : null,
          ]}
        >
          취소
        </AppText>
      </Pressable>
    ),
    [handleBack, submitting, theme.colors.textSecondary],
  );

  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener(
        'hardwareBackPress',
        () => {
          handleBack();
          return true;
        },
      );

      return () => {
        subscription.remove();
      };
    }, [handleBack]),
  );

  const handlePickImage = useCallback(async () => {
    if (!editorReady || submitting || photoPickerOpenRef.current) return;
    const remaining = Math.max(
      COMMUNITY_CREATE_PHOTO_LIMIT - pickedImages.length,
      0,
    );
    if (remaining === 0) {
      showToast({
        tone: 'info',
        message: `사진은 최대 ${COMMUNITY_CREATE_PHOTO_LIMIT}장까지 첨부할 수 있어요.`,
      });
      return;
    }
    photoPickerOpenRef.current = true;
    try {
      const result = await pickPhotoAssets({
        selectionLimit: remaining,
        quality: 0.9,
      });
      if (result.status !== 'success') return;
      const existingUris = new Set(pickedImages.map(image => image.uri));
      const appended = result.assets.filter(asset => {
        if (existingUris.has(asset.uri)) return false;
        existingUris.add(asset.uri);
        return true;
      });
      // Android may return more assets than the requested picker limit.
      if (appended.length > remaining) {
        showToast({
          tone: 'info',
          message: `사진은 최대 ${COMMUNITY_CREATE_PHOTO_LIMIT}장까지 첨부할 수 있어요. 선택 순서대로 ${remaining}장을 추가했어요.`,
        });
      }
      setPickedImages(prev =>
        [...prev, ...appended.slice(0, remaining)].slice(
          0,
          COMMUNITY_CREATE_PHOTO_LIMIT,
        ),
      );
    } catch (error: unknown) {
      const meta = getBrandedErrorMeta(error, 'image-pick');
      showToast({ tone: 'error', title: meta.title, message: meta.message });
    } finally {
      photoPickerOpenRef.current = false;
    }
  }, [editorReady, pickedImages, submitting]);

  const handleRemoveImage = useCallback((index?: number) => {
    if (index === undefined) {
      setPickedImages([]);
      return;
    }
    setPickedImages(prev => prev.filter((_, itemIndex) => itemIndex !== index));
  }, []);

  const handlePickAvatar = useCallback(async () => {
    if (!protectedMode || !editorReady || submitting || photoPickerOpenRef.current) return;
    photoPickerOpenRef.current = true;
    try {
      const result = await pickPhotoAssets({ selectionLimit: 1, quality: 0.9 });
      if (result.status === 'success' && result.assets[0]) setAvatar(result.assets[0]);
    } catch {
      showToast({ tone: 'error', message: '프로필 사진을 가져오지 못했어요.' });
    } finally {
      photoPickerOpenRef.current = false;
    }
  }, [editorReady, protectedMode, submitting]);

  const handlePressPoll = useCallback(() => {
    if (!pollEnabled || !editorReady || submitting) return;
    if (!pollDraft) {
      try {
        const requestId = createRequestId();
        revealNewPoll.current = true;
        setPollDraft({ requestId, question: '', options: ['', ''] });
      } catch {
        showToast({ tone: 'error', message: '투표를 추가하지 못했어요. 다시 시도해 주세요.' });
      }
    } else {
      scrollViewRef.current?.scrollToEnd({ animated: true });
    }
  }, [editorReady, pollDraft, pollEnabled, submitting]);

  const handleInlinePollLayout = useCallback(() => {
    if (!revealNewPoll.current) return;
    revealNewPoll.current = false;
    scrollViewRef.current?.scrollToEnd({ animated: true });
  }, []);

  const handleSubmit = useCallback(async () => {
    if (!editorReady || savingExit.current || submittingRef.current || submissionComplete.current) return;
    if (pollDraft && (!pollEnabled || !isCompletePollDraft(pollDraft))) {
      showToast({ tone: 'warning', message: '투표 질문과 서로 다른 선택지를 입력해 주세요.' });
      return;
    }
    const trimmedTitle = title.trim();
    const trimmed = content.trim();
    if (!currentUserId) {
      navigation.replace('SignIn');
      return;
    }
    if (trimmedTitle.length === 0 || trimmedTitle.length > 80) {
      showToast({
        tone: 'warning',
        message: '제목은 1자 이상 80자 이하로 작성해 주세요.',
      });
      return;
    }
    if (trimmed.length === 0 || trimmed.length > 5000) {
      showToast({
        tone: 'warning',
        message: '본문은 1자 이상 5000자 이하로 작성해 주세요.',
      });
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    Keyboard.dismiss();
    try {
      if (protectedMode) {
        if (visibility.publishPhoto && !avatar) {
          showToast({ tone: 'warning', message: '공개할 프로필 사진을 선택해 주세요.' });
          return;
        }
        // A lost response must never turn edits or re-entry into a new post.
        const requestId = protectedId.current ?? createRequestId();
        protectedId.current = requestId;
        await writeDraft(draftKey, JSON.stringify({ ...draft, protectedRequest: requestId }));
        const postId = await submitCommunityPostV1(currentUserId, requestId, {
          title: trimmedTitle, content: trimmed, category, visibility, poll: pollDraft, avatar, attachments: pickedImages,
        });
        submissionComplete.current = true;
        await writeDraft(draftKey, null).catch(() => {});
        if (mounted.current) navigation.replace('CommunityDetail', { postId, submissionV1: true });
        return;
      }
      await runCommunityCreateSubmitFlow({
        userId: currentUserId,
        title: trimmedTitle,
        content: trimmed,
        category,
        petId: null,
        petSnapshot: null,
        pickedImages,
        submitPost,
        editPost,
        onImageUploadWarning: stage => {
          showToast({
            tone: 'warning',
            title: '글은 등록됐어요',
            message: stage === 'upload'
              ? '사진을 올리지 못했어요. 게시글 수정에서 다시 첨부해 주세요.'
              : '사진 첨부를 확인하지 못했어요. 다시 첨부하기 전에 게시글의 사진을 확인해 주세요.',
          });
        },
      });

      await writeDraft(draftKey, null).catch(() => {});
      if (mounted.current) navigation.goBack();
    } catch (error: unknown) {
      if (protectedMode && error instanceof SubmissionError) {
        if (error.kind === 'retry' || error.kind === 'conflict') {
          if (mounted.current) setSubmissionWarning(error.kind);
          return;
        }
        if (error.kind === 'media') {
          showToast({ tone: 'warning', message: 'JPG, PNG, WebP 사진을 한 장당 5MB, 총 18MB 이하로 선택해 주세요.' });
          return;
        }
      }
      const meta = getCommunityMutationErrorMeta(error, 'post-create');
      showToast({
        tone: 'error',
        title: meta.title,
        message: meta.message,
      });
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }, [
    avatar,
    category,
    draft,
    content,
    currentUserId,
    draftKey,
    editPost,
    editorReady,
    navigation,
    pickedImages,
    pollDraft,
    pollEnabled,
    protectedMode,
    submitPost,
    title,
    visibility,
  ]);

  const handlePressCommunityPolicy = useCallback(() => {
    navigation.navigate('PolicyDetail', { documentId: 'community' });
  }, [navigation]);

  const disabled =
    !editorReady || submitting || title.trim().length === 0 || content.trim().length === 0 ||
    (pollDraft !== null && !isCompletePollDraft(pollDraft));
  const renderHeaderRight = useCallback(
    () => (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="게시글 등록"
        accessibilityState={{ disabled, busy: submitting }}
        style={styles.headerAction}
        onPress={handleSubmit}
        disabled={disabled}
      >
        <AppText
          preset="body"
          style={[
            styles.headerActionText,
            { color: seasonColors.primary },
            disabled ? styles.headerDisabled : null,
          ]}
        >
          등록
        </AppText>
      </Pressable>
    ),
    [disabled, handleSubmit, seasonColors.primary, submitting],
  );
  useLayoutEffect(() => {
    navigation.setOptions({
      headerTitle: '새 게시글',
      headerLeft: renderHeaderLeft,
      headerRight: renderHeaderRight,
    });
  }, [navigation, renderHeaderLeft, renderHeaderRight]);
  return (
    <SafeAreaView
      style={[styles.screen, { backgroundColor: '#FFFFFF' }]}
      edges={['left', 'right']}
    >
      <View
        style={styles.screen}
        accessibilityElementsHidden={submitting}
        importantForAccessibility={submitting ? 'no-hide-descendants' : 'auto'}
      >
        <KeyboardAwareScrollView
          ref={scrollViewRef}
          bottomOffset={toolbarHeight + spacing.md}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="none"
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {draftRead === 'loading' ? (
            <AppText preset="bodySm" accessibilityLiveRegion="polite">임시저장한 글을 확인하고 있어요.</AppText>
          ) : null}
          <CommunityCreateForm
            category={category}
            title={title}
            content={content}
            accentPalette={editorAccent}
            submitLoading={submitting || !editorReady || exitConfirmVisible}
            onChangeCategory={setCategory}
            onChangeTitle={setTitle}
            onChangeContent={setContent}
            onPressPolicy={handlePressCommunityPolicy}
            protectedSubmission={protectedMode}
            authorVisibilityFields={protectedMode ? (
              <CommunityAuthorVisibilityFields value={visibility}
                disabled={submitting || !editorReady || exitConfirmVisible}
                avatarUri={avatar?.uri ?? null} onPickAvatar={handlePickAvatar} onRemoveAvatar={() => setAvatar(null)}
                accent={pollAccent} onChange={(field, value) =>
                  setVisibility(current => ({ ...current, [field]: value }))} />
            ) : undefined}
            inlinePoll={pollEnabled && pollDraft ? (
              <CommunityPollEditor draft={pollDraft}
                disabled={submitting || !editorReady || exitConfirmVisible}
                accent={pollAccent} onChange={setPollDraft} onRemove={() => setPollDraft(null)} />
            ) : undefined}
            onInlinePollLayout={handleInlinePollLayout}
          />
        </KeyboardAwareScrollView>
        <KeyboardStickyView>
          <Animated.View
            style={[toolbarInset, { backgroundColor: '#FFFFFF' }]}
          >
            <View
              onLayout={event =>
                setToolbarHeight(event.nativeEvent.layout.height)
              }
            >
              <CommunityCreateAttachments
                imageUris={pickedImages.map(image => image.uri)}
                submitLoading={submitting || !editorReady || exitConfirmVisible}
                onPickImage={handlePickImage}
                onRemoveImage={handleRemoveImage}
                onPressPoll={pollEnabled ? handlePressPoll : undefined}
                pollAdded={pollDraft !== null}
                onImageError={() => {
                  showToast({
                    tone: 'warning',
                    message:
                      '첨부 이미지를 다시 불러오지 못했어요. 이미지를 다시 선택해 주세요.',
                  });
                }}
              />
            </View>
          </Animated.View>
        </KeyboardStickyView>
      </View>
      {submitting ? (
        <CommunitySubmitProgress color={seasonColors.primary} />
      ) : null}

      <ConfirmDialog
        visible={submissionWarning !== null}
        illustration={<NoticeArtwork name="retry" />}
        illustratedActions
        title="등록 결과를 확인하지 못했어요"
        message={submissionWarning === 'conflict'
          ? '처음 등록을 시도한 내용과 달라요. 원래 내용으로 되돌려 다시 시도해 주세요.'
          : '입력한 내용과 사진은 초안에 남겼어요. 같은 내용으로 다시 시도해 주세요.'}
        confirmLabel="계속 작성"
        confirmRole="primary"
        onConfirm={() => setSubmissionWarning(null)}
        onCancel={() => setSubmissionWarning(null)}
      />

      <ConfirmDialog
        confirmRole="neutral"
        cancelRole="neutral"
        visible={exitConfirmVisible}
        tone="warning"
        illustration={<NoticeArtwork name="discard" />}
        illustratedActions
        title={getCommunityEditorExitDialogCopy('create').title}
        message={exitSave === 'failed'
          ? '입력한 글을 임시저장하지 못했어요. 다시 저장하거나 계속 작성해 주세요.'
          : getCommunityEditorExitDialogCopy('create').message}
        confirmLabel={exitSave === 'failed' ? '다시 저장' : getCommunityEditorExitDialogCopy('create').confirmLabel}
        cancelLabel={getCommunityEditorExitDialogCopy('create').cancelLabel}
        confirmLoading={exitSave === 'saving'}
        confirmDisabled={exitSave === 'saving'}
        onCancel={() => {
          if (savingExit.current) return;
          setExitSave('idle');
          setExitConfirmVisible(false);
        }}
        onConfirm={saveAndLeave}
      />
      <ConfirmDialog
        visible={draftRead === 'failed'}
        illustration={<NoticeArtwork name="retry" />}
        illustratedActions
        title="임시저장한 글을 확인하지 못했어요"
        message="기존 글을 덮어쓰지 않도록 작성을 잠시 멈췄어요."
        confirmLabel="다시 불러오기"
        cancelLabel="돌아가기"
        confirmRole="primary"
        cancelRole="neutral"
        onCancel={() => navigation.goBack()}
        onConfirm={() => {
          setDraftRead('loading');
          setReadAttempt(value => value + 1);
        }}
      />
      <ConfirmDialog
        confirmRole="primary"
        cancelRole="destructiveConfirm"
        visible={pendingDraft !== null && !confirmDiscard}
        title="임시저장된 글이 있어요"
        message={
          pendingDraft?.pickedImages.length
            ? '이전에 입력한 제목, 본문과 첨부한 이미지를 그대로 이어서 작성할까요?'
            : '이전에 입력한 제목과 본문을 그대로 이어서 작성할까요?'
        }
        cancelLabel="버리기"
        confirmLabel="이어쓰기"
        tone="default"
        onCancel={() => {
          if (!resolvingDraft.current) setConfirmDiscard(true);
        }}
        onConfirm={() => {
          if (resolvingDraft.current || !pendingDraft) return;

          resolvingDraft.current = true;
          setTitle(pendingDraft.title);
          setContent(pendingDraft.content);
          setCategory(pendingDraft.category);

          Promise.all([validateRestoredPickedImages(pendingDraft.pickedImages),
            validateRestoredPickedImages(pendingDraft.avatar ? [pendingDraft.avatar] : [])])
            .then(([restoredImages, restoredAvatar]) => {
              if (!mounted.current) return;
              setPickedImages(restoredImages);
              setPollDraft(pendingDraft.poll ?? null);
              setVisibility(pendingDraft.visibility ?? privateAuthorVisibility);
              setAvatar(restoredAvatar[0] ?? null);
              protectedId.current = pendingDraft.protectedRequest ?? null;
              if (
                pendingDraft.pickedImages.length > 0 &&
                restoredImages.length !== pendingDraft.pickedImages.length ||
                (pendingDraft.avatar && !restoredAvatar[0])
              ) {
                setImageRestoreWarningVisible(true);
              }
            })
            .finally(() => {
              resolvingDraft.current = false;
              if (!mounted.current) return;
              setPendingDraft(null);
            });
        }}
      />
      <ConfirmDialog
        visible={confirmDiscard}
        illustration={<NoticeArtwork name="discard" />}
        illustratedActions
        title="이전 글을 버릴까요?"
        message="임시저장한 글을 지우고 새 글을 작성해요."
        confirmLabel="버리기"
        cancelLabel="돌아가기"
        confirmRole="destructiveConfirm"
        cancelRole="neutral"
        onCancel={() => {
          if (!resolvingDraft.current) setConfirmDiscard(false);
        }}
        onConfirm={async () => {
          if (resolvingDraft.current) return;
          resolvingDraft.current = true;
          try {
            await writeDraft(draftKey, null);
          } catch {
            if (mounted.current) showToast({ tone: 'error', message: '임시저장한 글을 지우지 못했어요.' });
            return;
          } finally {
            resolvingDraft.current = false;
          }
          if (!mounted.current) return;
          setConfirmDiscard(false);
          setPendingDraft(null);
        }}
      />
      <ConfirmDialog
        confirmRole="primary"
        cancelRole="neutral"
        visible={imageRestoreWarningVisible}
        tone="warning"
        title="첨부 이미지를 다시 불러오지 못했어요"
        message={
          '기기에 남아 있는 본문과 설정만 먼저 복원했어요.\n이미지는 다시 선택해 주세요.'
        }
        confirmLabel="확인"
        onCancel={() => setImageRestoreWarningVisible(false)}
        onConfirm={() => setImageRestoreWarningVisible(false)}
      />
    </SafeAreaView>
  );
}

const styles = {
  screen: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: spacing.md,
    gap: 12,
    flexGrow: 1,
  },
  headerAction: {
    minWidth: 48,
    minHeight: 48,
    paddingHorizontal: 4,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  headerActionText: {
    fontSize: 16,
    lineHeight: 24,
    fontWeight: '600' as const,
  },
  headerDisabled: { opacity: 0.45 },
};
