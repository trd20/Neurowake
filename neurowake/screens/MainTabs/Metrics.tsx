import React, { useState, useCallback, useEffect } from 'react';
import { ScrollView, RefreshControl, View } from 'react-native';
import Animated, { LinearTransition } from 'react-native-reanimated';
import { useColor } from '@/hooks/useColor';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { DateDotsSelector, ConcentricRingsChart, MetricCard, SleepStageCard } from '@/components/builtComponents/metrics';
import { Card } from '@/components/ui/card';
import { Text }  from '@/components/ui/text';
import { BarChart } from '@/components/ui/charts/bar-chart';
import { Skeleton } from '@/components/ui/skeleton';
import { FadeInDown, FadeOutUp }from 'react-native-reanimated';
import { subDays, format, startOfWeek, endOfWeek, startOfMonth, endOfMonth, startOfYear, endOfYear } from 'date-fns';
import { useAuth } from '@/contexts/AuthContext';
import { getDailyMetrics, getWeeklyMetrics, getMonthlyMetrics, getYearlyMetrics } from '@/backend/metrics/metrics';
import type { DailyMetricsData, WeeklyMetricsData, MonthlyMetricsData, YearlyMetricsData } from '@/backend/metrics/types';

import {
  MetricsHeader,
  TimeHorizonTabs,
  MetricsSkeleton,
  WeeklySummaryGrid,
  ComparisonCard,
  type TimeHorizon,
} from '@/components/builtComponents/metrics';


/**
 * MetricsAnalysisScreen
 * 
 * Assembly-focused screen for longitudinal sleep performance analysis.
 * Orchestrates time-based views: Daily, Weekly, Monthly, Yearly.
 */
export default function MetricsAnalysisScreen() {
  const insets = useSafeAreaInsets();
  const backgroundColor = useColor('background');
  const primaryColor = useColor('primary');

  const [timePeriod, setTimePeriod] = useState<TimeHorizon>('7days');
  const [isLoading, setIsLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const handleTimePeriodChange = useCallback((newPeriod: TimeHorizon) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setTimePeriod(newPeriod);
    // TODO: Fetch data for new time period
  }, []);

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    // TODO: Implement data refresh from Supabase
    await new Promise(resolve => setTimeout(resolve, 1000));
    setIsRefreshing(false);
  }, []);

  const renderContent = () => {
    if (isLoading) {
      const variant = timePeriod === 'day' ? 'daily' : timePeriod === '7days' ? 'weekly' : 'monthly';
      return <MetricsSkeleton variant={variant} />;
    }

    switch (timePeriod) {
      case 'day':
        return <DailyView />;
      case '7days':
        return <WeeklyView />;
      case '30days':
        return <MonthlyView />;
      case 'yearly':
        return <YearlyView />;
      default:
        return null;
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor }}>
      <MetricsHeader title="Sleep Quality" />

      <View style={{ paddingHorizontal: 16, paddingBottom: 16 }}>
        <TimeHorizonTabs value={timePeriod} onValueChange={handleTimePeriodChange} />
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: insets.bottom + 24, gap: 20 }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            tintColor={primaryColor}
          />
        }
      >
        <Animated.View layout={LinearTransition.springify().damping(17).stiffness(120)}>
          {renderContent()}
        </Animated.View>
      </ScrollView>
    </View>
  );
}

// ============================================================================
// DAILY VIEW
// ============================================================================

