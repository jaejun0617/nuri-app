import React from 'react';
import { Image, useWindowDimensions } from 'react-native';

const drawings = {
  delete: { source: require('../../assets/modals/delete.png'), ratio: 321 / 204 },
  discard: { source: require('../../assets/modals/discard.png'), ratio: 421 / 204 },
  retry: { source: require('../../assets/modals/retry.png'), ratio: 434 / 204 },
  schedule: { source: require('../../assets/modals/schedule.png'), ratio: 427 / 229 },
} as const;

export default function NoticeArtwork({ name }: { name: keyof typeof drawings }) {
  const { width, height } = useWindowDimensions();
  const { source, ratio } = drawings[name];
  const artWidth = Math.min(144, width * 0.42, height * 0.15 * ratio);
  return <Image testID={`notice-art-${name}`} accessible={false} importantForAccessibility="no"
    resizeMode="contain" source={source} style={{ alignSelf: 'center', width: artWidth, height: artWidth / ratio }} />;
}
