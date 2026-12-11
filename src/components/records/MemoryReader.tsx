import React from 'react';
import { Platform, requireNativeComponent, View, type NativeSyntheticEvent, type ViewProps } from 'react-native';

type Props = ViewProps & {
  browse: boolean;
  arrival?: 'previous' | 'next';
  onReaderAction: (event: NativeSyntheticEvent<{ action: 'normal' | 'zoomed' | 'previous' | 'next' }>) => void;
};

function PlainReader({ children, style }: Props) {
  return <View style={style}>{children}</View>;
}

export const MemoryReader = Platform.OS === 'android'
  ? requireNativeComponent<Props>('NuriMemoryReader')
  : PlainReader;

export const readerSwipeSubtitle = '본문을 좌우로 밀어 더 많은 추억을 만나보세요.';