function DailyView() {
  const { user } = useAuth();
  const [selectedDateIndex, setSelectedDateIndex] = useState(6); // Default to today (last item)
  const [metricsData, setMetricsData] = useState<DailyMetricsData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Generate date dots for the past 7 days
  const dateDots = Array.from({ length: 7 }, (_, i) => {
    const date = subDays(new Date(), 6 - i);
    return {
      id: i,
      date: format(date, 'MMM d'),
      dayName: format(date, 'EEE'),
      fullDate: format(date, 'yyyy-MM-dd'),
    };
  });

  // Fetch metrics data for the selected date
  const fetchMetricsForDate = useCallback(async (dateString: string) => {
    if (!user?.id) {
      console.log('[DailyView] No user ID available');
      return;
    }

    console.log('[DailyView] Fetching metrics for date:', dateString, 'User ID:', user.id);
    setIsLoading(true);
    setError(null);

    try {
      const response = await getDailyMetrics(user.id, dateString);
      console.log('[DailyView] Response received:', response);
      
      if (response.error) {
        console.error('[DailyView] Error in response:', response.error);
        setError(response.error);
        setMetricsData(null);
      } else {
        console.log('[DailyView] Metrics data:', response.data);
        setMetricsData(response.data);
      }
    } catch (err) {
      console.error('[DailyView] Exception caught:', err);
      setError('Failed to load metrics data');
      setMetricsData(null);
    } finally {
      setIsLoading(false);
      console.log('[DailyView] Fetch complete');
    }
  }, [user?.id]);

  // Load metrics when component mounts or selected date changes
  useEffect(() => {
    const selectedDate = dateDots[selectedDateIndex];
    if (selectedDate) {
      fetchMetricsForDate(selectedDate.fullDate);
    }
  }, [selectedDateIndex, fetchMetricsForDate]);

  // Handle date selection
  const handleSelectDate = useCallback((index: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSelectedDateIndex(index);
  }, []);

  // Prepare chart data from metrics
  const chartData = metricsData?.sleepStages.map(stage => ({
    label: stage.label,
    duration: Number.isFinite(stage.duration) && stage.duration >= 0 ? stage.duration : 0,
    stage: stage.stage,
  })) || [
    { label: 'Deep Sleep', duration: 0, stage: 'deep' as const },
    { label: 'Light Sleep', duration: 0, stage: 'light' as const },
    { label: 'REM Sleep', duration: 0, stage: 'rem' as const },
    { label: 'Awake', duration: 0, stage: 'awake' as const },
  ];

  // Show loading state
  if (isLoading) {
    return (
      <Animated.View 
        entering={FadeInDown.duration(400).springify()} 
        exiting={FadeOutUp.duration(300)} 
        style={{ gap: 20, paddingHorizontal: 16 }}
      >
        <DateDotsSelector 
          dates={dateDots} 
          selectedIndex={selectedDateIndex} 
          onSelectDate={handleSelectDate}
        />
        <Card style={{ width: '100%', padding: 24, alignItems: 'center', justifyContent: 'center', minHeight: 200 }}>
          <Text variant="body" style={{ opacity: 0.6 }}>Loading metrics...</Text>
        </Card>
      </Animated.View>
    );
  }

  return (
    <Animated.View entering={FadeInDown.duration(400).springify()} exiting={FadeOutUp.duration(300)} style={{ gap: 20, paddingHorizontal: 16 }}>
      <DateDotsSelector 
        dates={dateDots} 
        selectedIndex={selectedDateIndex} 
        onSelectDate={handleSelectDate}
      />

      {error ? (
        <Card style={{ width: '100%', padding: 24, alignItems: 'center' }}>
          <Text variant="body" style={{ color: '#FF3B30' }}>{error}</Text>
        </Card>
      ) : metricsData ? (
        <>
          <Card style={{ width: '100%', padding: 24, alignItems: 'center', gap: 20 }}>
            <Text variant="heading" style={{ fontWeight: '700', fontSize: 22 }}>Sleep Stages Overview</Text>
            <ConcentricRingsChart data={chartData} />
          </Card>

          <View style={{ flexDirection: 'row', gap: 12 }}>
            <MetricCard 
              label="Duration" 
              value={metricsData.totalDuration} 
            />
            <MetricCard 
              label="Efficiency" 
              value={`${metricsData.sleepEfficiency}%`} 
            />
          </View>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            <SleepStageCard 
              key="deep" 
              title="Deep Sleep" 
              value={metricsData.deepSleepDuration} 
              indicatorColor="#AF52DE" 
              style={{ flex: 1, minWidth: '45%' }} 
            />
            <SleepStageCard 
              key="light" 
              title="Light Sleep" 
              value={metricsData.lightSleepDuration} 
              indicatorColor="#FF9F0A" 
              style={{ flex: 1, minWidth: '45%' }} 
            />
            <SleepStageCard 
              key="rem" 
              title="REM Sleep" 
              value={metricsData.remSleepDuration} 
              indicatorColor="#FF2D92" 
              style={{ flex: 1, minWidth: '45%' }} 
            />
            <SleepStageCard 
              key="awake" 
              title="Awake" 
              value={metricsData.awakeDuration} 
              indicatorColor="#64D2FF" 
              style={{ flex: 1, minWidth: '45%' }} 
            />
          </View>
        </>
      ) : (
        <Card style={{ width: '100%', padding: 24, alignItems: 'center' }}>
          <Text variant="body" style={{ opacity: 0.6 }}>No data available for this date</Text>
        </Card>
      )}
    </Animated.View>
  );
}

