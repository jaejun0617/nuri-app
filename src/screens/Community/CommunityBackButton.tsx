import React from 'react';
import { StyleSheet, TouchableOpacity } from 'react-native';
import Feather from '../../components/icons/NuriFeatherIcon';
import { APP_HEADER } from '../../components/navigation/headerAppearance';

export default function CommunityBackButton({ onPress, color = '#243042' }: { onPress: () => void; color?: string }) {
  return <TouchableOpacity accessibilityRole="button" accessibilityLabel="뒤로가기"
    onPress={onPress} activeOpacity={0.88} style={styles.button} hitSlop={15}>
    <Feather name="chevron-left" size={APP_HEADER.backIconSize} color={color} />
  </TouchableOpacity>;
}

const styles = StyleSheet.create({
  button: { width: APP_HEADER.targetSize, height: APP_HEADER.targetSize, alignItems: 'center', justifyContent: 'center' },
});
