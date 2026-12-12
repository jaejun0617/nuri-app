import { ResponsiveNativeTextInput as TextInput } from '../../../app/ui/ResponsiveNativeText';
import { usePetDisplayName } from '../../../hooks/usePetDisplayName';
import { formatPetCopy } from '../../../utils/petDisplayName';
import CtaButton, { CtaText } from '../../../app/ui/CtaButton';
import React, { memo } from 'react';
import { Image, TouchableOpacity, View } from 'react-native';
import Feather from '../../../components/icons/NuriFeatherIcon';
import { useTheme } from 'styled-components/native';

import AppText from '../../../app/ui/AppText';
import type { CommunityPostCategory } from '../../../types/community';
import { styles } from './CommunityPostEditorForm.styles';
import CommunityPhotoAttachmentIcon from './CommunityPhotoAttachmentIcon';
import { COMMUNITY_CATEGORY_OPTIONS } from '../communityPostEditor.shared';

type AccentPalette = {
  primary: string;
  onPrimary: string;
  deep: string;
};

// Keeps meaningful long-form editing space above the IME while the keyboard
// controller performs its single native-synchronized scroll.
export const COMMUNITY_COMPOSER_KEYBOARD_BOTTOM_OFFSET = 144;
export const COMMUNITY_EDIT_BODY_VIEWPORT_MIN_HEIGHT = 288;

type Props = {
  category: CommunityPostCategory;
  title: string;
  content: string;
  imageUri: string | null;
  imageUris?: string[];
  accentPalette: AccentPalette;
  scrollBottomInset?: number;
  bottomSubmitMargin?: number;
  bodyViewportMinHeight?: number;
  submitLabel: string;
  submitDisabled: boolean;
  submitLoading?: boolean;
  submitFontSize?: number;
  onChangeCategory: (category: CommunityPostCategory) => void;
  onChangeTitle: (title: string) => void;
  onChangeContent: (content: string) => void;
  onPressPolicy: () => void;
  onPickImage: () => void;
  onRemoveImage: (index?: number) => void;
  onImageError?: () => void;
  onSubmit: () => void;
};