// ============================================================================
// WEEKLY VIEW
// ============================================================================

function WeeklyView() {
  
  const { user } = useAuth();

  const [metricsData, setMetricsData] = useState<WeeklyMetricsData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Fetch weekly metrics data
  const fetchWeeklyMetrics = useCallback(async () => {
    if (!user?.id) {
      return;
    }

    // Convert this into a helper function ------------------------------

    // Calculate current week's start and end dates (Sunday to Saturday)
    const today = new Date();
    const weekStart = startOfWeek(today, { weekStartsOn: 1 }); // Monday
    const weekEnd = endOfWeek(today, { weekStartsOn: 1 }); // Sunday
    
    const startDate = format(weekStart, 'yyyy-MM-dd');
    const endDate = format(weekEnd, 'yyyy-MM-dd');

    // -------------------------------------------------------------------

    setIsLoading(true);
    setError(null);

    try {
      const response = await getWeeklyMetrics(user.id, startDate, endDate);
      
      if (response.error) {
        console.error('[WeeklyView] Error:', response.error);
        setError(response.error);
        setMetricsData(null);
      } else {
        setMetricsData(response.data);
      }
    } catch (err) {
      console.error('[WeeklyView] Exception:', err);
      setError('Failed to load weekly metrics data');
      setMetricsData(null);
    } finally {
      setIsLoading(false);
    }
  }, [user?.id]);

  // Load metrics when component mounts
  useEffect(() => {
    fetchWeeklyMetrics();
  }, [fetchWeeklyMetrics]);

  // Check if we have meaningful data
  // metricsData can be null (no data) or an object with data
  // If all chart values are 0 and all summary values are empty, treat as no data
  const hasData = metricsData !== null;
  const hasChartData = metricsData?.chartData?.some(item => item.value > 0) ?? false;
  
  // Extract data arrays
  const summaryData = metricsData?.summaryData || [];
  const comparisonData = metricsData?.comparisonData || [];
  const chartData = metricsData?.chartData || [];

  // Show loading state
  if (isLoading) {
    return (
      <Animated.View
        entering={FadeInDown.duration(400).springify()}
        exiting={FadeOutUp.duration(300)}
        style={{ gap: 20, paddingHorizontal: 16 }}
      >

        {/* Chart skeleton */}
        <Card style={{ width: '100%', padding: 20 }}>
          <Skeleton width="100%" height={200} />
        </Card>

        {/* Summary metric skeletons */}
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Skeleton width="48%" height={72} />
          <Skeleton width="48%" height={72} />
        </View>

      
      </Animated.View>
    );
  }

  // Render content
  return (
    <Animated.View entering={FadeInDown.duration(400).springify()} exiting={FadeOutUp.duration(300)} style={{ gap: 20, paddingHorizontal: 16 }}>
      {error ? (
        <Card style={{ width: '100%', padding: 24, alignItems: 'center' }}>
          <Text variant="body" style={{ color: '#FF3B30' }}>{error}</Text>
        </Card>
      ) : !hasData || !hasChartData ? (
        <Card style={{ width: '100%', padding: 24, alignItems: 'center' }}>
          <Text variant="body" style={{ opacity: 0.6 }}>No data available for this week</Text>
        </Card>
      ) : (
        <>
          <Card style={{ width: '100%', padding: 20, gap: 16 }}>
            <Text variant="heading" style={{ fontWeight: '700', fontSize: 22 }}>Weekly Breakdown</Text>
            <View style={{ height: 200 }}>
              <BarChart data={chartData} />
            </View>
          </Card>

          {summaryData.length > 0 && <WeeklySummaryGrid items={summaryData} />}
          
          {comparisonData.length > 0 && (
            <ComparisonCard title="Performance Comparison" items={comparisonData} />
          )}
        </>
      )}
    </Animated.View>
  );
}

