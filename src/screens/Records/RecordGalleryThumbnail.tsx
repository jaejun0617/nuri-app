import React, { memo } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import AppText from '../../app/ui/AppText';
import NuriSemanticIcon from '../../components/icons/NuriSemanticIcon';
import OptimizedImage from '../../components/images/OptimizedImage';
import { useSignedMemoryImage } from '../../hooks/useSignedMemoryImage';
import { getRecordCategoryMeta } from '../../services/memories/categoryMeta';
import { formatRecordTimelineMeta } from '../../services/records/date';
import { getTimelinePrimaryMemoryImageSource } from '../../services/records/imageSources';
import type { MemoryRecord } from '../../services/supabase/memories';
import { TIMELINE_DESIGN as C } from '../../theme/timelineDesign';
import type { GalleryThumbnailPriority } from './recordGalleryPresentation';

export const RecordGalleryThumbnail = memo(function RecordGalleryThumbnailView({
  record,
  onOpen,
  contextLabel,
  priority,
}: {
  record: MemoryRecord;
  onOpen?: (record: MemoryRecord) => void;
  contextLabel?: string;
  priority?: GalleryThumbnailPriority;
}) {
  const image = getTimelinePrimaryMemoryImageSource(record);
  const { signedUrl } = useSignedMemoryImage(image.value, {
    variant: image.variant,
    enabled: priority !== 'offscreen',
    defer: priority === 'next',
    trackLoading: priority === undefined,
  });
  const category = getRecordCategoryMeta(record);
  const title = record.title.trim() || category.label;

  return (
    <Pressable
      testID={`record-gallery-thumbnail-${record.id}`}
      accessibilityRole={onOpen ? 'button' : undefined}
      accessibilityLabel={[contextLabel, title, formatRecordTimelineMeta(record)].filter(Boolean).join(', ')}
      onPress={onOpen ? () => onOpen(record) : undefined}
      style={styles.tile}
    >
      {signedUrl && priority !== 'offscreen' ? (
        <OptimizedImage uri={signedUrl} resizeMode="cover" style={styles.image}
          priority={priority === 'visible' ? 'high' : priority === 'next' ? 'low' : undefined} />
      ) : (
        <>
          <NuriSemanticIcon family="material" name={category.icon} size={24} color={C.muted} />
          <AppText preset="unifiedMicro" style={styles.tileTitle} numberOfLines={1}>{title}</AppText>
        </>
      )}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  tile: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 4, borderRadius: 4, overflow: 'hidden', backgroundColor: C.selected },
  image: { width: '100%', height: '100%' },
  tileTitle: { color: C.ink, paddingHorizontal: 4, maxWidth: '100%' },
});
