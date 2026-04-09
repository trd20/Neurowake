import React from 'react';
import { View, TouchableOpacity, ViewStyle } from 'react-native';
import { Text } from '@/components/ui/text';
import { useColor } from '@/hooks/useColor';
import * as Haptics from 'expo-haptics';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

export interface SettingsToggleProps {
  label: string;
  description?: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  disabled?: boolean;
  style?: ViewStyle;
}

export function SettingsToggle({
  label,
  description,
  value,
  onValueChange,
  disabled = false,
  style,
}: SettingsToggleProps) {
  const primaryColor = useColor('primary');
  const mutedColor = useColor('textMuted');
  const cardColor = useColor('card');
  const borderColor = useColor('border');

  const translateX = useSharedValue(value ? 20 : 0);

  React.useEffect(() => {
    translateX.value = withSpring(value ? 20 : 0, {
      damping: 15,
      stiffness: 200,
    });
  }, [value]);

  const thumbStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }));

  const handleToggle = () => {
    if (!disabled) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      onValueChange(!value);
    }
  };

  return (
    <TouchableOpacity
      onPress={handleToggle}
      activeOpacity={0.8}
      disabled={disabled}
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingVertical: 16,
          paddingHorizontal: 4,
          minHeight: 56,
          opacity: disabled ? 0.5 : 1,
        },
        style,
      ]}
    >
      <View style={{ flex: 1, marginRight: 16 }}>
        <Text style={{ fontSize: 16, fontWeight: '500' }}>{label}</Text>
        {description && (
          <Text
            variant="caption"
            style={{ color: mutedColor, fontSize: 13, marginTop: 4 }}
          >
            {description}
          </Text>
        )}
      </View>

      {/* Custom Toggle Switch with Purple Accent */}
      <View
        style={{
          width: 50,
          height: 30,
          borderRadius: 15,
          backgroundColor: value ? primaryColor : borderColor,
          justifyContent: 'center',
          paddingHorizontal: 3,
          // Glow effect when on
          shadowColor: value ? primaryColor : 'transparent',
          shadowOffset: { width: 0, height: 0 },
          shadowOpacity: value ? 0.5 : 0,
          shadowRadius: value ? 8 : 0,
          elevation: value ? 4 : 0,
        }}
      >
        <Animated.View
          style={[
            {
              width: 24,
              height: 24,
              borderRadius: 12,
              backgroundColor: '#FFFFFF',
              shadowColor: '#000',
              shadowOffset: { width: 0, height: 2 },
              shadowOpacity: 0.2,
              shadowRadius: 4,
              elevation: 4,
            },
            thumbStyle,
          ]}
        />
      </View>
    </TouchableOpacity>
  );
}