// ============================================================================
// MONTHLY VIEW
// ============================================================================

function MonthlyView() {
  const { GoalProgressCard, MonthlyComparisonCard, SleepStagesBreakdown } = require('@/components/builtComponents/metrics');
  const { user } = useAuth();

  const [metricsData, setMetricsData] = useState<MonthlyMetricsData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Fetch monthly metrics data
  const fetchMonthlyMetrics = useCallback(async () => {
    if (!user?.id) {
      setError('User not authenticated');
      return;
    }

    // Calculate current month's start and end dates
    const today = new Date();
    const monthStart = startOfMonth(today);
    const monthEnd = endOfMonth(today);
    
    const startDate = format(monthStart, 'yyyy-MM-dd');
    const endDate = format(monthEnd, 'yyyy-MM-dd');

    setIsLoading(true);
    setError(null);

    try {
      const response = await getMonthlyMetrics(user.id, startDate, endDate);
      if (response.error) {
        console.error('[MonthlyView] Error:', response.error);
        setError(response.error);
        setMetricsData(null);
      } else {
        setMetricsData(response.data);
      }
    } catch (err) {
      console.error('[MonthlyView] Exception:', err);
      setError('Failed to load monthly metrics data');
      setMetricsData(null);
    } finally {
      setIsLoading(false);
    }
  }, [user?.id]);

  // Load metrics when component mounts
  useEffect(() => {
    fetchMonthlyMetrics();
  }, [fetchMonthlyMetrics]);

  // Show loading state
  if (isLoading) {
    return (
      <Animated.View
        entering={FadeInDown.duration(400).springify()}
        exiting={FadeOutUp.duration(300)}
        style={{ gap: 20, paddingHorizontal: 16 }}
      >
        <Card style={{ width: '100%', padding: 20 }}>
          <Skeleton width="60%" height={24} style={{ marginBottom: 16 }} />
          <Skeleton width="100%" height={16} />
        </Card>

        <Card style={{ width: '100%', padding: 20 }}>
          <Skeleton width="60%" height={24} style={{ marginBottom: 16 }} />
          <Skeleton width="100%" height={100} />
        </Card>

        <Card style={{ width: '100%', padding: 20 }}>
          <Skeleton width="60%" height={24} style={{ marginBottom: 16 }} />
          <Skeleton width="100%" height={150} />
        </Card>
      </Animated.View>
    );
  }

  // Render content
  return (
    <Animated.View entering={FadeInDown.duration(400).springify()} exiting={FadeOutUp.duration(300)} style={{ gap: 20, paddingHorizontal: 16 }}>
      {error ? (
        <Card style={{ width: '100%', padding: 24, alignItems: 'center' }}>
          <Text variant="body" style={{ opacity: 0.6 }}>{error}</Text>
        </Card>
      ) : metricsData ? (
        <>
          <GoalProgressCard 
            title="Monthly Goal Progress" 
            currentValue={metricsData.goalProgress.currentValue} 
            goalValue={metricsData.goalProgress.goalValue} 
            description={metricsData.goalProgress.description} 
          />
          <MonthlyComparisonCard data={metricsData.comparisonData} />
          <SleepStagesBreakdown title="Sleep Stages Breakdown" stages={metricsData.sleepStagesData} />
        </>
      ) : (
        <Card style={{ width: '100%', padding: 24, alignItems: 'center' }}>
          <Text variant="body" style={{ opacity: 0.6 }}>No data available for this month</Text>
        </Card>
      )}
    </Animated.View>
  );
}

