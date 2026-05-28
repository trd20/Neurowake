import React, { useState, useCallback, useEffect, useMemo } from 'react';
import { View, RefreshControl } from 'react-native';
import { ScrollView } from '@/components/ui/scroll-view';
import { Text } from '@/components/ui/text';
import { useColor } from '@/hooks/useColor';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/components/ui/toast';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { useNavigation } from '@react-navigation/native';


import {
  DashboardHeader,
  SleepTimesDisplay,
  QuickMetricsCarousel,
  AwakeningTimeline,
  EmptyStateCard,
  DashboardSkeleton,
  HypnogramChart,  SleepStagePoint
} from '@/components/builtComponents/dashboard';
import type { MetricValues } from '@/components/builtComponents/dashboard/QuickMetricsCarousel';

import { getLastNight, type LastNightData } from '@/backend';
import { Card } from '@/components/ui/card';


export default function Dashboard() {

// ----- Hooks and State ---------------------------------------------------------------- 
  
  const { user } = useAuth();
  const { error: showErrorToast } = useToast();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();

  const backgroundColor = useColor('background');
  const primaryColor = useColor('primary');

  // State
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [dashboardData, setDashboardData] = useState<LastNightData | null>(null);

  const hypnogramData = dashboardData?.hypnogram.map((data) => ({
    time: data.time,
    stage: data.stage as SleepStagePoint['stage'],
  })) || [];
  
  const metricValues: Partial<MetricValues> | undefined = dashboardData ? {
    duration: dashboardData.totalDuration || '--',
    deep: dashboardData.stages.find(m => m.stage === 'deep')?.duration || '--',
    efficiency: `${dashboardData.efficiency}%`|| '--',
    rem: dashboardData.stages.find(m => m.stage === 'rem')?.duration || '--',
    light: dashboardData.stages.find(m => m.stage === 'light')?.duration || '--',
    awakenings: dashboardData.awakenings?.toString() || '--',
    remLatency: dashboardData.remLatency || '--',
    onset: dashboardData.sleep_onset || '--',
  } : undefined;

  


  // ----- Fetch Data ---------------------------------------------------------------- 

  // Load dashboard data
  useEffect(() => {
    const loadData = async () => {
      if (!user?.id) {
         setLoading(false); 
        return;
      }
      
      try {
        setLoading(true);
        const { data, error } = await getLastNight(user.id);
        
        if (error) {
          showErrorToast('Failed to load data', error);
        }
        setDashboardData(data);
      } catch (error) {
        console.error('Error loading dashboard:', error);
        showErrorToast('Failed to load data', 'Please try again');
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [user?.id, showErrorToast]);

  // Refresh handler
  const onRefresh = useCallback(async () => {
    if (!user?.id) return;

    setRefreshing(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    
    try {
      const { data, error } = await getLastNight(user.id);
      
      if (error) {
        showErrorToast('Refresh failed', error);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      } else {
        setDashboardData(data);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    } catch (error) {
      console.error('Error refreshing dashboard:', error);
      showErrorToast('Refresh failed', 'Please try again');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      setRefreshing(false);
    }
  }, [user?.id, showErrorToast]);

// ----- End Hooks and State ----------------------------------------------------------------
 

// ---- Navigation and Features -------------------------------------------------------------

  // When the avatar is pressed, navigate to Settings screen
  const handleAvatarPress = () => {
    // @ts-ignore
    navigation.navigate('Settings');
  };

  // get user's first name for greeting in the header
  const userName = user?.user_metadata?.full_name?.split(' ')[0] || 'User';


  // this is solely for new users that have no data yet in the database
  // once a single night is recorderd, they will see their dashboard normally
  const handleSetupPress = () => {
    // @ts-ignore
    navigation.navigate('Device');
  };


// ------End Navigation and Features ----------------------------------------------------------
  

// ----- Render -------------------------------------------------------------------------------

  // Loading state
  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor, paddingTop: insets.top }}>
        <DashboardSkeleton />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor }}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top,
          paddingBottom: insets.bottom + 100,
          gap: 20,
        }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={primaryColor}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <DashboardHeader
          userName={userName}
          lastNightDate={dashboardData?.lastNightDate || null}
          onAvatarPress={handleAvatarPress}
        />

        {dashboardData ? (
          <>
            {/* Sleep Times */}
            <SleepTimesDisplay
              bedTime={dashboardData.bedTime}
              wakeTime={dashboardData.wakeTime}
            />
            {/* Sleep Score Card */}
            <View style={{ marginHorizontal: 20 }}>
              <Card>
                <Text variant="subtitle" style={{ fontWeight: '600', marginBottom: 16 }}>
                  Sleep Timeline
                </Text>
                <HypnogramChart data={hypnogramData} height={160} />
              </Card>
            </View>

            {/* Quick Metrics */}
            <View style={{ marginTop: 4 }}>
              <Text
                variant="subtitle"
                style={{
                  marginLeft: 24,
                  marginBottom: 12,
                  fontWeight: '700',
                }}
              >
                Last Night's Metrics
              </Text>
              <QuickMetricsCarousel values={metricValues} />
            </View>

            {/* Awakening Timeline */}
            <View style={{ marginTop: 4 }}>
              <AwakeningTimeline
                targetWindowStart={dashboardData.awakening.targetWindowStart}
                targetWindowEnd={dashboardData.awakening.targetWindowEnd}
                actualWakeUp={dashboardData.awakening.actualWakeUp}
                isOptimal={dashboardData.awakening.isOptimal}
              />
            </View>
          </>

          
        ) : (
        
        
        // this is solely for new users that have no data yet in the database
        // once a single night is recorderd, they will see their dashboard normally

          <EmptyStateCard onSetupPress={handleSetupPress} />


        )}
      </ScrollView>
    </View>
  );
}

// ----- End Render ------------------------------------------------------------------------