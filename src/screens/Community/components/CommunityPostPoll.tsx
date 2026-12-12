import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View, type DimensionValue } from 'react-native';
import { useTheme } from 'styled-components/native';
import AppText from '../../../app/ui/AppText';
import CtaButton, { CtaText } from '../../../app/ui/CtaButton';
import { useEffectiveSeason } from '../../../app/providers/SeasonPreferenceProvider';
import Feather from '../../../components/icons/NuriFeatherIcon';
import type { CommunityPoll } from '../../../services/community/poll';
import { getStableAppErrorCode } from '../../../services/app/errors';
import { useAuthStore } from '../../../store/authStore';
import { SEASON_CTA } from '../../../app/theme/ctaPalette';
import CommunityPollIcon from './CommunityPollIcon';

type Props = {
  postId: string;
  viewerId: string | null;
  requireLogin: (action: () => void) => void;
  read: (id: string, signal: AbortSignal) => Promise<CommunityPoll | null>;
  cast: (id: string, option: number, owner: string, signal: AbortSignal) => Promise<CommunityPoll | null>;
};

export default function CommunityPostPoll({
  postId, viewerId, requireLogin, read, cast,
}: Props) {
  const { colors } = useTheme();
  const accent = SEASON_CTA[useEffectiveSeason()].primary;
  const [poll, setPoll] = useState<CommunityPoll | null>(null);
  const [selection, setSelection] = useState<number | null>(null);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const request = useRef<AbortController | null>(null);
  const voting = useRef(false);
  const isCurrent = (signal: AbortSignal) =>
    !signal.aborted && (useAuthStore.getState().session?.user.id ?? null) === viewerId;

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    request.current = controller;
    setError(false);
    setBusy(false);
    read(postId, signal).then(
      value => {
        if (!signal.aborted && (useAuthStore.getState().session?.user.id ?? null) === viewerId) {
          setPoll(value);
        }
      },
      () => {
        if (!signal.aborted && (useAuthStore.getState().session?.user.id ?? null) === viewerId) {
          setError(true);
        }
      },
    );
    return () => controller.abort();
  }, [postId, read, refresh, viewerId]);

  const submit = () => {
    if (!viewerId || selection === null || voting.current || !request.current) return;
    const { signal } = request.current;
    if (!isCurrent(signal)) return;
    voting.current = true;
    setError(false);
    setBusy(true);
    cast(postId, selection, viewerId, signal)
      .then(value => {
        if (isCurrent(signal)) setPoll(value);
      })
      .catch((cause: unknown) => {
        if (!isCurrent(signal)) return;
        switch (getStableAppErrorCode(cause)) {
          case 'community_poll_unavailable':
            setPoll(null);
            break;
          case 'community_poll_already_voted':
            setPoll(null);
            setRefresh(value => value + 1);
            break;
          default:
            setError(true);
            break;
        }
      })
      .finally(() => {
        voting.current = false;
        if (isCurrent(signal)) setBusy(false);
      });
  };

  if (!poll) {
    return error ? (
      <CtaButton role="neutral" onPress={() => setRefresh(value => value + 1)}>
        <CtaText>투표를 불러오지 못했어요. 다시 시도</CtaText>
      </CtaButton>
    ) : null;
  }
  const { selectedOption, totalVotes } = poll;
  return (
    <View testID="community-detail-poll" style={[styles.card, { borderColor: colors.border }]}>
      <View style={styles.line}>
        <CommunityPollIcon />
        <AppText preset="caption" color={colors.textSecondary}>투표</AppText>
      </View>
      <AppText preset="unifiedLabel" accessibilityRole="header" color={colors.textPrimary}>
        {poll.question}
      </AppText>
      {poll.options.map(option => {
        if (totalVotes !== null) {
          const percentage = Math.round(((option.votes ?? 0) / totalVotes) * 100);
          const barWidth: DimensionValue = `${percentage}%`;
          const own = option.number === selectedOption;
          return (
            <View key={option.number} accessible
              accessibilityLabel={`${option.label}, ${percentage}%${own ? ', 내 선택' : ''}`}>
              <View style={styles.line}>
                <AppText preset="bodySm" style={styles.choice} color={colors.textPrimary}>{option.label}</AppText>
                {own && <Feather name="check" size={16} color={accent} accessible={false} />}
                <AppText preset="caption" color={colors.textPrimary}>{percentage}%</AppText>
              </View>
              <View style={[styles.track, { backgroundColor: colors.surface }]}>
                <View style={[styles.track, { width: barWidth, backgroundColor: `${accent}42` }]} />
              </View>
            </View>
          );
        }
        const checked = selection === option.number;
        return (
          <Pressable key={option.number} testID={`community-poll-choice-${option.number}`}
            accessibilityRole="radio" accessibilityState={{ checked, disabled: busy }}
            disabled={busy}
            onPress={() => setSelection(option.number)}
            style={[styles.line, styles.option, { backgroundColor: checked ? `${accent}17` : '#FFFFFF' }]}>
            <View style={[styles.radio, { borderColor: checked ? accent : colors.textSecondary }]}>
              {checked && <View style={[styles.dot, { backgroundColor: accent }]} />}
            </View>
            <AppText preset="bodySm" style={styles.choice} color={colors.textPrimary}>{option.label}</AppText>
          </Pressable>
        );
      })}
      {totalVotes === null ? (
        <>
          {error && (
            <AppText preset="caption" accessibilityLiveRegion="polite" color={colors.textPrimary}>
              투표 결과를 확인하지 못했어요. 같은 선택으로 다시 시도해 주세요.
            </AppText>
          )}
          <CtaButton role="primary" variant="seasonAccent" loading={busy}
            disabled={selection === null} onPress={() => requireLogin(submit)}>
            <CtaText>투표하기</CtaText>
          </CtaButton>
        </>
      ) : (
        <AppText preset="caption" color={colors.textSecondary}>총 {totalVotes.toLocaleString()}명 참여</AppText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 8, padding: 12, gap: 8, backgroundColor: '#FFFFFF' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  option: { borderRadius: 8, minHeight: 48, paddingHorizontal: 8, paddingVertical: 8 },
  choice: { flex: 1, minWidth: 0 },
  track: { height: 7, borderRadius: 4 },
  radio: { width: 18, height: 18, borderRadius: 9, borderWidth: 2, justifyContent: 'center', alignItems: 'center' },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
