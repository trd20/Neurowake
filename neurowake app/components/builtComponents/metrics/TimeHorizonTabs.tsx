import React from 'react';
import { View, TouchableOpacity, ViewStyle } from 'react-native';
import { Text } from '@/components/ui/text';
import { useColor } from '@/hooks/useColor';
import * as Haptics from 'expo-haptics';
import Animated, {
  useAnimatedStyle,
  withTiming,
  useSharedValue,
} from 'react-native-reanimated';

export type TimeHorizon = 'day' | '7days' | '30days' | 'yearly';

export interface TimeHorizonTabsProps {
  value: TimeHorizon;
  onValueChange: (value: TimeHorizon) => void;
  style?: ViewStyle;
}

const TABS: { value: TimeHorizon; label: string }[] = [
  { value: 'day', label: 'Day' },
  { value: '7days', label: 'Week' },
  { value: '30days', label: 'Month' },
  { value: 'yearly', label: 'Year' },
];

export function TimeHorizonTabs({
  value,
  onValueChange,
  style,
}: TimeHorizonTabsProps) {
  const primaryColor = useColor('primary');
  const backgroundColor = useColor('card');
  const mutedColor = useColor('textMuted');

  const handlePress = (tabValue: TimeHorizon) => {
    if (tabValue !== value) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      onValueChange(tabValue);
    }
  };

  return (
    <View
      style={[
        {
          flexDirection: 'row',
          backgroundColor,
          borderRadius: 16,
          padding: 4,
        },
        style,
      ]}
    >
      {TABS.map((tab) => {
        const isActive = value === tab.value;

        return (
          <TouchableOpacity
            key={tab.value}
            onPress={() => handlePress(tab.value)}
            activeOpacity={0.7}
            style={{
              flex: 1,
              paddingVertical: 10,
              paddingHorizontal: 12,
              borderRadius: 12,
              backgroundColor: isActive ? primaryColor : 'transparent',
              alignItems: 'center',
            }}
          >
            <Text
              variant="caption"
              style={{
                color: isActive ? '#FFFFFF' : mutedColor,
                fontWeight: isActive ? '600' : '400',
                fontSize: 13,
              }}
            >
              {tab.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}
