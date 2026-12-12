import React from 'react';
import { Image, type ImageSourcePropType } from 'react-native';

const artwork: ImageSourcePropType =
  require('../../../assets/community/photo-attachment.png');
const iconSize = { width: 28, height: 28 };

export default function CommunityPhotoAttachmentIcon() {
  return (
    <Image
      source={artwork}
      style={iconSize}
      resizeMode="contain"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no"
    />
  );
}
