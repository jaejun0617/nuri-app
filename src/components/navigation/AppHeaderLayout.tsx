import React from 'react';
import { StyleSheet, View, type ViewProps } from 'react-native';
import AppText from '../../app/ui/AppText';
import { APP_HEADER } from './headerAppearance';
import { HeaderDescriptionButton, HeaderHelpIntroContext } from './HeaderHelpButton';

type Props = ViewProps & {
  subtitle: string | null;
  horizontalInset?: number;
  topInset?: number;
  background?: React.ReactNode;
  /** true reuses an existing help action. A string adds a new one. */
  descriptionHelp?: true | string;
  endPlaceholder?: React.ReactNode;
  /** Widths of the existing leading and trailing slots, excluding injected help. */
  balanceHelpTitle?: { start: number; end?: number };
};

/** Owns header spacing only; existing actions, inset ownership and routing stay outside. */
export function AppHeaderLayout({
  children, style, subtitle, horizontalInset = 12, topInset, background,
  descriptionHelp, endPlaceholder, balanceHelpTitle, ...props
}: Props) {
  const intro = descriptionHelp ? subtitle : null;
  const addsHelp = Boolean(intro) && typeof descriptionHelp === 'string';
  // Reserve equal space on either side of the title without moving the edge actions.
  const difference = addsHelp && balanceHelpTitle
    ? APP_HEADER.targetSize + (balanceHelpTitle.end ?? 0) - balanceHelpTitle.start
    : 0;
  const [leading, ...rest] = difference > 0 ? React.Children.toArray(children) : [];
  return (
    <View {...props} style={[style, styles.root, { paddingHorizontal: horizontalInset }, topInset !== undefined && { paddingTop: topInset + APP_HEADER.topGap }]}>
      {background}
      <HeaderHelpIntroContext.Provider value={intro}>
        <View style={styles.row}>
          {difference > 0 ? <>
            {leading}
            <View testID="app-header-balance-start" style={{ width: difference }} />
            {rest}
          </> : children}
          {difference < 0 && <View testID="app-header-balance-end" style={{ width: -difference }} />}
          {intro && typeof descriptionHelp === 'string'
            ? <HeaderDescriptionButton title={descriptionHelp} body={[intro]} />
            : endPlaceholder}
        </View>
      </HeaderHelpIntroContext.Provider>
      {subtitle !== null && intro === null && <HeaderSubtitle>{subtitle}</HeaderSubtitle>}
    </View>
  );
}

export function HeaderSubtitle({ children }: { children: string }) {
  return <AppText testID="app-header-subtitle" preset="unifiedBody" styleOverridesPreset
    style={styles.subtitle}>{children}</AppText>;
}

const styles = StyleSheet.create({
  root: { flexDirection: 'column', alignItems: 'stretch', gap: 0, height: 'auto', paddingBottom: 7 },
  row: { minHeight: APP_HEADER.targetSize, flexDirection: 'row', alignItems: 'center' },
  subtitle: { ...APP_HEADER.subtitle, textAlign: 'center', marginTop: 2, flexShrink: 1 },
});
