import React from 'react';
import { View } from '@/components/ui/view';
import { Text } from '@/components/ui/text';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { useColor } from '@/hooks/useColor';
import { MoonStar } from 'lucide-react-native';
import { ScheduleSummaryCard, type ScheduleSummaryCardProps } from './ScheduleSummaryCard';
import { TimelineChart } from './TimelineChart';
import { MetricsPreviewPanel } from './MetricsPreviewPanel';

export interface TonightViewProps {
  hasSchedule: boolean;
  onGoToCreate: () => void;
  onDeleteNight: () => void;
  summaryCardProps?: ScheduleSummaryCardProps;
  bedtime?: Date;
  wakeTime?: Date;
  windowMinutes?: number;
}

export function TonightView({
  hasSchedule,
  onGoToCreate,
  onDeleteNight,
  summaryCardProps,
  bedtime,
  wakeTime,
  windowMinutes,
}: TonightViewProps) {
  const mutedFg = useColor('mutedForeground');

  if (!hasSchedule) {
    return (
      <View style={{ alignItems: 'center', paddingTop: 40, gap: 14 }}>
        <Icon name={MoonStar} size={30} />
        <Text variant='subtitle' style={{ fontWeight: '800', textAlign: 'center' }}>
          No schedule yet
        </Text>
        <Text style={{ color: mutedFg, textAlign: 'center', paddingHorizontal: 20 }}>
          Create a schedule in “Create Night” to preview your awakening window.
        </Text>
        <Button variant='secondary' onPress={onGoToCreate}>
          Create Night
        </Button>
      </View>
    );
  }

  if (!summaryCardProps || !bedtime || !wakeTime || windowMinutes === undefined) {
    return null;
  }

  const effectiveBedtime = summaryCardProps.isEditing
    ? summaryCardProps.editBedtime
    : bedtime;
  const effectiveWake = summaryCardProps.isEditing
    ? summaryCardProps.editWakeTime
    : wakeTime;
  const effectiveWindow = summaryCardProps.isEditing
    ? summaryCardProps.editWindowMinutes
    : windowMinutes;

  

  return (
    <View style={{ gap: 16 }}>
      <ScheduleSummaryCard {...summaryCardProps} />
      <TimelineChart
        bedtime={effectiveBedtime}
        wakeTime={effectiveWake}
        windowMinutes={effectiveWindow}
      />
      <MetricsPreviewPanel bedtime={effectiveBedtime} wakeTime={effectiveWake} />
      // button to delete night 
      <View style={{ alignItems: 'center', marginTop: 20 }}>
        <Button variant="destructive" onPress={onDeleteNight}>
          Delete Night
        </Button>
      </View>
    </View>
  );
}
