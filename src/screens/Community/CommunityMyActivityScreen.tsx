import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useTheme } from 'styled-components/native';
import AppText from '../../app/ui/AppText';
import CommunityBackButton from './CommunityBackButton';
import { useEntryAwareBackAction } from '../../hooks/useEntryAwareBackAction';
import type { RootStackParamList } from '../../navigation/RootNavigator';
import { activityTabs, readActivityPage, type ActivityRow, type ActivityTab } from '../../services/community/myActivity';
import { myActivityEnabled } from '../../services/community/myActivityBuild';
import { useAuthStore } from '../../store/authStore';
import { openMoreDrawer } from '../../store/uiStore';

type Props = NativeStackScreenProps<RootStackParamList, 'CommunityMyActivity'>;
const tabs = Object.keys(activityTabs) as ActivityTab[];
const emptyMessage = { posts: '작성한 글이 없어요.', comments: '작성한 댓글이 없어요.', commented: '댓글을 단 게시글이 없어요.' };

function ActivityList({ owner, tab, open }: { owner: string; tab: ActivityTab; open: (row: ActivityRow) => void }) {
  const { colors } = useTheme();
  const [rows, setRows] = useState<ActivityRow[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const active = useRef<AbortController | null>(null);
  const cursor = useRef<ActivityRow | null>(null);
  const more = useRef(true);
  const load = useCallback(async () => {
    if (active.current || !more.current) return;
    const request = new AbortController();
    active.current = request;
    const current = () => !request.signal.aborted && useAuthStore.getState().session?.user.id === owner;
    setStatus('loading');
    try {
      const page = await readActivityPage(owner, tab, cursor.current, request.signal);
      if (!current()) return;
      more.current = page.more;
      cursor.current = page.rows[page.rows.length - 1] ?? null;
      setRows(prev => {
        const ids = new Set(prev.map(item => item.id));
        return [...prev, ...page.rows.filter(item => !ids.has(item.id))];
      });
      setStatus('ready');
    } catch (error) {
      if (myActivityEnabled && current() && error instanceof Error) {
        // Only diagnostic categories, never the URL, account, token or row contents.
        const code = ['ACTIVITY_SESSION_CHANGED', 'ACTIVITY_UNAVAILABLE', 'ACTIVITY_READ_FAILED',
          'INVALID_ACTIVITY', 'INVALID_CURSOR'].find(value => value === error.message) ??
          (/abort|signal/i.test(error.message) ? 'SIGNAL' : /fetch|network/i.test(error.message) ? 'NETWORK' :
            error instanceof TypeError ? 'TYPE' : 'UNCLASSIFIED');
        const locations = (error.stack ?? '').split('\n').slice(1, 5)
          .map(frame => frame.match(/:(\d+):(\d+)\)?$/)?.slice(1).join(':')).filter(Boolean);
        console.info('NURI_ACTIVITY_READ', tab, code, locations.join(','));
      }
      if (current()) setStatus('error');
    } finally {
      if (active.current === request) active.current = null;
    }
  }, [owner, tab]);
  useEffect(() => {
    load().catch(() => {});
    return () => { active.current?.abort(); active.current = null; };
  }, [load]);
  return <FlatList data={rows} keyExtractor={item => item.id}
    onEndReached={() => { if (status === 'ready') load().catch(() => {}); }}
    renderItem={({ item }) => <Pressable accessibilityRole="button" onPress={() => open(item)}
      style={[styles.row, { borderColor: colors.border }]}>
      <AppText style={{ color: colors.textPrimary }}>{item.comment ?? item.title}</AppText>
      {item.comment !== null && <AppText preset="caption" style={{ color: colors.textMuted }}>{item.title}</AppText>}
    </Pressable>}
    ListEmptyComponent={status === 'ready' ? <AppText style={styles.state}>{emptyMessage[tab]}</AppText> : undefined}
    ListFooterComponent={status === 'loading' ? <ActivityIndicator style={styles.state} color={colors.brand} /> :
      status === 'error' ? <Pressable accessibilityRole="button" style={styles.state} onPress={load}>
        <AppText>목록을 불러오지 못했어요. 다시 시도</AppText></Pressable> : undefined} />;
}

function PersonalTabs({ owner, navigation }: { owner: string; navigation: Props['navigation'] }) {
  const [tab, setTab] = useState<ActivityTab>('posts');
  const { colors } = useTheme();
  return <>
    <View style={styles.tabs}>{tabs.map(key => <Pressable key={key} accessibilityRole="tab"
      accessibilityState={{ selected: tab === key }} onPress={() => setTab(key)}
      style={[styles.tab, { borderColor: key === tab ? colors.brand : colors.border }]}>
      <AppText style={{ color: key === tab ? colors.brand : colors.textPrimary }}>{activityTabs[key]}</AppText>
    </Pressable>)}</View>
    <ActivityList key={tab} owner={owner} tab={tab} open={item => {
      if (useAuthStore.getState().session?.user.id !== owner) return;
      if (tab === 'comments') navigation.push('CommunityComments', { postId: item.postId, commentId: item.id });
      else navigation.push('CommunityDetail', { postId: item.postId });
    }} />
  </>;
}

export default function CommunityMyActivityScreen({ navigation, route }: Props) {
  const owner = useAuthStore(s => s.isLoggedIn ? s.session?.user.id : null);
  const { colors } = useTheme();
  const back = useEntryAwareBackAction({
    entrySource: route.params?.entrySource, onHome: navigation.goBack, onFallback: navigation.goBack,
    onMore: () => { navigation.goBack(); requestAnimationFrame(() => openMoreDrawer()); },
  });
  const headerLeft = useCallback(() => <CommunityBackButton onPress={back} color={colors.textPrimary} />, [back, colors.textPrimary]);
  useLayoutEffect(() => {
    navigation.setOptions({ headerLeft, headerStyle: { backgroundColor: colors.surfaceElevated } });
  }, [headerLeft, colors.surfaceElevated, navigation]);
  return <SafeAreaView edges={['bottom']} style={[styles.screen, { backgroundColor: colors.surfaceElevated }]}>
    {owner ? <PersonalTabs key={owner} owner={owner} navigation={navigation} /> : <AppText style={styles.state}>로그인이 필요해요.</AppText>}
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 }, tabs: { flexDirection: 'row', paddingHorizontal: 12 },
  tab: { flex: 1, minHeight: 48, padding: 6, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 2 },
  row: { minHeight: 48, paddingHorizontal: 16, paddingVertical: 12, gap: 4, borderBottomWidth: StyleSheet.hairlineWidth },
  state: { padding: 16, alignSelf: 'center' },
});
