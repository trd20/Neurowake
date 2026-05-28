import React, { useMemo } from 'react';
import { Card } from '@/components/ui/card';
import { View } from '@/components/ui/view';
import { Text } from '@/components/ui/text';
import { Icon } from '@/components/ui/icon';
import { useColor } from '@/hooks/useColor';
import { Clock, Repeat } from 'lucide-react-native';
import { diffMinutesAcrossMidnight, formatDuration } from './utils';

export interface MetricsPreviewPanelProps {
  bedtime: Date;
  wakeTime: Date;
}

export function MetricsPreviewPanel({ bedtime, wakeTime }: MetricsPreviewPanelProps) {
  const mutedFg = useColor('mutedForeground');
  const text = useColor('text');
  const primary = useColor('primary');

  const totalMinutes = useMemo(
    () => diffMinutesAcrossMidnight(bedtime, wakeTime),
    [bedtime, wakeTime]
  );

  const cycles = useMemo(() => Math.max(0, Math.round(totalMinutes / 90)), [totalMinutes]);

  return (
    <Card>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 100 }}>
        <View style={{ flex: 1, flexDirection: 'row', gap: 15, alignItems: 'center' }}>
          <Icon name={Clock} size={18} color={primary} />
          <View style={{ gap: 2 }}>
            <Text variant='caption' style={{ color: mutedFg }}>
              Total duration
            </Text>
            <Text style={{ fontWeight: '800', color: text }}>
              {formatDuration(totalMinutes)}
            </Text>
          </View>
        </View>

        <View style={{ flex: 1, flexDirection: 'row', gap: 15, alignItems: 'center' }}>
          <Icon name={Repeat} size={18} color={primary} />
          <View style={{ gap: 2 }}>
            <Text variant='caption' style={{ color: mutedFg }}>
              Cycles
            </Text>
            <Text style={{ fontWeight: '800', color: text }}>
              {cycles}
            </Text>
          </View>
        </View>
      </View>
    </Card>
  );
}
