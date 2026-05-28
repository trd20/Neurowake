import React from 'react';
import { View, ViewStyle } from 'react-native';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { Icon } from '@/components/ui/icon';
import { useColor } from '@/hooks/useColor';
import { LucideIcon } from 'lucide-react-native';

export interface MetricCardProps {
  label: string;
  value: string;
  subtitle?: string;
  icon?: LucideIcon;
  style?: ViewStyle;
}

export function MetricCard({
  label,
  value,
  subtitle,
  icon,
  style,
}: MetricCardProps) {
  const primaryColor = useColor('primary');
  const mutedColor = useColor('textMuted');

  return (
    <Card
      style={{
        flex: 1,
        minWidth: 140,
        paddingVertical: 16,
        paddingHorizontal: 16,
        ...style,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
        {icon && (
          <View
            style={{
              width: 28,
              height: 28,
              borderRadius: 14,
              backgroundColor: primaryColor + '20',
              alignItems: 'center',
              justifyContent: 'center',
              marginRight: 8,
            }}
          >
            <Icon name={icon} size={14} color={primaryColor} />
          </View>
        )}
        <Text variant="caption">{label}</Text>
      </View>
      <Text
        variant="title"
        style={{ fontWeight: '800', fontSize: 22, marginBottom: subtitle ? 2 : 0 }}
      >
        {value}
      </Text>
      {subtitle && (
        <Text variant="caption" style={{ color: mutedColor, fontSize: 13 }}>
          {subtitle}
        </Text>
      )}
    </Card>
  );
}
