import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from 'styled-components/native';
import AppText from '../../../app/ui/AppText';
import { ResponsiveNativeTextInput as TextInput } from '../../../app/ui/ResponsiveNativeText';
import Feather from '../../../components/icons/NuriFeatherIcon';
import { POLL_MAX_OPTIONS, POLL_TEXT_LIMIT } from '../../../services/community/pollDraft';
import type { CommunityPollDraft } from '../../../types/community';
import CommunityPollIcon from './CommunityPollIcon';

type Props = {
  draft: CommunityPollDraft;
  disabled: boolean;
  accent: string;
  onChange: (draft: CommunityPollDraft) => void;
  onRemove: () => void;
};

export default function CommunityPollEditor({ draft, disabled, accent, onChange, onRemove }: Props) {
  const { colors } = useTheme();
  const inputStyle = [styles.input, { color: colors.textPrimary, borderColor: colors.border }];
  return (
    <View testID="community-poll-editor" style={styles.card}>
      <View style={styles.header}>
        <CommunityPollIcon />
        <AppText preset="caption" color={colors.textPrimary} style={styles.heading}>투표</AppText>
        <Pressable accessibilityRole="button" accessibilityLabel="투표 삭제" disabled={disabled}
          style={styles.remove} onPress={onRemove}>
          <Feather name="x" size={18} color="#000000" accessible={false} />
        </Pressable>
      </View>
      <TextInput accessibilityLabel="투표 질문" placeholder="투표 질문"
        placeholderTextColor={colors.textMuted} style={inputStyle} value={draft.question}
        maxLength={POLL_TEXT_LIMIT} editable={!disabled}
        onChangeText={question => onChange({ ...draft, question })} />
      {draft.options.map((option, index) => (
        <TextInput key={index} accessibilityLabel={`투표 선택지 ${index + 1}`}
          placeholder="선택지를 입력해 주세요" placeholderTextColor={colors.textMuted}
          style={inputStyle} value={option} maxLength={POLL_TEXT_LIMIT} editable={!disabled}
          onChangeText={text => onChange({
            ...draft, options: draft.options.map((old, i) => i === index ? text : old),
          })} />
      ))}
      {draft.options.length < POLL_MAX_OPTIONS && (
        <Pressable testID="community-poll-add-choice" accessibilityRole="button" disabled={disabled} style={styles.add}
          onPress={() => onChange({ ...draft, options: [...draft.options, ''] })}>
          <AppText preset="bodySm" color={accent}>+ 선택지 추가</AppText>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 8, backgroundColor: '#F5F5F5', padding: 12, gap: 8 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  heading: { flex: 1, fontWeight: '600' },
  remove: { width: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  input: {
    minHeight: 48, borderWidth: 1, borderRadius: 8,
    backgroundColor: '#FFFFFF', paddingHorizontal: 12, paddingVertical: 8, fontSize: 14, lineHeight: 20,
  },
  add: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
});
