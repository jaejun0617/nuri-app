import React, { useEffect, useState } from 'react';
import { useIsFocused } from '@react-navigation/native';
import CommunityDiscussionContent from './CommunityDiscussionContent';

export default function CommunityDetailScreen() {
  const focused = useIsFocused();
  const [visited, setVisited] = useState(focused);
  useEffect(() => {
    if (focused) setVisited(true);
  }, [focused]);
  // A cold-restored parent must not race the visible comments' protected load.
  // Once opened, keep it mounted behind comments as in normal navigation.
  if (!focused && !visited) return null;
  return <CommunityDiscussionContent mode="post" />;
}
