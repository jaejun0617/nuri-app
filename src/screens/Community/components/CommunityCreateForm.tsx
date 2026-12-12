import { ResponsiveNativeTextInput as TextInput } from '../../../app/ui/ResponsiveNativeText';
import { usePetDisplayName } from '../../../hooks/usePetDisplayName';
import { formatPetCopy } from '../../../utils/petDisplayName';
import React, { memo, useRef, useState } from 'react';
import { TouchableOpacity, View } from 'react-native';
import { useTheme } from 'styled-components/native';

import AppText from '../../../app/ui/AppText';
import Feather from '../../../components/icons/NuriFeatherIcon';
import { COMMUNITY_CATEGORY_OPTIONS } from '../communityPostEditor.shared';
import type CommunityPostEditorForm from './CommunityPostEditorForm';
import { createFormStyles as styles } from './CommunityCreateForm.styles';

const POLICY_PLACEHOLDER = [
  '아이와 함께한 소소한 일상부터 다른 보호자에게 묻고 싶은 고민까지, 편하게 나눠주세요.',
  '누리에는 저마다 다른 경험을 가진 보호자들이 모여 있어요. 의견이 다를 때도 서로를 존중해 주세요. 따뜻한 말 한마디가 누군가에게는 안심하고 이야기를 꺼낼 용기가 됩니다.',
  '다른 이용자를 비방하거나 욕설·조롱하는 표현을 사용하는 경우, 광고·홍보성 글을 올리거나 같거나 비슷한 내용을 반복해서 게시하는 경우에는 운영정책에 따라 커뮤니티 이용이 제한될 수 있습니다.',
].join('\n\n');

type Props = Pick<
  React.ComponentProps<typeof CommunityPostEditorForm>,
  | 'category'
  | 'title'
  | 'content'
  | 'accentPalette'
  | 'submitLoading'
  | 'onChangeCategory'
  | 'onChangeTitle'
  | 'onChangeContent'
  | 'onPressPolicy'
> & {
  authorVisibilityFields?: React.ReactNode;
  inlinePoll?: React.ReactNode;
  onInlinePollLayout?: () => void;
  protectedSubmission?: boolean;
};

