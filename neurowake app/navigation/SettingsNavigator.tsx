import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import Settings from '../screens/MainTabs/Settings';
import DeviceSettings from '../screens/SecondaryTabs/settings/deviceSettings';
import PasswordUpdate from '../screens/SecondaryTabs/settings/PasswordUpdate';
import PersonalInformation from '../screens/SecondaryTabs/settings/personalInformation';


const Stack = createNativeStackNavigator();

export default function SettingsNavigator() {
  return (
    <Stack.Navigator
      screenOptions={{
        headerShown: false,
        animation: 'slide_from_right', 
      }}
    >
      <Stack.Screen name="SettingsMain" component={Settings} />
      <Stack.Screen name="DeviceSettings" component={DeviceSettings} />
      <Stack.Screen name="PasswordUpdate" component={PasswordUpdate} />
      <Stack.Screen name="PersonalInformation" component={PersonalInformation} />
    </Stack.Navigator>
  );
}
