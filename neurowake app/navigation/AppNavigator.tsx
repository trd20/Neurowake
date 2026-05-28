import React, { useMemo, useCallback, lazy, Suspense } from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { LayoutDashboard, Sun, BarChart2, Settings as SettingsIcon, Cpu } from 'lucide-react-native';
import { View, StyleSheet, ActivityIndicator } from 'react-native';
import { darkColors } from '@/theme/colors';

// Lazy load heavy screens for better initial load
const Dashboard = lazy(() => import('../screens/MainTabs/Dashboard'));
const Metrics = lazy(() => import('../screens/MainTabs/Metrics'));
const Device = lazy(() => import('../screens/MainTabs/Device'));

// Import Settings Navigator (contains stack navigation for settings screens)
import SettingsNavigator from './SettingsNavigator';

// Import lightweight screen directly (no lazy load needed)
import Awakening from '../screens/MainTabs/Awakening';


const Tab = createBottomTabNavigator();

// Memoized tab icon component for better performance
const TabIcon = React.memo<{
  route: string;
  focused: boolean;
  color: string;
  size: number;
}>(({ route, focused, color, size }) => {
  let IconComponent = LayoutDashboard;

  if (route === 'Awakening') {
    IconComponent = Sun;
  } else if (route === 'Dashboard') {
    IconComponent = LayoutDashboard;
  } else if (route === 'Metrics') {
    IconComponent = BarChart2;
  } else if (route === 'Settings') {
    IconComponent = SettingsIcon;
  } else if (route === 'Device') {
    IconComponent = Cpu;
  }

  if (focused) {
    return (
      <View style={styles.focusedIconContainer}>
        <IconComponent size={24} color={darkColors.primary} />
      </View>
    );
  }

  return <IconComponent size={24} color={color} />;
});

TabIcon.displayName = 'TabIcon';

// Loading fallback for lazy loaded screens
const LoadingScreen = () => (
  <View style={styles.loadingContainer}>
    <ActivityIndicator size="large" color={darkColors.primary} />
  </View>
);

// Wrapper to provide Suspense boundary for each screen
const withSuspense = (Component: React.LazyExoticComponent<any>) => {
  return (props: any) => (
    <Suspense fallback={<LoadingScreen />}>
      <Component {...props} />
    </Suspense>
  );
};

const styles = StyleSheet.create({
  focusedIconContainer: {
    backgroundColor: darkColors.primary + '20',
    borderRadius: 24,
    padding: 10,
    shadowColor: darkColors.primary,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.6,
    shadowRadius: 10,
    elevation: 5,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: darkColors.background,
  },
});

export default function AppNavigator() {
  // Memoize screen options to prevent recreation on each render
  const screenOptions = useMemo(
    () => (routeProps: any) => ({
      tabBarIcon: ({ focused, color, size }: { focused: boolean; color: string; size: number }) => (
        <TabIcon route={routeProps.route.name} focused={focused} color={color} size={size} />
      ),
      tabBarActiveTintColor: darkColors.primary,
      tabBarInactiveTintColor: darkColors.textMuted,
      tabBarStyle: {
        backgroundColor: darkColors.secondary,
        borderTopColor: darkColors.border,
        height: 80,
        paddingTop: 12,
      },
      tabBarShowLabel: false,
      headerShown: false,
      lazy: true, // Lazy load tabs - only render when first accessed
      unmountOnBlur: true, // Unmount inactive tabs to save memory
      freezeOnBlur: true, // Freeze inactive tabs to preserve state without keeping mounted
    }),
    []
  );

  return (
    <Tab.Navigator screenOptions={screenOptions}>
      <Tab.Screen name="Dashboard" component={withSuspense(Dashboard)} />
      <Tab.Screen name="Awakening" component={Awakening} />
      <Tab.Screen name="Metrics" component={withSuspense(Metrics)} />
      <Tab.Screen name="Device" component={withSuspense(Device)} />
      <Tab.Screen name="Settings" component={SettingsNavigator} />
    </Tab.Navigator>
  );
}
