import React from 'react';
import { View, ScrollView, TouchableOpacity } from 'react-native';
import { Text } from '@/components/ui/text';
import { useColor } from '@/hooks/useColor';
import * as Haptics from 'expo-haptics';

export interface DateDot {
  date: string; // e.g., "Dec 5"
  dayName: string; // e.g., "Thu"
  isSelected?: boolean;
  hasData?: boolean;
}

export interface DateDotsSelectorProps {
  dates: DateDot[];
  selectedIndex: number;
  onSelectDate: (index: number) => void;
}

export function DateDotsSelector({
  dates,
  selectedIndex,
  onSelectDate,
}: DateDotsSelectorProps) {
  const primaryColor = useColor('primary');
  const cardColor = useColor('card');
  const textColor = useColor('foreground');
  const textMutedColor = useColor('mutedForeground');

  const handlePress = (index: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onSelectDate(index);
  };

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{
        paddingHorizontal: 16,
        gap: 12,
      }}
    >
      {dates.map((dot, index) => {
        const isSelected = index === selectedIndex;
        return (
          <TouchableOpacity
            key={index}
            onPress={() => handlePress(index)}
            activeOpacity={0.7}
            style={{
              alignItems: 'center',
              gap: 8,
            }}
          >
            <View
              style={{
                width: 48,
                height: 48,
                borderRadius: 24,
                backgroundColor: isSelected ? primaryColor : cardColor,
                justifyContent: 'center',
                alignItems: 'center',
                borderWidth: isSelected ? 0 : 1,
                borderColor: primaryColor + '30',
                shadowColor: isSelected ? primaryColor : 'transparent',
                shadowOffset: { width: 0, height: 0 },
                shadowOpacity: isSelected ? 0.5 : 0,
                shadowRadius: 12,
                elevation: isSelected ? 8 : 0,
              }}
            >
              <Text
                style={{
                  fontSize: 14,
                  fontWeight: '700',
                  color: isSelected ? '#FFFFFF' : textColor,
                }}
              >
                {dot.date.split(' ')[1] || dot.date}
              </Text>
            </View>
            <Text
              style={{
                fontSize: 11,
                fontWeight: '500',
                color: isSelected ? primaryColor : textMutedColor,
              }}
            >
              {dot.dayName}
            </Text>
            {/* Data indicator dot */}
            {dot.hasData && (
              <View
                style={{
                  width: 4,
                  height: 4,
                  borderRadius: 2,
                  backgroundColor: isSelected ? primaryColor : textMutedColor,
                  marginTop: -4,
                }}
              />
            )}
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}