// Create owns this presentation; the established edit form and its focus
// geometry remain unchanged. Drafts and all writes still belong to the screen.
function CommunityCreateForm({
  category,
  title,
  content,
  accentPalette,
  submitLoading = false,
  onChangeCategory,
  onChangeTitle,
  onChangeContent,
  onPressPolicy,
  authorVisibilityFields,
  inlinePoll,
  onInlinePollLayout,
  protectedSubmission = false,
}: Props) {
  const petName = usePetDisplayName();
  const theme = useTheme();
  const [policyExpanded, setPolicyExpanded] = useState(false);
  const [placeholderHeight, setPlaceholderHeight] = useState(0);
  const bodyRef = useRef<React.ElementRef<typeof TextInput>>(null);
  const updatedComposer = protectedSubmission;

  return (
    <>
      <View testID="community-create-categories" style={styles.categories}>
        {COMMUNITY_CATEGORY_OPTIONS.map(option => {
          const selected = category === option.key;
          return (
            <TouchableOpacity
              key={option.key}
              accessibilityRole="radio"
              accessibilityLabel={option.label}
              accessibilityState={{ checked: selected }}
              style={styles.categoryTouch}
              activeOpacity={0.8}
              disabled={submitLoading}
              onPress={() => onChangeCategory(option.key)}
            >
              <View
                style={[
                  styles.categoryFace,
                  {
                    backgroundColor: selected
                      ? `${accentPalette.primary}14`
                      : theme.colors.surface,
                  },
                ]}
              >
                <AppText
                  preset="caption"
                  style={[
                    styles.categoryText,
                    {
                      color: selected
                        ? accentPalette.primary
                        : theme.colors.textSecondary,
                    },
                  ]}
                >
                  {option.label}
                </AppText>
              </View>
            </TouchableOpacity>
          );
        })}
      </View>

      {authorVisibilityFields}
      {!updatedComposer && <View style={[styles.policy, { backgroundColor: theme.colors.surface }]}>
        <TouchableOpacity
          testID="community-create-policy-toggle"
          accessibilityRole="button"
          accessibilityLabel="작성 전 꼭 확인해 주세요"
          accessibilityState={{ expanded: policyExpanded }}
          activeOpacity={0.8}
          style={styles.policyToggle}
          onPress={() => setPolicyExpanded(value => !value)}
        >
          <AppText
            preset="body"
            style={[styles.policyTitle, { color: theme.colors.textPrimary }]}
          >
            작성 전 꼭 확인해 주세요
          </AppText>
          <Feather
            name={policyExpanded ? 'chevron-up' : 'chevron-down'}
            size={18}
            color={theme.colors.textSecondary}
            accessible={false}
            accessibilityElementsHidden
          />
        </TouchableOpacity>
        {policyExpanded ? (
          <View testID="community-create-policy-body" style={styles.policyBody}>
            <AppText
              preset="body"
              style={[styles.policyCopy, { color: theme.colors.textSecondary }]}
            >
              서로를 존중하는 따뜻한 이야기를 나눠주세요. 욕설, 혐오, 비방 등
              타인에게 불쾌감을 주는 콘텐츠는 운영정책에 의해 숨김 및 제재될 수
              있습니다.
            </AppText>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="운영정책 보기"
              style={styles.policyAction}
              onPress={onPressPolicy}
            >
              <AppText
                preset="caption"
                style={[
                  styles.policyActionText,
                  { color: accentPalette.primary },
                ]}
              >
                운영정책 보기
              </AppText>
            </TouchableOpacity>
          </View>
        ) : null}
      </View>}

      <View
        testID="community-composer-title-section"
        style={[styles.titleRow, { borderBottomColor: theme.colors.border }]}
      >
        <AppText
          preset="body"
          style={[styles.titleLabel, { color: theme.colors.textPrimary }]}
        >
          제목
        </AppText>
        <TextInput
          accessibilityLabel="게시글 제목"
          value={title}
          editable={!submitLoading}
          onChangeText={onChangeTitle}
          placeholder="제목을 입력해 주세요."
          placeholderTextColor={theme.colors.textMuted}
          style={[styles.titleInput, { color: theme.colors.textPrimary }]}
          maxLength={80}
          returnKeyType="next"
          onSubmitEditing={() => bodyRef.current?.focus()}
        />
      </View>

      <View testID="community-composer-body-section" style={styles.bodySection}>
        <TextInput
          ref={bodyRef}
          accessibilityLabel="게시글 본문"
          multiline
          value={content}
          editable={!submitLoading}
          onChangeText={onChangeContent}
          placeholder={updatedComposer ? undefined :
            formatPetCopy("우리 아이의 일상과 이야기를 나눠 주세요.", petName)}
          accessibilityHint={updatedComposer && !content ? POLICY_PLACEHOLDER : undefined}
          placeholderTextColor={theme.colors.textMuted}
          style={[
            styles.bodyInput, { color: theme.colors.textPrimary },
            Boolean(inlinePoll && content) && styles.bodyInputWithPoll,
            (!inlinePoll || !content) && placeholderHeight > styles.bodyInput.minHeight &&
              { minHeight: placeholderHeight },
          ]}
          maxLength={5000}
          textAlignVertical="top"
        />
        {updatedComposer && !content && (
          <View pointerEvents="none" accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants" style={styles.bodyPlaceholder}>
            <AppText testID="community-create-body-placeholder" keepBaseFontSize
              color={theme.colors.textMuted} style={styles.bodyPlaceholderText}
              onLayout={event => setPlaceholderHeight(Math.ceil(event.nativeEvent.layout.height) + 8)}>
              {POLICY_PLACEHOLDER}
            </AppText>
          </View>
        )}
        {inlinePoll ? <View style={styles.inlinePoll} onLayout={onInlinePollLayout}>{inlinePoll}</View> : null}
        <AppText
          preset="caption"
          style={[styles.counter, { color: theme.colors.textMuted }]}
          testID="community-composer-body-count"
        >
          {content.length} / 5000
        </AppText>
      </View>
    </>
  );
}

export default memo(CommunityCreateForm);
