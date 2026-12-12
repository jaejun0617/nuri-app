import React from 'react';
import { Image, type ImageSourcePropType } from 'react-native';

const artwork: ImageSourcePropType =
  require('../../../assets/community/poll-ballot.png');
const iconSize = { width: 28, height: 28 };

export default function CommunityPollIcon() {
  return (
    <Image source={artwork} style={iconSize} resizeMode="contain"
      accessible={false} accessibilityElementsHidden importantForAccessibility="no" />
  );
}
