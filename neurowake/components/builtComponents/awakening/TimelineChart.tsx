import React, { useMemo } from 'react';
import { View } from '@/components/ui/view';
import { Text } from '@/components/ui/text';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { useColor } from '@/hooks/useColor';
import { Moon, Sun } from 'lucide-react-native';
import { clamp, diffMinutesAcrossMidnight, formatTime } from './utils';

export interface TimelineChartProps {
  bedtime: Date;
  wakeTime: Date;
  windowMinutes: number;
}

export function TimelineChart({
  bedtime,
  wakeTime,
  windowMinutes,
}: TimelineChartProps) {
  const muted = useColor('muted');
  const primary = useColor('primary');
  const mutedFg = useColor('mutedForeground');
  const text = useColor('text');

  const totalMinutes = useMemo(
    () => Math.max(1, diffMinutesAcrossMidnight(bedtime, wakeTime)),
    [bedtime, wakeTime]
  );
  const w = clamp(windowMinutes, 0, 60);
  const windowPercent = clamp((w / totalMinutes) * 100, 0, 100);

  return (
    <Card>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: 14,
        }}
      >
        <Text variant='subtitle' style={{ fontWeight: '700', color: text }}>
          Timeline
        </Text>
        <Text variant='caption' style={{ color: mutedFg }}>
          {formatTime(bedtime)} → {formatTime(wakeTime)}
        </Text>
      </View>

      <View style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Icon name={Moon} size={18} color={primary} />
            <View
            style={{
              flex: 1,
              height: 10,
              backgroundColor: muted,
              borderRadius: 10,
              overflow: 'hidden',
            }}
            >
            {/* wake window overlay at the end */}
            <View
              style={{
              position: 'absolute',
              right: 0,
              top: 0,
              bottom: 0,
              width: `${windowPercent}%`,
              backgroundColor: primary,
              }}
            />
            </View>
          <Icon name={Sun} size={18} color={primary} />
        </View>

        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <Text variant='caption' style={{ color: mutedFg }}>
            Bedtime
          </Text>
          <Text variant='caption' style={{ color: mutedFg }}>
            Wake-up
          </Text>
        </View>
      </View>
    </Card>
  );
}
