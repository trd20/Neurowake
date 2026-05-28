import React from 'react';
import { View } from 'react-native';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { Switch } from '@/components/ui/switch';
import { useColor } from '@/hooks/useColor';
import { LucideIcon } from 'lucide-react-native';
import { Icon } from '@/components/ui/icon';

export interface PrivacyToggleProps {
  icon: LucideIcon;
  label: string;
  description: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
}

export function PrivacyToggle({
  icon,
  label,
  description,
  value,
  onValueChange,
}: PrivacyToggleProps) {
  const textColor = useColor('text');
  const mutedColor = useColor('textMuted');
  const primaryColor = useColor('primary');

  return (
    <View
      style={{
        flexDirection: 'row',
        paddingVertical: 16,
        paddingHorizontal: 4,
      }}
    >
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: 12,
          backgroundColor: primaryColor + '15',
          alignItems: 'center',
          justifyContent: 'center',
          marginRight: 14,
        }}
      >
        <Icon name={icon} size={20} color={primaryColor} />
      </View>

      <View style={{ flex: 1, justifyContent: 'center' }}>
        <Text style={{ fontSize: 16, fontWeight: '600', color: textColor }}>
          {label}
        </Text>
        <Text
          style={{
            fontSize: 13,
            color: mutedColor,
            marginTop: 4,
            lineHeight: 18,
          }}
        >
          {description}
        </Text>
      </View>

      <View style={{ justifyContent: 'center', marginLeft: 12 }}>
        <Switch value={value} onValueChange={onValueChange} />
      </View>
    </View>
  );
}
