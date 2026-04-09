import React from 'react';
import { View } from 'react-native';
import { Text } from '@/components/ui/text';
import { useColor } from '@/hooks/useColor';
import { Moon, Sun } from 'lucide-react-native';

export interface SleepTimesDisplayProps {
  bedTime: string; // e.g., "11:07 PM"
  wakeTime: string; // e.g., "08:01 AM"
}

export function SleepTimesDisplay({ bedTime, wakeTime }: SleepTimesDisplayProps) {
  const primaryColor = useColor('primary');
  const cardColor = useColor('card');
  const textMutedColor = useColor('mutedForeground');
  const textColor = useColor('foreground');

  return (
    <View
      style={{
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginHorizontal: 20,
        gap: 12,
      }}
    >
      {/* Bed Time */}
      <View
        style={{
          flex: 1,
          backgroundColor: cardColor,
          borderRadius: 20,
          padding: 16,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
        }}
      >
        <View
          style={{
            width: 44,
            height: 44,
            borderRadius: 22,
            backgroundColor: primaryColor + '20',
            justifyContent: 'center',
            alignItems: 'center',
          }}
        >
          <Moon size={22} color={primaryColor} />
        </View>
        <View>
          <Text
            variant="caption"
            style={{
              color: textMutedColor,
              fontSize: 11,
              textTransform: 'uppercase',
              letterSpacing: 0.5,
            }}
          >
            Bedtime
          </Text>
          <Text
            style={{
              color: textColor,
              fontSize: 18,
              fontWeight: '700',
            }}
          >
            {bedTime}
          </Text>
        </View>
      </View>

      {/* Wake Time */}
      <View
        style={{
          flex: 1,
          backgroundColor: cardColor,
          borderRadius: 20,
          padding: 16,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
        }}
      >
        <View
          style={{
            width: 44,
            height: 44,
            borderRadius: 22,
            backgroundColor: '#FF9F0A20',
            justifyContent: 'center',
            alignItems: 'center',
          }}
        >
          <Sun size={22} color="#FF9F0A" />
        </View>
        <View>
          <Text
            variant="caption"
            style={{
              color: textMutedColor,
              fontSize: 11,
              textTransform: 'uppercase',
              letterSpacing: 0.5,
            }}
          >
            Wake up
          </Text>
          <Text
            style={{
              color: textColor,
              fontSize: 18,
              fontWeight: '700',
            }}
          >
            {wakeTime}
          </Text>
        </View>
      </View>
    </View>
  );
}