function CommunityPostEditorFormBase({
  category,
  title,
  content,
  imageUri,
  imageUris,
  accentPalette,
  bottomSubmitMargin = 18,
  bodyViewportMinHeight,
  submitLabel,
  submitDisabled,
  submitLoading = false,
  submitFontSize,
  onChangeCategory,
  onChangeTitle,
  onChangeContent,
  onPressPolicy,
  onPickImage,
  onRemoveImage,
  onImageError,
  onSubmit,
}: Props) {
  const petName = usePetDisplayName();
  const theme = useTheme();
  const thumbnailUris =
    imageUris && imageUris.length > 0
      ? imageUris.slice(0, 3)
      : imageUri
      ? [imageUri]
      : [];

  return (
    <>
      <View style={styles.section}>
        <AppText
          preset="caption"
          style={[styles.label, { color: theme.colors.textMuted }]}
        >
          카테고리
        </AppText>
        <View style={styles.chipRow}>
          {COMMUNITY_CATEGORY_OPTIONS.map(option => {
            const active = option.key === category;
            return (
              <TouchableOpacity
                key={option.key}
                activeOpacity={0.88}
                style={[
                  styles.chip,
                  active
                    ? {
                        backgroundColor: accentPalette.primary,
                        borderColor: accentPalette.primary,
                      }
                    : {
                        backgroundColor: theme.colors.surfaceElevated,
                        borderColor: theme.colors.border,
                      },
                ]}
                onPress={() => onChangeCategory(option.key)}
              >
                <AppText
                  preset="caption"
                  style={[
                    styles.chipText,
                    {
                      color: active
                        ? accentPalette.onPrimary
                        : theme.colors.textPrimary,
                    },
                  ]}
                >
                  {option.label}
                </AppText>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      <View
        style={[
          styles.policyHelperBox,
          {
            backgroundColor: theme.colors.surfaceElevated,
            borderColor: theme.colors.border,
          },
        ]}
      >
        <View style={styles.policyHelperContent}>
          <AppText
            preset="caption"
            style={[
              styles.policyHelperTitle,
              { color: theme.colors.textPrimary },
            ]}
          >
            작성 전 꼭 확인해 주세요
          </AppText>
          <AppText
            preset="caption"
            style={[
              styles.policyHelperBody,
              { color: theme.colors.textSecondary },
            ]}
          >
            서로를 존중하는 따뜻한 이야기를 나눠주세요. 욕설, 혐오, 비방 등
            타인에게 불쾌감을 주는 콘텐츠는 운영정책에 의해 숨김 및 제재될 수
            있습니다.
          </AppText>
        </View>
        <TouchableOpacity
          activeOpacity={0.88}
          style={styles.policyHelperAction}
          onPress={onPressPolicy}
        >
          <AppText
            preset="caption"
            style={[
              styles.policyHelperActionText,
              { color: accentPalette.primary },
            ]}
          >
            운영정책 보기
          </AppText>
        </TouchableOpacity>
      </View>

      <View style={styles.section}>
        <AppText
          preset="caption"
          style={[styles.label, { color: theme.colors.textMuted }]}
        >
          이미지 첨부
        </AppText>
        <View style={styles.thumbnailRow}>
          {[0, 1, 2].map(index => {
            const uri = thumbnailUris[index] ?? null;
            if (uri) {
              return (
                <View key={`image-${index}`} style={styles.thumbnailWrap}>
                  <Image
                    source={{ uri }}
                    style={styles.thumbnailImage}
                    resizeMode="cover"
                    onError={onImageError}
                  />
                  <TouchableOpacity
                    activeOpacity={0.9}
                    style={[
                      styles.removeImageButton,
                      { backgroundColor: 'rgba(255,255,255,0.90)' },
                    ]}
                    onPress={() => onRemoveImage(index)}
                  >
                    <Feather name="x" size={14} color="#FFFFFF" />
                  </TouchableOpacity>
                </View>
              );
            }

            return (
              <TouchableOpacity
                key={`empty-${index}`}
                accessibilityRole="button"
                accessibilityLabel="사진 첨부"
                activeOpacity={0.9}
                style={[
                  styles.imagePickerSlot,
                  {
                    backgroundColor: theme.colors.surfaceElevated,
                    borderColor: theme.colors.border,
                  },
                ]}
                onPress={onPickImage}
              >
                <CommunityPhotoAttachmentIcon />
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      <View testID="community-composer-title-section" style={styles.section}>
        <View style={styles.bodyHeader}>
          <AppText
            preset="caption"
            style={[styles.label, { color: theme.colors.textMuted }]}
          >
            제목
          </AppText>
          <AppText
            preset="caption"
            style={[styles.counter, { color: theme.colors.textMuted }]}
          >
            {title.length} / 80
          </AppText>
        </View>
        <View
          style={[
            styles.titleInputShell,
            {
              backgroundColor: theme.colors.surfaceElevated,
              borderColor: theme.colors.border,
            },
          ]}
        >
          <TextInput
            value={title}
            onChangeText={onChangeTitle}
            placeholder="제목을 입력해 주세요."
            placeholderTextColor={theme.colors.textMuted}
            style={[styles.titleInput, { color: theme.colors.textPrimary }]}
            maxLength={80}
            returnKeyType="next"
          />
        </View>
      </View>

      <View testID="community-composer-body-section" style={styles.section}>
        <View style={styles.bodyHeader}>
          <AppText
            preset="caption"
            style={[styles.label, { color: theme.colors.textMuted }]}
          >
            본문
          </AppText>
          <AppText
            preset="caption"
            style={[styles.counter, { color: theme.colors.textMuted }]}
          >
            {content.length} / 5000
          </AppText>
        </View>
        <View
          style={[
            styles.inputShell,
            bodyViewportMinHeight ? { minHeight: bodyViewportMinHeight } : null,
            {
              backgroundColor: theme.colors.surfaceElevated,
              borderColor: theme.colors.border,
            },
          ]}
        >
          <TextInput
            multiline
            value={content}
            onChangeText={onChangeContent}
            placeholder={formatPetCopy("우리 아이의 소중한 일상과 고민을 자유롭게 나누어 보세요. (욕설, 비방 등 불쾌감을 주는 내용은 운영정책에 따라 숨김 처리될 수 있습니다.)", petName)}
            placeholderTextColor={theme.colors.textMuted}
            style={[
              styles.input,
              bodyViewportMinHeight
                ? { minHeight: Math.max(188, bodyViewportMinHeight - 32) }
                : null,
              { color: theme.colors.textPrimary },
            ]}
            maxLength={5000}
            textAlignVertical="top"
          />
        </View>
      </View>

      <CtaButton
        role="primary"
        loading={submitLoading}
        activeOpacity={0.9}
        style={[
          styles.bottomSubmitButton,
          { marginBottom: bottomSubmitMargin },
          submitDisabled ? [styles.bottomSubmitButtonDisabled, {}] : {},
        ]}
        disabled={submitDisabled}
        onPress={onSubmit}
      >
        <CtaText
          preset="body"
          styleOverridesPreset={submitFontSize !== undefined}
          style={[
            styles.bottomSubmitText,
            submitFontSize !== undefined
              ? { fontSize: submitFontSize, lineHeight: submitFontSize + 6 }
              : null,
          ]}
        >
          {submitLabel}
        </CtaText>
      </CtaButton>
    </>
  );
}

const CommunityPostEditorForm = memo(CommunityPostEditorFormBase);

export default CommunityPostEditorForm;
