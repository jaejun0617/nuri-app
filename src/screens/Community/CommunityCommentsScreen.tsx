import React from 'react';
import { useRoute } from '@react-navigation/native';
import type { RootScreenRoute } from '../../navigation/types';
import AppText from '../../app/ui/AppText';
import { communitySubmissionEnabled } from '../../services/community/submissionPolicy';
import CommunityDiscussionContent from './CommunityDiscussionContent';
import CommunityProtectedCommentsContent from './CommunityProtectedCommentsContent';

export default function CommunityCommentsScreen() {
  const { params } = useRoute<RootScreenRoute<'CommunityComments'>>();
  if (params?.submissionV1) return communitySubmissionEnabled ? <CommunityProtectedCommentsContent />
    : <AppText>이 대화를 볼 수 없어요.</AppText>;
  return <CommunityDiscussionContent mode="comments" />;
}
