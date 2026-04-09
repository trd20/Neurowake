import React, { useState, useRef } from 'react';
import { View, ScrollView, Dimensions, TouchableOpacity } from 'react-native';
import { Text } from '@/components/ui/text';
import { Card } from '@/components/ui/card';
import { useColor } from '@/hooks/useColor';
import * as Haptics from 'expo-haptics';
import {
  Clock,
  Moon,
  Zap,
  Brain,
  Sun,
  AlertCircle,
  Timer,
  Activity,
  BedDouble,
  Percent,
  Target,
  TrendingUp,
} from 'lucide-react-native';

const { width: screenWidth } = Dimensions.get('window');
const CARD_WIDTH = (screenWidth - 60) / 2;
const PAGE_WIDTH = screenWidth - 40;

interface MetricMetadata {
  id: string;
  label: string;
  icon: React.ComponentType<any>;
  color: string;
  description: string;
}

export interface MetricValues {
  duration: string;
  deep: string;
  efficiency: string;
  rem: string;
  light: string;
  awakenings: string;
  remLatency: string;
  onset: string;
}

export interface QuickMetricsCarouselProps {
  values?: Partial<MetricValues>;
  onMetricPress?: (metricId: string) => void;
}

// Fixed metric metadata - never changes
const METRICS_METADATA: MetricMetadata[] = [
  { id: 'duration', label: 'Duration', icon: Clock, color: '#AF52DE', description: 'Total time spent sleeping' },
  { id: 'deep', label: 'Deep Sleep', icon: Moon, color: '#AF52DE', description: 'Restorative deep sleep phase' },
  { id: 'efficiency', label: 'Efficiency', icon: Zap, color: '#34C759', description: 'Percentage of time in bed spent sleeping' },
  { id: 'rem', label: 'REM', icon: Brain, color: '#FF2D92', description: 'Rapid Eye Movement sleep for memory consolidation' },
  { id: 'light', label: 'Light Sleep', icon: Sun, color: '#FF9F0A', description: 'Light sleep between deeper stages' },
  { id: 'awakenings', label: 'Awakenings', icon: AlertCircle, color: '#64D2FF', description: 'Number of times you woke during the night' },
  { id: 'remLatency', label: 'REM Latency', icon: Timer, color: '#FF2D92', description: 'Time until first REM period' },
  { id: 'onset', label: 'Sleep Onset', icon: BedDouble, color: '#AF52DE', description: 'Time to fall asleep' },
];

// Default values for fallback
const DEFAULT_VALUES: MetricValues = {
  duration: '--',
  deep: '--',
  efficiency: '--',
  rem: '--',
  light: '--',
  awakenings: '--',
  remLatency: '--',
  onset: '--',
};  

export const QuickMetricsCarousel = React.memo<QuickMetricsCarouselProps>(function QuickMetricsCarousel({
  values,
  onMetricPress,
}) {
  const primaryColor = useColor('primary');
  const cardColor = useColor('card');
  const textColor = useColor('foreground');
  const textMutedColor = useColor('mutedForeground');

  const [currentPage, setCurrentPage] = useState(0);
  const scrollRef = useRef<ScrollView>(null);

  // Merge provided values with defaults
  const metricValues = { ...DEFAULT_VALUES, ...values };

  // Combine metadata with values
  const metrics = METRICS_METADATA.map(meta => ({
    ...meta,
    value: metricValues[meta.id as keyof MetricValues],
  }));

  // Group metrics into pages of 4
  const pages = [];
  for (let i = 0; i < metrics.length; i += 4) {
    pages.push(metrics.slice(i, i + 4));
  }

  const handleScroll = (event: any) => {
    const offsetX = event.nativeEvent.contentOffset.x;
    const page = Math.round(offsetX / PAGE_WIDTH);
    if (page !== currentPage) {
      setCurrentPage(page);
    }
  };

  

  const MetricCard = ({ metric }: { metric: typeof metrics[0] }) => {
    const Icon = metric.icon;
    return (
      <TouchableOpacity
        activeOpacity={0.8}
        onPress={() => onMetricPress?.(metric.id)}
        style={{
          width: CARD_WIDTH,
          backgroundColor: cardColor,
          borderRadius: 20,
          padding: 16,
        }}
      >
        <View
          style={{
            width: 40,
            height: 40,
            borderRadius: 12,
            backgroundColor: metric.color + '20',
            justifyContent: 'center',
            alignItems: 'center',
            marginBottom: 12,
          }}
        >
          <Icon size={20} color={metric.color} />
        </View>
        <Text
          style={{
            fontSize: 11,
            color: textMutedColor,
            textTransform: 'uppercase',
            letterSpacing: 0.5,
            marginBottom: 4,
          }}
        >
          {metric.label}
        </Text>
        <Text
          style={{
            fontSize: 22,
            fontWeight: '800',
            color: textColor,
          }}
        >
          {metric.value}
        </Text>
      </TouchableOpacity>
    );
  };

  return (
    <View>
      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={handleScroll}
        snapToInterval={PAGE_WIDTH}
        decelerationRate="fast"
        contentContainerStyle={{ paddingHorizontal: 20 }}
      >
        {pages.map((page, pageIndex) => (
          <View
            key={pageIndex}
            style={{
              width: PAGE_WIDTH,
              flexDirection: 'row',
              flexWrap: 'wrap',
              gap: 12,
            }}
          >
            {page.map((metric) => (
              <MetricCard key={metric.id} metric={metric} />
            ))}
          </View>
        ))}
      </ScrollView>

      {/* Page indicators */}
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'center',
          gap: 8,
          marginTop: 16,
        }}
      >
        {pages.map((_, index) => (
          <View
            key={index}
            style={{
              width: currentPage === index ? 20 : 8,
              height: 8,
              borderRadius: 4,
              backgroundColor:
                currentPage === index ? primaryColor : primaryColor + '40',
            }}
          />
        ))}
      </View>
    </View>
  );
});
