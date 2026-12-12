import React from 'react';
import { Image, Pressable, StyleSheet, Switch, View } from 'react-native';
import { useTheme } from 'styled-components/native';
import AppText from '../../../app/ui/AppText';
import type { AuthorVisibility } from '../../../services/community/submissionPolicy';

const fields = [
  ['publishPhoto', '프로필 사진 공개'],
  ['publishNickname', '닉네임 공개'],
] as const;

export default function CommunityAuthorVisibilityFields({
  value, disabled, accent, onChange, avatarUri, onPickAvatar, onRemoveAvatar,
}: {
  value: AuthorVisibility;
  disabled: boolean;
  accent: string;
  onChange: (field: keyof AuthorVisibility, value: boolean) => void;
  avatarUri: string | null;
  onPickAvatar: () => void;
  onRemoveAvatar: () => void;
}) {
  const { colors } = useTheme();
  return (
    <View>
      {fields.map(([key, label]) => (
        <View key={key} style={[styles.row, { borderColor: colors.border }]}>
          <AppText preset="body" style={styles.label}>{label}</AppText>
          <AppText preset="caption" color={colors.textSecondary} style={styles.state}>
            {value[key] ? '공개' : '비공개'}
          </AppText>
          <Switch testID={`community-author-${key}`} accessibilityLabel={label}
            disabled={disabled} value={value[key]} trackColor={{ false: colors.border, true: accent }}
            onValueChange={next => onChange(key, next)} />
        </View>
      ))}
      <View style={[styles.row, { borderColor: colors.border }]}>
        <Pressable accessibilityRole="button" disabled={disabled} onPress={onPickAvatar}
          style={styles.pick} testID="community-author-pick-avatar">
          {avatarUri ? <Image source={{ uri: avatarUri }} style={styles.avatar} accessible={false} /> : null}
          <AppText preset="bodySm" color={accent} style={styles.label}>
            {avatarUri ? '프로필 사진 바꾸기' : '프로필 사진 선택'}
          </AppText>
        </Pressable>
        {avatarUri ? (
          <Pressable accessibilityRole="button" disabled={disabled} onPress={onRemoveAvatar} style={styles.remove}>
            <AppText preset="bodySm">선택 취소</AppText>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row', alignItems: 'center', minHeight: 48, gap: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  label: { flex: 1, minWidth: 0 },
  state: { flexShrink: 0 },
  pick: { flex: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8 },
  remove: { minHeight: 48, justifyContent: 'center' },
  avatar: { width: 32, height: 32, borderRadius: 16 },
});
