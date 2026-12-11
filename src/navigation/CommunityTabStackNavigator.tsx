import React from 'react';
import { Platform } from 'react-native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import CommunityListScreen from '../screens/Community/CommunityListScreen';
import CommunityIllustratedFeed from '../screens/Community/CommunityIllustratedFeed';

export type CommunityTabStackParamList = {
  CommunityTabList: undefined;
};

const Stack = createNativeStackNavigator<CommunityTabStackParamList>();

export default function CommunityTabStackNavigator() {
  return (
    <Stack.Navigator>
      <Stack.Screen
        name="CommunityTabList"
        component={Platform.OS === 'android' ? CommunityIllustratedFeed : CommunityListScreen}
        options={{
          headerShown: false,
        }}
      />
    </Stack.Navigator>
  );
}
