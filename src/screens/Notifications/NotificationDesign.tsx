import { APP_HEADER } from '../../components/navigation/headerAppearance';
import LavenderCtaFill from '../../app/ui/LavenderCtaFill';
import { LAVENDER_CTA } from '../../app/theme/tokens/productAccent';
import { AppHeaderLayout } from '../../components/navigation/AppHeaderLayout';
import React, { memo } from 'react';
import {
  ActivityIndicator,
  Image,
  ScrollView,
  StatusBar,
  StyleSheet,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import {
  PRODUCT_CANVAS_COLOR,
  PRODUCT_CANVAS_GRADIENT_COLORS,
} from '../../app/theme/tokens/colors';
import { MenuGlassSurface } from '../../components/common/MenuGlassSurface';
import styled from 'styled-components/native';
import AppText from '../../app/ui/AppText';
import Feather from '../../components/icons/NuriFeatherIcon';
import type {
  NotificationCategory,
  UserNotificationItem,
} from '../../services/notifications/userNotifications';
import {
  isNotificationRead,
  notificationDetailDate,
  notificationRelativeTime,
  type NotificationListRow,
} from '../../services/notifications/notificationPresentation';

export const notificationColors = {
  ink: '#140D2B',
  muted: '#8C889E',
  purple: '#8057DB',
  border: '#EAE3FC',
  background: PRODUCT_CANVAS_COLOR,
} as const;
export const notificationArt = {
  empty: require('../../assets/notifications/empty-inbox.png'),
  memory: require('../../assets/notifications/news-memory.png'),
  news: require('../../assets/notifications/category-news.png'),
  community: require('../../assets/notifications/category-community.png'),
  schedule: require('../../assets/notifications/category-schedule.png'),
  activity: require('../../assets/notifications/category-activity.png'),
  record: require('../../assets/notifications/category-record.png'),
};
const categoryLabels: Record<NotificationCategory, string> = {
  news: '누리 소식',
  community: '커뮤니티',
  schedule: '일정',
  activity: '활동',
  record: '기록',
};
const categoryColors: Record<NotificationCategory, string> = {
  news: '#8057DB',
  community: '#526CC6',
  schedule: '#CC4C91',
  activity: '#51883B',
  record: '#8251CA',
};
const Canvas = styled.View`
  flex: 1;
  background-color: ${notificationColors.background};
`;

export function NotificationCanvas({
  children,
  top,
  bottom,
}: {
  children: React.ReactNode;
  top: number;
  bottom?: number;
}) {
  return (
    <Canvas style={{ paddingTop: top, paddingBottom: bottom }}>
      <StatusBar barStyle="dark-content" />
      <LinearGradient
        pointerEvents="none"
        colors={[...PRODUCT_CANVAS_GRADIENT_COLORS]}
        style={StyleSheet.absoluteFill}
      />
      {children}
    </Canvas>
  );
}
export function NotificationHeader({
  title,
  onBack,
  empty = false,
  count = 0,
}: {
  title: string;
  onBack: () => void;
  empty?: boolean;
  count?: number;
}) {
  return (
    <AppHeaderLayout
      descriptionHelp={empty ? undefined : title + ' 안내'}
      balanceHelpTitle={{ start: styles.back.width }}
      endPlaceholder={<View style={styles.back} />}
      subtitle={
        empty
          ? `읽지 않은 알림 ${count}개`
          : title === '알림 상세'
          ? '도착한 소식의 내용을 확인해요'
          : '아이와 누리의 새로운 소식을 모았어요'
      }
    >
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel="뒤로가기"
        onPress={onBack}
        style={styles.back}
      >
        <Feather
          name="chevron-left"
          size={APP_HEADER.backIconSize}
          color={notificationColors.ink}
        />
      </TouchableOpacity>
      <AppText
        styleOverridesPreset
        preset="screenTitle"
        style={[
          [styles.headerTitle, { flex: 1, textAlign: 'center' }],
          APP_HEADER.title,
        ]}
      >
        {title}
      </AppText>
    </AppHeaderLayout>
  );
}
export function EmptyNotificationInbox() {
  return (
    <View style={styles.emptyWrap}>
      <View style={styles.emptyBundle}>
        <Image
          source={notificationArt.empty}
          style={styles.emptyArt}
          resizeMode="contain"
          accessibilityIgnoresInvertColors
        />
        <AppText preset="titleMd" style={styles.emptyTitle}>
          아직 새 알림이 없어요
        </AppText>
        <AppText preset="bodySm" style={styles.emptyBody}>
          {'중요한 안내가 생기면\n이곳에 차분히 모아둘게요.'}
        </AppText>
      </View>
    </View>
  );
}
function NotificationGroupView<T extends NotificationListRow>({
  label,
  items,
  now,
  timeZone,
  onPress,
  onDelete,
  disabled = false,
}: {
  label: string;
  items: T[];
  now: Date;
  timeZone: string;
  onPress: (item: T) => void;
  onDelete?: (item: T) => void;
  disabled?: boolean;
}) {
  return (
    <View style={styles.group}>
      <AppText preset="sectionTitle" style={styles.groupTitle}>
        {label}
      </AppText>
      <View
        style={[
          styles.groupCard,
          items.some(item => !isNotificationRead(item)) && styles.unreadCard,
        ]}
      >
        <MenuGlassSurface radius={20} />
        {items.map((item, index) => {
          const category = item.category ?? 'news';
          return (
            <View key={`${item.source}:${item.id}`} style={styles.rowContainer}>
              <TouchableOpacity
                testID={`notification-open-${item.source}-${item.id}`}
                accessibilityRole="button"
                accessibilityLabel={`${categoryLabels[category]}, ${
                  item.title
                }${isNotificationRead(item) ? '' : ', 읽지 않음'}`}
                activeOpacity={0.75}
                disabled={disabled}
                accessibilityState={{ disabled }}
                onPress={() => onPress(item)}
                style={styles.row}
              >
                <Image
                  source={notificationArt[category]}
                  style={styles.categoryArt}
                  resizeMode="contain"
                />
                <View style={styles.rowText}>
                  <AppText preset="caption" style={styles.meta}>
                    <AppText
                      preset="caption"
                      style={[styles.meta, { color: categoryColors[category] }]}
                    >
                      {categoryLabels[category]}
                    </AppText>
                    {'  ·  '}
                    {notificationRelativeTime(
                      item.availableAt ?? item.createdAt,
                      now,
                      timeZone,
                    )}
                  </AppText>
                  <AppText preset="bodyStrong" style={styles.rowTitle}>
                    {item.title}
                  </AppText>
                  {item.body ? (
                    <AppText
                      preset="bodySm"
                      style={styles.preview}
                      numberOfLines={2}
                    >
                      {item.body}
                    </AppText>
                  ) : null}
                </View>
                <View style={styles.rowTrailing}>
                  {!isNotificationRead(item) ? (
                    <View
                      accessibilityLabel="읽지 않음"
                      style={styles.unreadDot}
                    />
                  ) : null}
                  <Feather name="chevron-right" size={20} color="#A5A0B7" />
                </View>
              </TouchableOpacity>
              {onDelete ? (
                <TouchableOpacity
                  testID={`notification-delete-${item.source}-${item.id}`}
                  accessibilityRole="button"
                  accessibilityLabel={`${item.title}, 알림 삭제`}
                  accessibilityState={{ disabled }}
                  disabled={disabled}
                  onPress={() => onDelete(item)}
                  style={styles.deleteAction}
                >
                  <Feather
                    name="trash-2"
                    size={19}
                    color={notificationColors.muted}
                  />
                </TouchableOpacity>
              ) : null}
              {index < items.length - 1 ? (
                <View style={styles.divider} />
              ) : null}
            </View>
          );
        })}
      </View>
    </View>
  );
}
export const NotificationGroup = memo(
  NotificationGroupView,
) as typeof NotificationGroupView;
export function NotificationState({
  message,
  retry,
  loading = false,
}: {
  message: string;
  retry?: () => void;
  loading?: boolean;
}) {
  return (
    <View style={styles.state}>
      {loading ? <ActivityIndicator color={notificationColors.purple} /> : null}
      <AppText preset="bodySm" style={styles.stateText}>
        {message}
      </AppText>
      {retry ? (
        <TouchableOpacity
          accessibilityRole="button"
          onPress={retry}
          style={styles.retry}
        >
          <AppText preset="bodyStrong" color={notificationColors.purple}>
            다시 불러오기
          </AppText>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}
export function NotificationDetailDesign({
  item,
  bottom,
  onAction,
  busy = false,
  readError,
  onRetryRead,
}: {
  item: UserNotificationItem;
  bottom: number;
  onAction: () => void;
  busy?: boolean;
  readError?: boolean;
  onRetryRead?: () => void;
}) {
  const { width, fontScale } = useWindowDimensions();
  const reflowIllustration = width < 340 || fontScale > 1.25;
  const payload = item.payload ?? {};
  const month =
    typeof payload.month === 'string' &&
    /^\d{4}-(0[1-9]|1[0-2])$/.test(payload.month)
      ? payload.month
      : null;
  const monthly = payload.layout === 'monthly_news' && Boolean(month);
  const monthLabel = month ? `${Number(month.slice(5))}월` : '';
  const date = notificationDetailDate(
    item.createdAt,
    item.timeZone ?? 'Asia/Seoul',
  );
  const available = item.actionTarget?.kind !== 'unavailable';
  return (
    <ScrollView
      contentContainerStyle={[
        styles.detailContent,
        { paddingBottom: bottom + 30 },
      ]}
    >
      <View style={styles.chipRow}>
        <View style={styles.chip}>
          <AppText preset="bodyStrong" color="#45317C">
            {categoryLabels[item.category ?? 'news']}
          </AppText>
        </View>
        <AppText preset="bodySm" color={notificationColors.muted}>
          {item.readAt ? '읽음' : readError ? '읽음 저장 실패' : '확인 중'}
        </AppText>
      </View>
      <AppText preset="titleLg" style={styles.detailTitle}>
        {monthly
          ? item.title.replace(' 도착했어요', '\n도착했어요')
          : item.title}
      </AppText>
      <AppText preset="bodySm" style={styles.detailDate}>
        {date}
      </AppText>
      <View style={styles.detailRule} />
      <View style={styles.bodyCard}>
        <MenuGlassSurface radius={24} />
        {monthly ? (
          <>
            <Image
              source={notificationArt.memory}
              style={[
                styles.memoryArt,
                reflowIllustration && styles.memoryArtFlow,
              ]}
              resizeMode="contain"
            />
            <View
              style={[
                styles.cardHeading,
                reflowIllustration && styles.cardHeadingFlow,
              ]}
            >
              <View style={styles.headingLine}>
                <AppText preset="titleMd" style={styles.cardHeadingText}>
                  누리와{' '}
                </AppText>
                <View style={styles.marker}>
                  <AppText preset="titleMd" style={styles.cardHeadingText}>
                    함께 남긴
                  </AppText>
                </View>
              </View>
              <AppText preset="titleMd" style={styles.cardHeadingText}>
                {monthLabel}의 순간들
              </AppText>
            </View>
            <AppText preset="body" style={styles.cardBody}>
              {
                '산책길에서 만난 풍경,\n집에서 함께 쉰 평범한 하루까지.\n누리와 함께 남긴 기록을 돌아보세요.'
              }
            </AppText>
            <AppText preset="bodySm" style={styles.cardSecondary}>
              {
                '타임라인에 남긴 사진과 일기를\n‘이번 달 누리 일기’에서 모아볼 수 있어요.'
              }
            </AppText>
          </>
        ) : (
          <AppText preset="body" style={styles.genericBody}>
            {item.body}
          </AppText>
        )}
      </View>
      {readError ? (
        <TouchableOpacity
          accessibilityRole="button"
          onPress={onRetryRead}
          style={styles.retry}
        >
          <AppText preset="bodySm" color={notificationColors.purple}>
            읽음 상태 다시 저장
          </AppText>
        </TouchableOpacity>
      ) : null}
      {available ? (
        <TouchableOpacity
          testID="notification-detail-confirm"
          accessibilityRole="button"
          disabled={busy}
          accessibilityState={{ disabled: Boolean(busy), busy: Boolean(busy) }}
          onPress={onAction}
          style={styles.cta}
        >
          <LavenderCtaFill radius={40} />
          <AppText
            preset="sectionTitle"
            color={LAVENDER_CTA.text}
            style={{ textAlign: 'center' }}
          >
            {busy
              ? '확인 중'
              : monthly
              ? '이번 달 일기 보기'
              : item.actionTarget?.kind === 'notification_detail'
              ? '확인'
              : '관련 내용 보기'}
          </AppText>
        </TouchableOpacity>
      ) : (
        <AppText preset="bodySm" style={styles.stateText}>
          삭제되었거나 접근할 수 없는 대상이에요.
        </AppText>
      )}
    </ScrollView>
  );
}
const styles = StyleSheet.create({
  header: { height: 62, marginHorizontal: 16, justifyContent: 'center' },
  emptyHeader: { height: 86 },
  emptyBack: { position: 'absolute', top: 3 },
  emptyHeading: { top: 12 },
  emptyHeaderTitle: { ...APP_HEADER.title },
  back: {
    width: 48,
    height: 48,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1,
  },
  centerHeading: {
    position: 'absolute',
    left: 48,
    right: 48,
    alignItems: 'center',
  },
  leftHeading: { position: 'absolute', left: 54, right: 0 },
  headerTitle: { ...APP_HEADER.title },
  emptySummary: {
    fontSize: 12,
    lineHeight: 18,
    color: notificationColors.muted,
    marginTop: 2,
  },
  emptyWrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 104,
  },
  emptyBundle: { alignItems: 'center', width: '100%' },
  emptyArt: { width: 162, height: 110 },
  emptyTitle: {
    marginTop: 14,
    fontSize: 21,
    lineHeight: 30,
    textAlign: 'center',
    color: notificationColors.ink,
  },
  emptyBody: {
    marginTop: 10,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    color: notificationColors.muted,
  },
  group: { marginBottom: 30 },
  groupTitle: {
    marginBottom: 10,
    fontSize: 18,
    lineHeight: 20,
    color: notificationColors.ink,
  },
  groupCard: {
    backgroundColor: 'transparent',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.78)',
  },
  unreadCard: { borderColor: notificationColors.purple },
  rowContainer: { flexDirection: 'row', alignItems: 'center' },
  deleteAction: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 4,
  },
  row: {
    flex: 1,
    paddingHorizontal: 16,
    paddingVertical: 14,
    minHeight: 83,
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  categoryArt: {
    width: 44,
    height: 44,
    marginRight: 16,
    marginTop: 2,
    borderRadius: 14,
  },
  rowText: { flex: 1, minWidth: 0 },
  meta: {
    fontSize: 11,
    lineHeight: 14,
    color: notificationColors.muted,
    marginBottom: 3,
  },
  rowTitle: { fontSize: 14, lineHeight: 19, color: notificationColors.ink },
  preview: {
    fontSize: 12,
    lineHeight: 17,
    color: notificationColors.muted,
    marginTop: 3,
  },
  rowTrailing: {
    width: 22,
    minHeight: 44,
    alignSelf: 'center',
    justifyContent: 'center',
    alignItems: 'flex-end',
    marginLeft: 8,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#8964DB',
    position: 'absolute',
    top: 2,
    right: 18,
  },
  divider: {
    height: 1,
    backgroundColor: '#EEE9F7',
    position: 'absolute',
    bottom: 0,
    left: 16,
    right: 0,
  },
  state: {
    padding: 28,
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
    gap: 12,
  },
  stateText: {
    fontSize: 14,
    lineHeight: 21,
    color: notificationColors.muted,
    textAlign: 'center',
    marginVertical: 12,
  },
  retry: { minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  detailContent: { paddingHorizontal: 21, paddingTop: 18 },
  chipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    backgroundColor: '#EEE7FF',
  },
  detailTitle: { fontSize: 24, lineHeight: 29, color: notificationColors.ink },
  detailDate: { fontSize: 13, lineHeight: 20, marginTop: 4, color: '#A19BAD' },
  detailRule: {
    height: 1,
    backgroundColor: notificationColors.border,
    marginTop: 12,
    marginBottom: 17,
  },
  bodyCard: {
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.78)',
    backgroundColor: 'transparent',
    borderRadius: 24,
    padding: 22,
    minHeight: 318,
    overflow: 'hidden',
  },
  memoryArt: {
    position: 'absolute',
    width: 143,
    height: 145,
    right: 13,
    top: 47,
  },
  cardHeading: { paddingTop: 32, paddingBottom: 29 },
  cardHeadingFlow: { paddingTop: 8, paddingBottom: 24 },
  memoryArtFlow: {
    position: 'relative',
    alignSelf: 'flex-end',
    top: 0,
    right: 0,
  },
  cardHeadingText: {
    fontSize: 23,
    lineHeight: 34,
    color: notificationColors.ink,
  },
  headingLine: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
  marker: {
    backgroundColor: '#E3D4FF',
    borderRadius: 12,
    paddingHorizontal: 4,
  },
  cardBody: { fontSize: 15, lineHeight: 23, color: notificationColors.ink },
  cardSecondary: {
    fontSize: 13,
    lineHeight: 22,
    color: notificationColors.muted,
    marginTop: 28,
  },
  genericBody: { fontSize: 16, lineHeight: 26, color: notificationColors.ink },
  cta: {
    minHeight: 55,
    paddingVertical: 14,
    paddingHorizontal: 24,
    marginTop: 17,
    borderRadius: 40,
    backgroundColor: '#EEE6FD',
    borderWidth: 1,
    borderColor: '#E4D9FF',
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
});
