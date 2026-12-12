// 파일: src/navigation/RootNavigator.tsx
// 파일 목적:
// - 앱 전체 스택 라우트의 source of truth를 정의한다.
// 어디서 쓰이는지:
// - App.tsx의 NavigationContainer 아래에서 최상위 스택 네비게이터로 사용된다.
// 핵심 역할:
// - Splash에서 시작해 AppTabs, Auth, Pets, Schedules, Weather, Guides, LocationDiscovery 등 도메인 라우트를 연결한다.
// - 앱 첫 진입과 탭 바깥 화면 전환에 필요한 스택 구조를 유지한다.
// 데이터·상태 흐름:
// - 실제 진입 분기는 Splash와 AppProviders가 결정하고, 이 파일은 그 결과를 받아 화면 간 이동 경로를 제공한다.
// - 각 화면이 navigation.navigate/reset에 사용하는 파라미터 타입도 여기서 관리한다.
// 수정 시 주의:
// - route name이나 param 타입을 바꾸면 여러 화면과 툴바, More 메뉴, 탭 복귀 흐름이 함께 깨질 수 있다.
// - 숨겨진 헤더 정책과 reset 진입 흐름을 함부로 바꾸면 앱 첫 진입 UX가 흔들린다.

import React from 'react';
import { Platform } from 'react-native';
import type { NavigatorScreenParams } from '@react-navigation/native';
import TimelineStackNavigator, { type TimelineStackParamList } from './TimelineStackNavigator';
import type { NotificationOpenReceipt, NotificationStartup } from '../services/notifications/openNotification';
import { isSecurityQaEnabled } from '../services/securityQa/config';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import type { NativeStackHeaderProps } from '@react-navigation/native-stack';

import HomeScreen from '../screens/Home/HomeScreen';

import SignInScreen from '../screens/Auth/SignInScreen';
import NicknameSetupScreen from '../screens/Auth/NicknameSetupScreen';
import WelcomeTransitionScreen from '../screens/Auth/WelcomeTransitionScreen';
import PasswordResetRequestScreen from '../screens/Auth/PasswordResetRequestScreen';
import PasswordResetRecoveryScreen from '../screens/Auth/PasswordResetRecoveryScreen';
import PasswordResetFormScreen from '../screens/Auth/PasswordResetFormScreen';
import OAuthCallbackScreen from '../screens/Auth/OAuthCallbackScreen';

