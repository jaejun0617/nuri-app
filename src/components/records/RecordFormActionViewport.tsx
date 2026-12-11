import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { KeyboardStickyView } from 'react-native-keyboard-controller';
import { PRODUCT_CANVAS_COLOR } from '../../app/theme/tokens/colors';

type Props = {
  action?: React.ReactElement;
  bottomInset?: number;
  compactFooter?: boolean;
  keyboardVisible: boolean;
  children: (focusedInputBottomOffset: number) => React.ReactNode;
};

/** The scroll view owns keyboard space; this footer only follows the keyboard edge. */
export function RecordFormActionViewport({
  action,
  bottomInset = 0,
  compactFooter = false,
  keyboardVisible,
  children,
}: Props) {
  const [footerHeight, setFooterHeight] = useState(0);
  if (!action) return <>{children(0)}</>;

  return (
    <View style={styles.viewport}>
      {children(footerHeight + 8)}
      <KeyboardStickyView
        testID="record-form-save-footer"
        style={[
          styles.footer,
          compactFooter && styles.compactFooter,
          { paddingBottom: keyboardVisible ? 8 : bottomInset + (compactFooter ? 4 : 8) },
        ]}
        onLayout={event => setFooterHeight(event.nativeEvent.layout.height)}
      >
        {action}
      </KeyboardStickyView>
    </View>
  );
}

export const recordFormFooterButton = StyleSheet.create({
  button: { marginTop: 0, height: undefined, minHeight: 52, paddingVertical: 8, elevation: 0, shadowOpacity: 0 },
}).button;

const styles = StyleSheet.create({
  viewport: { flex: 1 },
  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingTop: 8,
    paddingHorizontal: 16,
    backgroundColor: PRODUCT_CANVAS_COLOR,
  },
  compactFooter: { paddingTop: 4 },
});
