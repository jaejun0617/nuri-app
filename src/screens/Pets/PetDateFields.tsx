import React, { type PropsWithChildren } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

export function PetDateRow({ children }: PropsWithChildren) {
  return <View style={styles.row}>{children}</View>;
}

export function PetDateColumn({ children }: PropsWithChildren) {
  const { fontScale } = useWindowDimensions();
  // Reserve ten date characters and the control padding before sharing a row.
  return <View style={[styles.column, { flexBasis: 32 + 88 * fontScale }]}>{children}</View>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  column: { flexGrow: 1, flexShrink: 1, gap: 7 },
});