import PetCreateScreen from '../screens/Pets/PetCreateScreen';
import PetActivityAchievementsScreen from '../screens/Pets/PetActivityAchievementsScreen';
import PetManagementScreen from '../screens/Pets/PetManagementScreen';
import PetProfileEditScreen from '../screens/Pets/PetProfileEditScreen';
import PetProfileEditDoneScreen from '../screens/Pets/PetProfileEditDoneScreen';
import HealthReportScreen from '../screens/HealthReport/HealthReportScreen';
import ScheduleListScreen from '../screens/Schedules/ScheduleListScreen';
import ScheduleCreateScreen from '../screens/Schedules/ScheduleCreateScreen';
import ScheduleDetailScreen from '../screens/Schedules/ScheduleDetailScreen';
import ScheduleEditScreen from '../screens/Schedules/ScheduleEditScreen';
import EditDoneScreen from '../screens/Common/EditDoneScreen';
import WeatherInsightScreen from '../screens/Weather/WeatherInsightScreen';
import IndoorActivityRecommendationsScreen from '../screens/Weather/IndoorActivityRecommendationsScreen';
import ActivityGuideScreen from '../screens/Weather/ActivityGuideScreen';
import WeatherActivityRecordScreen from '../screens/Weather/WeatherActivityRecordScreen';
import GuideListScreen from '../screens/Guides/GuideListScreen';
import GuideDetailScreen from '../screens/Guides/GuideDetailScreen';
import GuideAdminListScreen from '../screens/Guides/GuideAdminListScreen';
import GuideAdminEditorScreen from '../screens/Guides/GuideAdminEditorScreen';
import NearbyWalkListScreen from '../screens/LocationDiscovery/NearbyWalkListScreen';
import NearbyWalkDetailScreen from '../screens/LocationDiscovery/NearbyWalkDetailScreen';
import WalkPoiAdminReadOnlyScreen from '../screens/LocationDiscovery/WalkPoiAdminReadOnlyScreen';
import AnimalHospitalListScreen from '../screens/AnimalHospital/AnimalHospitalListScreen';
import AnimalHospitalDetailScreen from '../screens/AnimalHospital/AnimalHospitalDetailScreen';
import AnimalHospitalAdminScreen from '../screens/AnimalHospital/AnimalHospitalAdminScreen';
import CommunityListScreen from '../screens/Community/CommunityListScreen';
import CommunityIllustratedFeed from '../screens/Community/CommunityIllustratedFeed';
import CommunityDetailScreen from '../screens/Community/CommunityDetailScreen';
import CommunityCommentsScreen from '../screens/Community/CommunityCommentsScreen';
import CommunityCreateScreen from '../screens/Community/CommunityCreateScreen';
import CommunityEditScreen from '../screens/Community/CommunityEditScreen';
import CommunityBlockedUsersScreen from '../screens/Community/CommunityBlockedUsersScreen';
import CommunityMyActivityScreen from '../screens/Community/CommunityMyActivityScreen';
import { myActivityEnabled } from '../services/community/myActivityBuild';
import RecordCreateScreen from '../screens/Records/RecordCreateScreen';
import WalkHistoryScreen from '../screens/Records/WalkHistoryScreen';
import WalkProductScreen from '../screens/Walk/WalkProductScreen';
import UserNotificationsScreen from '../screens/Notifications/UserNotificationsScreen';
import NotificationDetailScreen from '../screens/Notifications/NotificationDetailScreen';
import ScopedNotificationDestination from '../screens/Notifications/ScopedNotificationDestination';
import type { InboxKey } from '../services/notifications/mixedNotifications';
import HomeQuickNotificationsScreen from '../screens/Notifications/HomeQuickNotificationsScreen';
import NuriRankingScreen from '../screens/Ranking/NuriRankingScreen';
import PolicyCenterScreen from '../screens/Policy/PolicyCenterScreen';
import PolicyDetailScreen from '../screens/Policy/PolicyDetailScreen';
import CommunityStackHeader from './CommunityStackHeader';
import type { DeviceCoordinates } from '../services/location/currentPosition';
import type { LocationDiscoveryItem } from '../services/locationDiscovery/types';
import type { AnimalHospitalPublicHospital } from '../domains/animalHospital/types';
import type { ScreenEntrySource } from './entry';
import type { ScheduleReturnTarget } from './scheduleReturn';
import type { HealthReportTabKey } from '../services/health-report/viewModel';
import type {
  RecordMainCategoryKey,
  RecordOtherSubCategoryKey,
} from '../services/records/form';
import type {
  ScheduleCategory,
  ScheduleColorKey,
  ScheduleIconKey,
  ScheduleSubCategory,
} from '../services/supabase/schedules';
import type { ScheduleOtherUiSubCategoryKey } from '../services/schedules/form';
import type {
  IndoorActivityKey,
  WeatherGuideBundle,
} from '../services/weather/guide';

import AppTabsNavigator from './AppTabsNavigator';
import type { AppTabParamList, RecordCreateReturnTo } from './AppTabsNavigator';
import type { RouteSignInNotice } from '../services/auth/notices';
import type { PolicyDocumentId } from '../services/legal/presentation';
import { FixedTypographyBoundary } from '../app/providers/AppFontPreferenceProvider';
import { rootTransitionOptions } from './navigationTransitionPolicy';
import { useNavigationMotion } from './useNavigationMotion';

