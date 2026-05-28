import React from 'react';
import { View } from 'react-native';
import { Text } from '@/components/ui/text';
import { useColor } from '@/hooks/useColor';
import { TrendingUp, TrendingDown, Minus } from 'lucide-react-native';

export interface MonthlyComparisonData {
  currentMonth: {
    label: string;
    avgSleep: string;
    efficiency: string;
    deepSleep: string;
  };
  lastMonth: {
    label: string;
    avgSleep: string;
    efficiency: string;
    deepSleep: string;
  };
}

export interface MonthlyComparisonCardProps {
  data: MonthlyComparisonData;
}

export function MonthlyComparisonCard({ data }: MonthlyComparisonCardProps) {
  const primaryColor = useColor('primary');
  const cardColor = useColor('card');
  const textColor = useColor('foreground');
  const textMutedColor = useColor('mutedForeground');

  const compareValues = (current: string, previous: string): 'up' | 'down' | 'neutral' => {
    const currentNum = parseFloat(current);
    const previousNum = parseFloat(previous);
    if (currentNum > previousNum) return 'up';
    if (currentNum < previousNum) return 'down';
    return 'neutral';
  };

  const MetricColumn = ({
    label,
    avgSleep,
    efficiency,
    deepSleep,
    isHighlighted,
  }: {
    label: string;
    avgSleep: string;
    efficiency: string;
    deepSleep: string;
    isHighlighted?: boolean;
  }) => (
    <View
      style={{
        flex: 1,
        backgroundColor: isHighlighted ? primaryColor + '15' : 'transparent',
        borderRadius: 16,
        padding: 16,
        gap: 16,
      }}
    >
      <Text
        style={{
          fontSize: 14,
          fontWeight: '700',
          color: isHighlighted ? primaryColor : textMutedColor,
          marginBottom: 8,
        }}
      >
        {label}
      </Text>
      <View style={{ gap: 4 }}>
        <Text style={{ fontSize: 11, color: textMutedColor }}>Avg Sleep</Text>
        <Text style={{ fontSize: 18, fontWeight: '700', color: textColor }}>
          {avgSleep}
        </Text>
      </View>
      <View style={{ gap: 4 }}>
        <Text style={{ fontSize: 11, color: textMutedColor }}>Avg Efficiency</Text>
        <Text style={{ fontSize: 18, fontWeight: '700', color: textColor }}>
          {efficiency}
        </Text>
      </View>
      <View style={{ gap: 4 }}>
        <Text style={{ fontSize: 11, color: textMutedColor }}>Avg Deep Sleep</Text>
        <Text style={{ fontSize: 18, fontWeight: '700', color: textColor }}>
          {deepSleep}
        </Text>
      </View>
    </View>
  );

  const efficiencyTrend = compareValues(
    data.currentMonth.efficiency,
    data.lastMonth.efficiency
  );

  return (
    <View
      style={{
        backgroundColor: cardColor,
        borderRadius: 24,
        padding: 20,
      }}
    >
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 16,
        }}
      >
        <Text
          style={{
            fontSize: 16,
            fontWeight: '700',
            color: textColor,
          }}
        >
          Monthly Comparison
        </Text>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 4,
            backgroundColor:
              efficiencyTrend === 'up'
                ? '#34C75920'
                : efficiencyTrend === 'down'
                ? '#FF3B3020'
                : cardColor,
            paddingHorizontal: 10,
            paddingVertical: 4,
            borderRadius: 12,
          }}
        >
          {efficiencyTrend === 'up' ? (
            <TrendingUp size={14} color="#34C759" />
          ) : efficiencyTrend === 'down' ? (
            <TrendingDown size={14} color="#FF3B30" />
          ) : (
            <Minus size={14} color={textMutedColor} />
          )}
          <Text
            style={{
              fontSize: 12,
              fontWeight: '600',
              color:
                efficiencyTrend === 'up'
                  ? '#34C759'
                  : efficiencyTrend === 'down'
                  ? '#FF3B30'
                  : textMutedColor,
            }}
          >
            {efficiencyTrend === 'up'
              ? 'Improved'
              : efficiencyTrend === 'down'
              ? 'Declined'
              : 'Stable'}
          </Text>
        </View>
      </View>

      <View style={{ flexDirection: 'row', gap: 8 }}>
        <MetricColumn
          label={data.lastMonth.label}
          avgSleep={data.lastMonth.avgSleep}
          efficiency={data.lastMonth.efficiency}
          deepSleep={data.lastMonth.deepSleep}
        />
        <MetricColumn
          label={data.currentMonth.label}
          avgSleep={data.currentMonth.avgSleep}
          efficiency={data.currentMonth.efficiency}
          deepSleep={data.currentMonth.deepSleep}
          isHighlighted
        />
      </View>
    </View>
  );
}
