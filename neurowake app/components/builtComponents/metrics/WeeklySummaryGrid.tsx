import React from 'react';
import { View } from 'react-native';
import { Text } from '@/components/ui/text';
import { Card } from '@/components/ui/card';
import { useColor } from '@/hooks/useColor';

export interface WeeklySummaryItem {
  title: string;
  value: string;
  subtitle?: string;
  trend?: 'up' | 'down' | 'neutral';
  trendValue?: string;
}

export interface WeeklySummaryGridProps {
  items: WeeklySummaryItem[];
}

export function WeeklySummaryGrid({ items }: WeeklySummaryGridProps) {
  const cardColor = useColor('card');
  const textColor = useColor('foreground');
  const textMutedColor = useColor('mutedForeground');

  // Don't render if there are no items
  if (!items || items.length === 0) {
    return null;
  }

  const getTrendColor = (trend?: 'up' | 'down' | 'neutral') => {
    switch (trend) {
      case 'up':
        return '#34C759';
      case 'down':
        return '#FF3B30';
      default:
        return textMutedColor;
    }
  };

  return (
    <View
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 12,
      }}
    >
      {items.map((item, index) => (
        <View
          key={index}
          style={{
            width: '48%',
            backgroundColor: cardColor,
            borderRadius: 20,
            padding: 16,
          }}
        >
          <Text
            style={{
              fontSize: 12,
              color: textMutedColor,
              marginBottom: 8,
              letterSpacing: 0.5,
            }}
          >
            {item.title}
          </Text>
          <Text
            style={{
              fontSize: 24,
              fontWeight: '800',
              color: textColor,
            }}
          >
            {item.value}
          </Text>
          {item.subtitle && (
            <Text
              style={{
                fontSize: 13,
                color: textMutedColor,
                marginTop: 4,
              }}
            >
              {item.subtitle}
            </Text>
          )}
          {item.trend && item.trendValue && (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                marginTop: 8,
              }}
            >
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: '600',
                  color: getTrendColor(item.trend),
                }}
              >
                {item.trend === 'up' ? '↑' : item.trend === 'down' ? '↓' : '→'}{' '}
                {item.trendValue}
              </Text>
              <Text
                style={{
                  fontSize: 11,
                  color: textMutedColor,
                }}
              >
                vs last week
              </Text>
            </View>
          )}
        </View>
      ))}
    </View>
  );
}
