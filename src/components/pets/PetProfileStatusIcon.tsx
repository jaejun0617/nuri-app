import React from 'react';
import { StyleSheet, Text } from 'react-native';
import Feather from '../icons/NuriFeatherIcon';

export default function PetProfileStatusIcon({ memorial, color }: { memorial: boolean; color: string }) {
  return memorial
    ? <Text accessible={false} importantForAccessibility="no" allowFontScaling={false} style={styles.rainbow}>🌈</Text>
    : <Feather accessible={false} name="heart" size={18} color={color} />;
}

const styles = StyleSheet.create({
  rainbow: { fontSize: 18, includeFontPadding: false },
});
