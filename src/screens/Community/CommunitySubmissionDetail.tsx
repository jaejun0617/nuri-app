import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../navigation/RootNavigator';
import AppText from '../../app/ui/AppText';
import CtaButton, { CtaText } from '../../app/ui/CtaButton';
import { useCommunityAuth } from '../../hooks/useCommunityAuth';
import {
  readCommunitySubmissionV1,
  readCommunitySubmissionPollV1,
  castCommunitySubmissionVoteV1,
  communitySubmissionImage,
} from '../../services/community/submission';
import CommunityPostPoll from './components/CommunityPostPoll';
import { SubmissionDiscussionAvatar } from './components/CommunityDiscussionAvatar';

type Post = Awaited<ReturnType<typeof readCommunitySubmissionV1>>;
function Detail({ owner, postId }: { owner: string; postId: string }) {
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { requireLogin } = useCommunityAuth();
  const [post, setPost] = useState<Post>();
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  const poll = useCallback(
    (id: string, signal: AbortSignal) =>
      readCommunitySubmissionPollV1(id, owner, signal),
    [owner],
  );
  useEffect(() => {
    const request = new AbortController();
    setFailed(false);
    readCommunitySubmissionV1(owner, postId, request.signal).then(
      value => {
        if (!request.signal.aborted) setPost(value);
      },
      () => {
        if (!request.signal.aborted) setFailed(true);
      },
    );
    return () => request.abort();
  }, [owner, postId, attempt]);
  if (failed)
    return (
      <CtaButton role="neutral" onPress={() => retry(n => n + 1)}>
        <CtaText>다시 불러오기</CtaText>
      </CtaButton>
    );
  if (!post)
    return post === null ? (
      <AppText>게시글을 볼 수 없어요.</AppText>
    ) : (
      <ActivityIndicator />
    );
  return (
    <ScrollView contentContainerStyle={styles.body}>
      <AppText preset="headline">{post.title}</AppText>
      <View style={styles.byline}>
        <SubmissionDiscussionAvatar
          owner={owner}
          photo={post.avatar}
          marker="post"
        />
        <AppText>{post.nickname}</AppText>
      </View>
      <AppText preset="unifiedBody">{post.content}</AppText>
      {post.attachments.map(id => {
        const source = communitySubmissionImage(owner, id);
        return (
          source && (
            <Image
              key={id}
              source={{ ...source, cache: 'reload' }}
              style={styles.photo}
              resizeMode="contain"
            />
          )
        );
      })}
      <CommunityPostPoll
        postId={postId}
        viewerId={owner}
        requireLogin={requireLogin}
        read={poll}
        cast={castCommunitySubmissionVoteV1}
      />
      <CtaButton
        role="neutral"
        onPress={() =>
          navigation.navigate('CommunityComments', {
            postId,
            submissionV1: true,
          })
        }
      >
        <CtaText>댓글 보기</CtaText>
      </CtaButton>
    </ScrollView>
  );
}
export default function CommunitySubmissionDetail({
  postId,
}: {
  postId: string;
}) {
  const { currentUserId } = useCommunityAuth();
  const focused = useIsFocused();
  if (!focused) return null;
  return currentUserId ? (
    <Detail
      key={currentUserId + ':' + postId}
      owner={currentUserId}
      postId={postId}
    />
  ) : (
    <AppText>게시글을 볼 수 없어요.</AppText>
  );
}
const styles = StyleSheet.create({
  body: { padding: 16, gap: 12 },
  byline: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  photo: { width: '100%' as const, aspectRatio: 1 },
});