export type RootStackParamList = {
  WalkHistory: { petId: string };
  WalkProduct: { petId: string };
  SecurityValidation: undefined;
  Splash: undefined;

  // ✅ 공통 탭 영역
  AppTabs: NavigatorScreenParams<AppTabParamList> | undefined;

  // Auth
  SignIn: { notice?: RouteSignInNotice } | undefined;
  NicknameSetup: { after?: 'signin' | 'signup' } | undefined;
  WelcomeTransition: { petName?: string } | undefined;
  PasswordResetRequest:
    | {
        email?: string;
        reason?: 'expired' | 'invalid';
      }
    | undefined;
  PasswordResetRecovery:
    | {
        access_token?: string;
        refresh_token?: string;
        type?: string;
        error_code?: string;
        error_description?: string;
      }
    | undefined;
  PasswordResetForm: undefined;
  OAuthCallback:
    | {
        access_token?: string | string[];
        refresh_token?: string | string[];
        code?: string | string[];
        token_hash?: string | string[];
        type?: string | string[];
        provider?: string | string[];
        error?: string | string[];
        error_code?: string | string[];
        error_description?: string | string[];
      }
    | undefined;

  // Pet
  PetCreate: { from?: 'auto' | 'cta' | 'header_plus' } | undefined;
  PetManagement: { entrySource?: ScreenEntrySource } | undefined;
  PetActivityAchievements: { entrySource?: ScreenEntrySource; focusTitleId?: string; focusPetId?: string|null; initialTab?: 'summary'|'vault'; notificationOpen?: NotificationOpenReceipt } | undefined;
  PetProfileEdit: { petId: string; entrySource?: ScreenEntrySource };
  PetProfileEditDone: {
    petId: string;
    petName: string;
    savedProfile: import('../screens/Pets/profileCompletionPresentation').ProfileCompletionReceipt;
  };
  HealthReport:
    | {
        petId?: string;
        initialTab?: HealthReportTabKey;
        focusYmd?: string;
        entrySource?: ScreenEntrySource;
      }
    | undefined;
  HealthTimeline: NavigatorScreenParams<TimelineStackParamList>;
  ScheduleList: { petId?: string; entrySource?: ScreenEntrySource } | undefined;
  ScheduleCreate:
    | {
        petId?: string;
        startsAt?: string;
        entrySource?: ScreenEntrySource;
        initialTitle?: string;
        initialCategory?: ScheduleCategory;
        initialOtherUiSubCategoryKey?: ScheduleOtherUiSubCategoryKey | null;
        initialHealthSubCategory?: Extract<
          ScheduleSubCategory,
          'hospital' | 'medicine' | 'checkup' | 'vaccine'
        >;
        initialIconKey?: ScheduleIconKey;
        initialColorKey?: ScheduleColorKey;
        returnTo?: ScheduleReturnTarget;
      }
    | undefined;
  ScheduleDetail: {
    notificationOpen?: NotificationOpenReceipt;
    petId?: string;
    scheduleId: string;
    entrySource?: ScreenEntrySource;
    returnTo?: ScheduleReturnTarget;
  };
  ScheduleEdit: {
    petId?: string;
    scheduleId: string;
    entrySource?: ScreenEntrySource;
    returnTo?: ScheduleReturnTarget;
  };
  WeatherInsight:
    | {
        district?: string;
        initialBundle?: WeatherGuideBundle;
        initialCoordinates?: DeviceCoordinates;
      }
    | undefined;
  IndoorActivityRecommendations:
    | {
        district?: string;
        initialBundle?: WeatherGuideBundle;
        initialCoordinates?: DeviceCoordinates;
        entrySource?: ScreenEntrySource;
      }
    | undefined;
  ActivityGuide: {
    guideKey: IndoorActivityKey;
    district?: string;
    entrySource?: ScreenEntrySource;
  };
  WeatherActivityRecord: {
    guideKey: IndoorActivityKey;
    district?: string;
    entrySource?: ScreenEntrySource;
  };
  GuideList: { entrySource?: ScreenEntrySource } | undefined;
  GuideDetail: {
    guideId: string;
  };
  WalkSpotList:
    | {
        entrySource?: ScreenEntrySource;
        initialLatitude?: number | string;
        initialLongitude?: number | string;
        initialLocationLabel?: string;
      }
    | undefined;
  WalkSpotDetail: {
    item: LocationDiscoveryItem;
    resultItems?: LocationDiscoveryItem[];
  };
  WalkPoiAdminReadOnly: { entrySource?: ScreenEntrySource } | undefined;
  AnimalHospitalList: { entrySource?: ScreenEntrySource } | undefined;
  AnimalHospitalDetail: {
    item: AnimalHospitalPublicHospital;
  };
  AnimalHospitalAdmin: { entrySource?: ScreenEntrySource } | undefined;
  CommunityList: { entrySource?: ScreenEntrySource } | undefined;
  CommunityMyActivity: { entrySource?: 'more' } | undefined;
  CommunityDetail: {
    submissionV1?: true;
    feedOrigin?: { key: string; cursor: string | null };
    notificationOpen?: NotificationOpenReceipt;
    postId: string;
    commentId?: string;
    discussionSessionId?: string;
    scrollToBody?: boolean;
    restoredFromRouteSnapshot?: true;
  };
  CommunityComments: {
    submissionV1?: true;
    notificationOpen?: NotificationOpenReceipt;
    postId: string;
    commentId?: string;
    discussionSessionId?: string;
    postRouteKey?: string;
    focusReply?: true;
    focusNewComment?: true;
    composerOwnerId?: string;
    restoredFromRouteSnapshot?: true;
  };
  CommunityCreate: undefined;
  CommunityEdit: { postId: string };
  CommunityBlockedUsers: { entrySource?: ScreenEntrySource } | undefined;
  UserNotifications: { entrySource?: ScreenEntrySource } | undefined;
  ScopedNotificationDestination: { identity: InboxKey; scopeKey: string };
  NotificationDetail: { id: string; source: 'user'|'announcement'; notificationOpen?: NotificationOpenReceipt; resolveTargetOnLoad?: boolean };
  NotificationTimeline: NavigatorScreenParams<TimelineStackParamList> & { notificationOpen: NotificationOpenReceipt };
  HomeQuickNotifications: undefined;
  NuriRanking: { entrySource?: ScreenEntrySource } | undefined;
  PolicyCenter: { entrySource?: ScreenEntrySource } | undefined;
  PolicyDetail: {
    documentId: PolicyDocumentId;
    entrySource?: ScreenEntrySource;
  };
  RecordCreate:
    | {
        gpsSession?: { clientSessionId: string };
        petId?: string;
        returnTo?: RecordCreateReturnTo;
        initialMainCategory?: RecordMainCategoryKey;
        initialHealthRecordKind?: import('../services/records/metadata').HealthCareKind;
        initialOtherSubCategory?: RecordOtherSubCategoryKey | null;
      }
    | undefined;
  GuideAdminList: { entrySource?: ScreenEntrySource } | undefined;
  GuideAdminEditor: { mode: 'create' } | { mode: 'edit'; guideId: string };
  EditDone: {
    title: string;
    bodyLines: [string, string?];
    buttonLabel?: string;
    navigateTo:
      | { type: 'home' }
      | {
          type: 'schedule-list';
          petId?: string;
          entrySource?: ScreenEntrySource;
        }
      | { type: 'record-detail'; petId: string; memoryId: string };
  };

  // Dev
  DevTest: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();
const renderCommunityHeader = (props: NativeStackHeaderProps) => (
  <FixedTypographyBoundary>
    <CommunityStackHeader {...props} />
  </FixedTypographyBoundary>
);

const FixedWeatherInsightScreen = () => (
  <FixedTypographyBoundary>
    <WeatherInsightScreen />
  </FixedTypographyBoundary>
);
const FixedIndoorActivityRecommendationsScreen = () => (
  <FixedTypographyBoundary>
    <IndoorActivityRecommendationsScreen />
  </FixedTypographyBoundary>
);
const FixedActivityGuideScreen = () => (
  <FixedTypographyBoundary>
    <ActivityGuideScreen />
  </FixedTypographyBoundary>
);
const FixedWeatherActivityRecordScreen = () => (
  <FixedTypographyBoundary>
    <WeatherActivityRecordScreen />
  </FixedTypographyBoundary>
);
const FixedCommunityListScreen = () => (
  <FixedTypographyBoundary>
    {Platform.OS === 'android' ? <CommunityIllustratedFeed /> : <CommunityListScreen />}
  </FixedTypographyBoundary>
);
const FixedCommunityCreateScreen = () => (
  <FixedTypographyBoundary>
    <CommunityCreateScreen />
  </FixedTypographyBoundary>
);
const FixedCommunityEditScreen = () => (
  <FixedTypographyBoundary>
    <CommunityEditScreen />
  </FixedTypographyBoundary>
);
const FixedCommunityBlockedUsersScreen = () => (
  <FixedTypographyBoundary>
    <CommunityBlockedUsersScreen />
  </FixedTypographyBoundary>
);

const FixedCommunityMyActivityScreen = (props: React.ComponentProps<typeof CommunityMyActivityScreen>) => (
  <FixedTypographyBoundary><CommunityMyActivityScreen {...props} /></FixedTypographyBoundary>
);

export default function RootNavigator({ notificationStartup }: { notificationStartup?: NotificationStartup }) {
  const reduceMotion = useNavigationMotion();
  return (
    <Stack.Navigator
      initialRouteName="Splash"
      screenOptions={({ route }) => ({
        // ---------------------------------------------------------
        // ✅ 공통: 스택 헤더 텍스트 제거
        // - headerBackTitleVisible는 버전에 따라 없을 수 있어 사용하지 않음
        // ---------------------------------------------------------
        headerTitle: '',
        headerBackTitle: '',
        headerShadowVisible: false,
        // Native screens also own system-bar traits after a push or auth return.
        statusBarStyle: 'dark',
        ...rootTransitionOptions(route.name, reduceMotion),
      })}
    >
      {/* Splash (탭 없음) */}
      <Stack.Screen
        name="Splash"
        options={{ headerShown: false }}
      >
        {() => <HomeScreen notificationStartup={notificationStartup} />}
      </Stack.Screen>

      {/* ✅ 앱 본 화면: 공통 하단 탭 */}
      <Stack.Screen
        name="AppTabs"
        component={AppTabsNavigator}
        options={{ headerShown: false }}
      />

      {/* Auth */}
      <Stack.Screen
        name="SignIn"
        component={SignInScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="PasswordResetRequest"
        component={PasswordResetRequestScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="PasswordResetRecovery"
        component={PasswordResetRecoveryScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="PasswordResetForm"
        component={PasswordResetFormScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="OAuthCallback"
        component={OAuthCallbackScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="NicknameSetup"
        component={NicknameSetupScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="WelcomeTransition"
        component={WelcomeTransitionScreen}
        options={{ headerShown: false }}
      />

      {/* Pet */}
      <Stack.Screen
        name="PetCreate"
        component={PetCreateScreen}
        options={{ headerShown: false, gestureEnabled: false }}
      />
      <Stack.Screen
        name="PetManagement"
        component={PetManagementScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="PetActivityAchievements"
        component={PetActivityAchievementsScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="PetProfileEdit"
        component={PetProfileEditScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="PetProfileEditDone"
        component={PetProfileEditDoneScreen}
        options={{ headerShown: false, gestureEnabled: false }}
      />
      <Stack.Screen
        name="HealthReport"
        component={HealthReportScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="HealthTimeline"
        component={TimelineStackNavigator}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="ScheduleList"
        component={ScheduleListScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="ScheduleCreate"
        component={ScheduleCreateScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="ScheduleDetail"
        component={ScheduleDetailScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="ScheduleEdit"
        component={ScheduleEditScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="WeatherInsight"
        component={FixedWeatherInsightScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="IndoorActivityRecommendations"
        component={FixedIndoorActivityRecommendationsScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="ActivityGuide"
        component={FixedActivityGuideScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="WeatherActivityRecord"
        component={FixedWeatherActivityRecordScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="GuideList"
        component={GuideListScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="GuideDetail"
        component={GuideDetailScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="WalkSpotList"
        component={NearbyWalkListScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="WalkSpotDetail"
        component={NearbyWalkDetailScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="WalkPoiAdminReadOnly"
        component={WalkPoiAdminReadOnlyScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="AnimalHospitalList"
        component={AnimalHospitalListScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="AnimalHospitalDetail"
        component={AnimalHospitalDetailScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="CommunityList"
        component={FixedCommunityListScreen}
        options={{
          headerShown: false,
        }}
      />
      {myActivityEnabled && <Stack.Screen
        name="CommunityMyActivity"
        component={FixedCommunityMyActivityScreen}
        options={{ headerShown: true, headerTitle: '내 글과 댓글', header: renderCommunityHeader }}
      />}
      <Stack.Screen
        name="CommunityDetail"
        component={CommunityDetailScreen}
        options={{
          headerShown: true,
          headerTitle: '커뮤니티',
          header: renderCommunityHeader,
        }}
      />
      <Stack.Screen
        name="CommunityComments"
        component={CommunityCommentsScreen}
        options={{ headerShown: true, headerTitle: '댓글', header: renderCommunityHeader }}
      />
      <Stack.Screen
        name="CommunityCreate"
        component={FixedCommunityCreateScreen}
        options={{
          headerShown: true,
          headerTitle: '새 게시글',
          header: renderCommunityHeader,
        }}
      />
      <Stack.Screen
        name="CommunityEdit"
        component={FixedCommunityEditScreen}
        options={{
          headerShown: true,
          headerTitle: '게시글 수정',
          header: renderCommunityHeader,
        }}
      />
      <Stack.Screen
        name="CommunityBlockedUsers"
        component={FixedCommunityBlockedUsersScreen}
        options={{
          headerShown: true,
          headerTitle: '차단한 사용자',
          header: renderCommunityHeader,
        }}
      />
      <Stack.Screen
        name="RecordCreate"
        component={RecordCreateScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen name="WalkHistory" component={WalkHistoryScreen} options={{ headerShown: false }} />
      <Stack.Screen name="WalkProduct" component={WalkProductScreen} options={{ headerShown: false }} />
      <Stack.Screen
        name="HomeQuickNotifications"
        component={HomeQuickNotificationsScreen}
        options={{ headerShown: false, presentation: 'transparentModal', animation: 'fade', contentStyle: { backgroundColor: 'transparent' } }}
      />
      <Stack.Screen
        name="UserNotifications"
        component={UserNotificationsScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen name="NotificationTimeline" component={TimelineStackNavigator} options={{ headerShown: false }} />
      <Stack.Screen name="NotificationDetail" component={NotificationDetailScreen} options={{headerShown:false}}/>
      {__DEV__ ? (
        <Stack.Screen name="ScopedNotificationDestination" options={{ headerShown: false }}>
          {({ route, navigation }) => <ScopedNotificationDestination
            identity={route.params.identity} scopeKey={route.params.scopeKey} onBack={navigation.goBack} />}
        </Stack.Screen>
      ) : null}
      <Stack.Screen
        name="NuriRanking"
        component={NuriRankingScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="PolicyCenter"
        component={PolicyCenterScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="PolicyDetail"
        component={PolicyDetailScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="GuideAdminList"
        component={GuideAdminListScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="AnimalHospitalAdmin"
        component={AnimalHospitalAdminScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="GuideAdminEditor"
        component={GuideAdminEditorScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="EditDone"
        component={EditDoneScreen}
        options={{ headerShown: false }}
      />

      {/* Dev only */}
      {isSecurityQaEnabled ? (
        <Stack.Screen name="SecurityValidation" getComponent={() => require('../screens/DevTest/SecurityValidationScreen').default} />
      ) : null}
      {__DEV__ ? (
        <Stack.Screen
          name="DevTest"
          getComponent={() =>
            require('../screens/DevTest/DevTestScreen').default
          }
        />
      ) : null}
    </Stack.Navigator>
  );
}
