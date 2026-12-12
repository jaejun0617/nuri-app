import React, { useEffect, useState } from 'react';
import { useIsFocused, useRoute } from '@react-navigation/native';
import type { RootScreenRoute } from '../../navigation/types';
import { communitySubmissionEnabled } from '../../services/community/submissionPolicy';
import AppText from '../../app/ui/AppText';
import CommunitySubmissionDetail from './CommunitySubmissionDetail';
import CommunityDiscussionContent from './CommunityDiscussionContent';

export default function CommunityDetailScreen() {
  const focused = useIsFocused();
  const route = useRoute<RootScreenRoute<'CommunityDetail'>>();
  const [visited, setVisited] = useState(focused);
  useEffect(() => {
    if (focused) setVisited(true);
  }, [focused]);
  // A cold-restored parent must not race the visible comments' protected load.
  // Once opened, keep it mounted behind comments as in normal navigation.
  if (!focused && !visited) return null;
  if (route.params?.submissionV1) return communitySubmissionEnabled
    ? <CommunitySubmissionDetail postId={route.params.postId} /> : <AppText>게시글을 볼 수 없어요.</AppText>;
  return <CommunityDiscussionContent mode="post" />;
}
