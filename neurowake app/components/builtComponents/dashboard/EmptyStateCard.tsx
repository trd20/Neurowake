import React, { useEffect } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/ui/text';
import { Button } from '@/components/ui/button';
import { useColor } from '@/hooks/useColor';
import * as Haptics from 'expo-haptics';
import { Moon, Bluetooth } from 'lucide-react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
  Easing,
} from 'react-native-reanimated';

export interface EmptyStateCardProps {
  onSetupPress?: () => void;
}

export function EmptyStateCard({ onSetupPress }: EmptyStateCardProps) {
  const primaryColor = useColor('primary');
  const cardColor = useColor('card');
  const textColor = useColor('foreground');
  const textMutedColor = useColor('mutedForeground');

  // Breathing glow animation
  const glowOpacity = useSharedValue(0.3);
  const iconScale = useSharedValue(1);

  useEffect(() => {
    glowOpacity.value = withRepeat(
      withSequence(
        withTiming(0.6, { duration: 2000, easing: Easing.inOut(Easing.ease) }),
        withTiming(0.3, { duration: 2000, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      true
    );

    iconScale.value = withRepeat(
      withSequence(
        withTiming(1.05, { duration: 2000, easing: Easing.inOut(Easing.ease) }),
        withTiming(1, { duration: 2000, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      true
    );
  }, []);

  const glowStyle = useAnimatedStyle(() => ({
    shadowOpacity: glowOpacity.value,
  }));

  const iconStyle = useAnimatedStyle(() => ({
    transform: [{ scale: iconScale.value }],
  }));

  const handleSetupPress = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    onSetupPress?.();
  };

  return (
    <Animated.View
      style={[
        {
          backgroundColor: cardColor,
          borderRadius: 24,
          padding: 32,
          marginHorizontal: 20,
          alignItems: 'center',
          shadowColor: primaryColor,
          shadowOffset: { width: 0, height: 0 },
          shadowRadius: 24,
          elevation: 8,
        },
        glowStyle,
      ]}
    >
      {/* Icon with glow */}
      <Animated.View
        style={[
          {
            width: 100,
            height: 100,
            borderRadius: 50,
            backgroundColor: primaryColor + '20',
            justifyContent: 'center',
            alignItems: 'center',
            marginBottom: 24,
            borderWidth: 2,
            borderColor: primaryColor + '40',
          },
          iconStyle,
        ]}
      >
        <Moon size={48} color={primaryColor} />
      </Animated.View>

      {/* Title */}
      <Text
        style={{
          fontSize: 22,
          fontWeight: '800',
          color: textColor,
          textAlign: 'center',
          marginBottom: 8,
        }}
      >
        Ready to Start Tracking?
      </Text>

      {/* Description */}
      <Text
        style={{
          fontSize: 15,
          color: textMutedColor,
          textAlign: 'center',
          lineHeight: 22,
          marginBottom: 24,
        }}
      >
        Connect your Neurowake device to begin tracking your sleep patterns and
        unlock personalized insights.
      </Text>

      {/* CTA Button */}
      <Button
        onPress={handleSetupPress}
        icon={Bluetooth}
        style={{
          width: '100%',
          borderRadius: 999,
          backgroundColor: primaryColor,
          shadowColor: primaryColor,
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: 0.4,
          shadowRadius: 12,
          elevation: 8,
        }}
      >
        Set Up Device
      </Button>
    </Animated.View>
  );
}
