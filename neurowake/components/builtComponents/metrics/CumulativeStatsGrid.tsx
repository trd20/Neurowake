import React from 'react';
import { View } from 'react-native';
import { Text } from '@/components/ui/text';
import { useColor } from '@/hooks/useColor';
import { Calendar, Clock, Moon, Zap } from 'lucide-react-native';
import { LucideIcon } from 'lucide-react-native';

export interface CumulativeStatItem {
  label: string;
  value: string;
  icon: string;
  subtitle?: string;
}

export interface CumulativeStatsGridProps {
  items: CumulativeStatItem[];
}

const ICON_MAP: Record<string, LucideIcon> = {
  Calendar,
  Clock,
  Moon,
  Zap,
};

export function CumulativeStatsGrid({
  items,
}: CumulativeStatsGridProps) {
  const cardColor = useColor('card');
  const textColor = useColor('foreground');
  const textMutedColor = useColor('mutedForeground');
  const primaryColor = useColor('primary');

  return (
    <View
      style={{
        flexDirection: 'row',
        gap: 16,
      }}
    >
      {items.map((item, index) => {
        const Icon = ICON_MAP[item.icon] || Calendar;

        return (
          <View
            key={index}
            style={{
              flex: 1,
              backgroundColor: cardColor,
              borderRadius: 20,
              padding: 20,
              alignItems: 'center',
              justifyContent: 'center',
              gap: 12,
            }}
          >
            {/* Icon */}
            <View
              style={{
                width: 48,
                height: 48,
                borderRadius: 14,
                backgroundColor: primaryColor + '20',
                justifyContent: 'center',
                alignItems: 'center',
              }}
            >
              <Icon size={24} color={primaryColor} />
            </View>

            {/* Value */}
            <Text
              style={{
                fontSize: 32,
                fontWeight: '800',
                color: textColor,
                textAlign: 'center',
              }}
            >
              {item.value}
            </Text>

            {/* Label */}
            <Text
              style={{
                fontSize: 13,
                fontWeight: '500',
                color: textMutedColor,
                textAlign: 'center',
              }}
            >
              {item.label}
            </Text>

            {/* Optional Subtitle */}
            {item.subtitle && (
              <Text
                style={{
                  fontSize: 11,
                  color: textMutedColor,
                  opacity: 0.7,
                  textAlign: 'center',
                }}
              >
                {item.subtitle}
              </Text>
            )}
          </View>
        );
      })}
    </View>
  );
}
