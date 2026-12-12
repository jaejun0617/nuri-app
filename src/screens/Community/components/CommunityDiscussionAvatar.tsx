import React, { memo, useMemo, useState } from 'react';
import { Image, Platform, View } from 'react-native';
import FastImage from 'react-native-fast-image';
import { useTheme } from 'styled-components/native';
import Feather from '../../../components/icons/NuriFeatherIcon';
import { communitySubmissionImage } from '../../../services/community/submission';
import type { SubmissionAvatar } from '../../../services/community/submissionDiscussion';
import { styles } from '../CommunityDetailScreen.styles';

function CommunityDiscussionAvatar({ uri }: { uri: string | null }) {
  const { colors } = useTheme();
  const source = useMemo(
    () => (uri ? { uri, priority: FastImage.priority.normal } : null),
    [uri],
  );

  return source ? (
    <FastImage
      source={source}
      style={[styles.commentAvatar, { borderColor: colors.border }]}
      resizeMode={FastImage.resizeMode.cover}
      accessible={false}
    />
  ) : (
    <View
      style={[
        styles.commentAvatarFallback,
        { backgroundColor: colors.surface, borderColor: colors.border },
      ]}
      accessible={false}
    >
      <Feather name="user" size={14} color={colors.textMuted} accessible={false} />
    </View>
  );
}

export default memo(CommunityDiscussionAvatar);

function SubmissionImage({ photo, owner, marker }: {
  photo: SubmissionAvatar; owner: string; marker: 'post' | 'comment' | 'reply';
}) {
  const { colors } = useTheme();
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const source = photo.kind === 'public' ? communitySubmissionImage(owner, photo.mediaId) : null;
  const privateArt = photo.kind === 'private' && Platform.OS === 'android';
  const markerId = `submission-${marker}-${privateArt ? 'private' : 'public'}`;
  const showImage = !failed && (source !== null || privateArt);
  return (
    <View testID={loaded && showImage ? markerId : undefined}
      style={[styles.submissionAvatar, { backgroundColor: colors.surface }]} accessible={false}>
      {!showImage ? <Feather name="user" size={16} color={colors.textMuted} accessible={false} /> : source ? (
        <FastImage source={{ ...source, cache: FastImage.cacheControl.web }} style={styles.submissionAvatarImage}
          resizeMode={FastImage.resizeMode.cover}
          onLoad={() => setLoaded(true)} onError={() => setFailed(true)} accessible={false} />
      ) : (
        <Image source={require('../../../assets/community/waving-neighbor.png')} style={styles.submissionAvatarImage} resizeMode="cover"
          onLoad={() => setLoaded(true)} onError={() => setFailed(true)} accessible={false} />
      )}
    </View>
  );
}

export function SubmissionDiscussionAvatar({ photo, owner, marker }: {
  photo: SubmissionAvatar; owner: string; marker: 'post' | 'comment' | 'reply';
}) {
  return <SubmissionImage key={photo.kind === 'public' ? `${owner}:${photo.mediaId}` : `${owner}:${photo.kind}`}
    photo={photo} owner={owner} marker={marker} />;
}
