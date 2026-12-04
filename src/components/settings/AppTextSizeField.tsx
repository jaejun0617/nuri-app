import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { useTheme } from 'styled-components/native';
import AppText from '../../app/ui/AppText';
import { APP_TEXT_SCALES, APP_TEXT_SIZE_LABEL, type AppTextScale } from '../../services/local/appTextSize';
import Feather from '../icons/NuriFeatherIcon';

type Props = {
  value: AppTextScale;
  disabled: boolean;
  onSelect: (scale: AppTextScale) => void;
};

export default function AppTextSizeField({ value, disabled, onSelect }: Props) {
  const { colors } = useTheme();
  return (
    <View style={styles.field}>
      <AppText preset="unifiedLabel">글자 크기</AppText>
      <View style={styles.options} accessibilityRole="radiogroup" accessibilityLabel="글자 크기">
        {APP_TEXT_SCALES.map(scale => {
          const checked = value === scale;
          const label = APP_TEXT_SIZE_LABEL[scale];
          return (
            <TouchableOpacity
              key={scale}
              accessibilityRole="radio"
              accessibilityLabel={`글자 크기 ${label}`}
              accessibilityState={{ checked, disabled }}
              disabled={disabled}
              onPress={() => { if (!checked) onSelect(scale); }}
              style={[styles.option, { borderColor: checked ? colors.brand : colors.border }]}
            >
              <AppText preset="unifiedBody" style={styles.label}>{label}</AppText>
              {checked && <Feather name="check" size={16} color={colors.brand} />}
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 8 },
  options: { flexDirection: 'row', gap: 8 },
  option: {
    flex: 1, minWidth: 0, minHeight: 48, paddingVertical: 8, paddingHorizontal: 8,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4,
    borderRadius: 8, borderWidth: 1,
  },
  label: { flexShrink: 1, textAlign: 'center' },
});
