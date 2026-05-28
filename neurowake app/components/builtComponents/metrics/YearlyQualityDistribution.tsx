import React from 'react';
import { View } from 'react-native';
import { Text } from '@/components/ui/text';
import { useColor } from '@/hooks/useColor';
import { Card } from '@/components/ui/card';

export interface YearlyDistributionItem {
  category: 'Excellent' | 'Moderate' | 'Poor';
  range: string;
  percentage: number;
  nightCount: number;
}

export interface YearlyQualityDistributionProps {
  items: YearlyDistributionItem[];
  title?: string;
}

const CATEGORY_COLORS = {
  Excellent: '#22c55eff', //green
  Moderate: '#F97316', // organge
  Poor: '#f82f2fff', // red
};

export function YearlyQualityDistribution({
  items,
  title = 'Yearly Quality Distribution',
}: YearlyQualityDistributionProps) {
  const cardColor = useColor('card');
  const textColor = useColor('foreground');
  const textMutedColor = useColor('mutedForeground');
  const backgroundColor = useColor('background');

  return (
    <Card style={{ backgroundColor: cardColor, padding: 16 }}>
      <View
        style={{
          backgroundColor: 'transparent',
        }}
      >
        <Text
          style={{
            fontSize: 18,
            fontWeight: '700',
            color: textColor,
            marginBottom: 16,
          }}
        >
          {title}
        </Text> 
        <View style={{ gap: 16 }}>
          {items.map((item, index) => {
            const indicatorColor = CATEGORY_COLORS[item.category];

            return (
              <View key={index} style={{ gap: 8 }}>
                {/* Category Header */}
                <View
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    {/* Indicator Dot with Glow */}
                    <View
                      style={{
                        width: 12,
                        height: 12,
                        borderRadius: 6,
                        backgroundColor: indicatorColor,
                        shadowColor: indicatorColor,
                        shadowOffset: { width: 0, height: 0 },
                        shadowOpacity: 0.6,
                        shadowRadius: 6,
                        elevation: 4,
                      }}
                    />
                    <Text
                      style={{
                        fontSize: 14,
                        fontWeight: '600',
                        color: textColor,
                      }}
                    >
                      {item.category} ({item.range})
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text
                      style={{
                        fontSize: 16,
                        fontWeight: '700',
                        color: textColor,
                      }}
                    >
                      {item.percentage}%
                    </Text>
                    <Text
                      style={{
                        fontSize: 12,
                        color: textMutedColor,
                      }}
                    >
                      {item.nightCount} nights
                    </Text>
                  </View>
                </View>

                {/* Progress Bar */}
                <View
                  style={{
                    height: 4,
                    backgroundColor: backgroundColor,
                    borderRadius: 2,
                    overflow: 'hidden',
                  }}
                >
                  <View
                    style={{
                      width: `${item.percentage}%`,
                      height: '100%',
                      backgroundColor: indicatorColor,
                      borderRadius: 2,
                    }}
                  />
                </View>
              </View>
            );
          })}
        </View>
      </View>
    </Card>
  );
}
