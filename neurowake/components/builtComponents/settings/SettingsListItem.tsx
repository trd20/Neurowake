import React from 'react';
import { View, TouchableOpacity, ViewStyle } from 'react-native';
import { Text } from '@/components/ui/text';
import { Icon } from '@/components/ui/icon';
import { useColor } from '@/hooks/useColor';
import { ChevronRight, LucideIcon } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';

export interface SettingsListItemProps {
  label: string;
  icon?: LucideIcon;
  onPress?: () => void;
  rightElement?: React.ReactNode;
  showChevron?: boolean;
  destructive?: boolean;
  style?: ViewStyle;
}

export function SettingsListItem({
  label,
  icon,
  onPress,
  rightElement,
  showChevron = true,
  destructive = false,
  style,
}: SettingsListItemProps) {
  const primaryColor = useColor('primary');
  const textColor = useColor('text');
  const mutedColor = useColor('textMuted');
  const destructiveColor = useColor('red');

  const handlePress = () => {
    if (onPress) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      onPress();
    }
  };

  return (
    <TouchableOpacity
      onPress={handlePress}
      activeOpacity={0.7}
      disabled={!onPress}
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          paddingVertical: 16,
          paddingHorizontal: 4,
          minHeight: 56,
        },
        style,
      ]}
    >
      {icon && (
        <View
          style={{
            width: 36,
            height: 36,
            borderRadius: 10,
            backgroundColor: destructive ? destructiveColor + '15' : primaryColor + '15',
            alignItems: 'center',
            justifyContent: 'center',
            marginRight: 14,
          }}
        >
          <Icon
            name={icon}
            size={18}
            color={destructive ? destructiveColor : primaryColor}
          />
        </View>
      )}
      <Text
        style={{
          flex: 1,
          fontSize: 16,
          fontWeight: '500',
          color: destructive ? destructiveColor : textColor,
        }}
      >
        {label}
      </Text>
      {rightElement}
      {showChevron && onPress && !rightElement && (
        <Icon name={ChevronRight} size={20} color={mutedColor} />
      )}
    </TouchableOpacity>
  );
}