// ============================================================================
// YEARLY VIEW
// ============================================================================

function YearlyView() {
  const { GoalProgressCard, YearlyQualityDistribution, CumulativeStatsGrid } = require('@/components/builtComponents/metrics');
  const { user } = useAuth();

  const [metricsData, setMetricsData] = useState<YearlyMetricsData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Fetch yearly metrics data
  const fetchYearlyMetrics = useCallback(async () => {
    if (!user?.id) {
      setError('User not authenticated');
      return;
    }

    // Calculate current year's start and end dates
    const today = new Date();
    const yearStart = startOfYear(today);
    const yearEnd = endOfYear(today);
    
    const startDate = format(yearStart, 'yyyy-MM-dd');
    const endDate = format(yearEnd, 'yyyy-MM-dd');

    setIsLoading(true);
    setError(null);

    try {
      const response = await getYearlyMetrics(user.id, startDate, endDate);
      if (response.error) {
        console.error('[YearlyView] Error:', response.error);
        setError(response.error);
        setMetricsData(null);
      } else {
        setMetricsData(response.data);
      }
    } catch (err) {
      console.error('[YearlyView] Exception:', err);
      setError('Failed to load yearly metrics data');
      setMetricsData(null);
    } finally {
      setIsLoading(false);
    }
  }, [user?.id]);

  // Load metrics when component mounts
  useEffect(() => {
    fetchYearlyMetrics();
  }, [fetchYearlyMetrics]);

  // Show loading state
  if (isLoading) {
    return (
      <Animated.View
        entering={FadeInDown.duration(400).springify()}
        exiting={FadeOutUp.duration(300)}
        style={{ gap: 20, paddingHorizontal: 16 }}
      >
        <Card style={{ width: '100%', padding: 20 }}>
          <Skeleton width="60%" height={24} style={{ marginBottom: 16 }} />
          <Skeleton width="100%" height={16} />
        </Card>

        <Card style={{ width: '100%', padding: 20 }}>
          <Skeleton width="60%" height={24} style={{ marginBottom: 16 }} />
          <Skeleton width="100%" height={100} />
        </Card>

        <View style={{ flexDirection: 'row', gap: 16 }}>
          <Card style={{ flex: 1, padding: 20 }}>
            <Skeleton width="100%" height={80} />
          </Card>
          <Card style={{ flex: 1, padding: 20 }}>
            <Skeleton width="100%" height={80} />
          </Card>
        </View>
      </Animated.View>
    );
  }

  // Render content
  return (
    <Animated.View entering={FadeInDown.duration(400).springify()} exiting={FadeOutUp.duration(300)} style={{ gap: 20, paddingHorizontal: 16 }}>
      {error ? (
        <Card style={{ width: '100%', padding: 24, alignItems: 'center' }}>
          <Text variant="body" style={{ opacity: 0.6 }}>{error}</Text>
        </Card>
      ) : metricsData ? (
        <>
          <GoalProgressCard 
            title="Yearly Goal Achievement" 
            currentValue={metricsData.goalProgress.currentValue} 
            goalValue={metricsData.goalProgress.goalValue} 
            description={metricsData.goalProgress.description} 
          />
          <YearlyQualityDistribution 
            title="Yearly Quality Distribution" 
            items={metricsData.qualityDistribution} 
          />
          <CumulativeStatsGrid items={metricsData.cumulativeStats} />
        </>
      ) : (
        <Card style={{ width: '100%', padding: 24, alignItems: 'center' }}>
          <Text variant="body" style={{ opacity: 0.6 }}>No data available for this year</Text>
        </Card>
      )}
    </Animated.View>
  );
}

function showErrorToast(arg0: string, error: string) {
  throw new Error('Function not implemented.');
}
