import React from 'react';
import { View, ViewStyle } from 'react-native';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { useColor } from '@/hooks/useColor';

export interface SleepStageCardProps {
  title: string;
  value: string;
  indicatorColor: string;
  style?: ViewStyle;
}

export function SleepStageCard({
  title,
  value,
  indicatorColor,
  style,
}: SleepStageCardProps) {
  return (
    <Card
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 16,
        paddingHorizontal: 20,
        ...style,
      }}
    >
      {/* Colored indicator */}
      <View
        style={{
          width: 4,
          height: 40,
          borderRadius: 2,
          backgroundColor: indicatorColor,
          marginRight: 16,
        }}
      />
      <View style={{ flex: 1 }}>
        <Text
          variant="caption"
          style={{ marginBottom: 4 }}
        >
          {title}
        </Text>
        <Text
          variant="subtitle"
          style={{ fontWeight: '700' }}
        >
          {value}
        </Text>
      </View>
    </Card>
  );
}
