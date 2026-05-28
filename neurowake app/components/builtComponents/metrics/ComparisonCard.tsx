import React from 'react';
import { View, ViewStyle } from 'react-native';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { useColor } from '@/hooks/useColor';

export interface ComparisonItem {
  label: string;
  value: string;
  date?: string;
}

export interface ComparisonCardProps {
  title: string;
  items: ComparisonItem[];
  style?: ViewStyle;
}

export function ComparisonCard({
  title,
  items,
  style,
}: ComparisonCardProps) {
  const mutedColor = useColor('textMuted');
  const primaryColor = useColor('primary');

  // Don't render if there are no items
  if (!items || items.length === 0) {
    return null;
  }

  return (
    <View style={style}>
      <Text
        variant="subtitle"
        style={{ marginBottom: 12, fontWeight: '600' }}
      >
        {title}
      </Text>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        {items.map((item, index) => (
          <Card
            key={index}
            style={{
              flex: 1,
              alignItems: 'center',
              paddingVertical: 20,
            }}
          >
            <Text
              variant="caption"
              style={{ marginBottom: 8 }}
            >
              {item.label}
            </Text>
            <Text
              variant="heading"
              style={{
                fontSize: 32,
                fontWeight: '800',
                color: primaryColor,
              }}
            >
              {item.value}
            </Text>
            {item.date && (
              <Text
                variant="caption"
                style={{ marginTop: 4, fontSize: 11, color: mutedColor }}
              >
                {item.date}
              </Text>
            )}
          </Card>
        ))}
      </View>
    </View>
  );
}
