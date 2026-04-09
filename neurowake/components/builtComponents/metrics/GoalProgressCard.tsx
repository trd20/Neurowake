import React, { useEffect } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/ui/text';
import { useColor } from '@/hooks/useColor';
import { Target } from 'lucide-react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  Easing,
} from 'react-native-reanimated';

export interface GoalProgressProps {
  title?: string;
  currentValue: number;
  goalValue: number;
  unit?: string;
  description?: string;
  insightText?: string;
}

export function GoalProgressCard({
  title = 'Sleep Goal',
  currentValue,
  goalValue,
  unit = 'nights',
  description,
  insightText,
}: GoalProgressProps) {
  const primaryColor = useColor('primary');
  const cardColor = useColor('card');
  const textColor = useColor('foreground');
  const textMutedColor = useColor('mutedForeground');
  const backgroundColor = useColor('background');

  const percentage = Math.min((currentValue / goalValue) * 100, 100);
  const progressWidth = useSharedValue(0);

  useEffect(() => {
    progressWidth.value = withTiming(percentage, {
      duration: 800,
      easing: Easing.out(Easing.quad), // Smooth quadratic easing
    });
  }, [percentage]);

  const progressStyle = useAnimatedStyle(() => ({
    width: `${progressWidth.value}%`,
  }));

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
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View
            style={{
              width: 40,
              height: 40,
              borderRadius: 12,
              backgroundColor: primaryColor + '20',
              justifyContent: 'center',
              alignItems: 'center',
            }}
          >
            <Target size={20} color={primaryColor} />
          </View>
          <Text
            style={{
              fontSize: 16,
              fontWeight: '700',
              color: textColor,
            }}
          >
            {title}
          </Text>
        </View>
        <Text
          style={{
            fontSize: 24,
            fontWeight: '800',
            color: primaryColor,
          }}
        >
          {Math.round(percentage)}%
        </Text>
      </View>

      {/* Progress bar */}
      <View
        style={{
          height: 16,
          backgroundColor: backgroundColor,
          borderRadius: 8,
          overflow: 'hidden',
          marginBottom: 16,
        }}
      >
        <Animated.View
          style={[
            {
              height: '100%',
              backgroundColor: primaryColor,
              borderRadius: 8,
              shadowColor: primaryColor,
              shadowOffset: { width: 0, height: 0 },
              shadowOpacity: 0.5,
              shadowRadius: 8,
            },
            progressStyle,
          ]}
        />
      </View>

      {/* Stats */}
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: insightText ? 12 : 0,
        }}
      >
        <Text
          style={{
            fontSize: 14,
            color: textMutedColor,
          }}
        >
          {currentValue} of {goalValue} {unit}
        </Text>
        {description && (
          <Text
            style={{
              fontSize: 13,
              color: textMutedColor,
            }}
          >
            {description}
          </Text>
        )}
      </View>

      {/* Insight Text */}
      {insightText && (
        <Text
          style={{
            fontSize: 13,
            fontStyle: 'italic',
            color: textMutedColor,
            opacity: 0.8,
          }}
        >
          {insightText}
        </Text>
      )}
    </View>
  );
}
