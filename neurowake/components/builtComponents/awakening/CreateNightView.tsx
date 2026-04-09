import React from 'react';
import { View } from '@/components/ui/view';
import { Text } from '@/components/ui/text';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { DatePicker } from '@/components/ui/date-picker';
import { Separator } from '@/components/ui/separator';
import { useColor } from '@/hooks/useColor';
import { Calendar } from 'lucide-react-native';
import { WindowSlider } from './WindowSlider';
import type { DatePickerProps } from '@/components/ui/date-picker';

export interface CreateNightViewProps {
  sleepTime: Date;
  wakeTime: Date;
  windowMinutes: number;
  onSleepTimeChange: (next: Date) => void;
  onWakeTimeChange: (next: Date) => void;
  onWindowMinutesChange: (next: number) => void;
  durationError?: string | null;
  hasSchedule?: boolean;
  onGoToTonight?: () => void;
}

export function CreateNightView({
  sleepTime,
  wakeTime,
  windowMinutes,
  onSleepTimeChange,
  onWakeTimeChange,
  onWindowMinutesChange,
  durationError,
  hasSchedule,
  onGoToTonight,
}: CreateNightViewProps) {
  const mutedFg = useColor('mutedForeground');
  const red = useColor('red');

  // Show message if a schedule already exists
  if (hasSchedule && onGoToTonight) {
    return (
      <View style={{ alignItems: 'center', paddingTop: 40, gap: 14 }}>
        <Icon name={Calendar} size={30} />
        <Text variant='subtitle' style={{ fontWeight: '800', textAlign: 'center' }}>
          Schedule already exists
        </Text>
        <Text style={{ color: mutedFg, textAlign: 'center', paddingHorizontal: 20 }}>
          You already have a schedule for tonight. View or edit it in the "Tonight" tab.
        </Text>
        <Button variant='secondary' onPress={onGoToTonight}>
          View Tonight
        </Button>
      </View>
    );
  }

  const pickerBaseProps: Partial<DatePickerProps> = {
    mode: 'time',
    variant: 'outline',
    timeFormat: '24',
  };

  return (
    <View style={{ gap: 16 }}>
      <Card>
        <Text variant='subtitle' style={{ fontWeight: '700', marginBottom: 12 }}>
          Time selection
        </Text>

        <DatePicker
          {...(pickerBaseProps as any)}
          label='Bedtime'
          value={sleepTime}
          onChange={(d) => d && onSleepTimeChange(d)}
        />

        <View style={{ height: 12 }} />

        <DatePicker
          {...(pickerBaseProps as any)}
          label='Wake-up'
          value={wakeTime}
          onChange={(d) => d && onWakeTimeChange(d)}
          error={durationError ? ' ' : undefined}
        />

        {durationError ? (
          <Text style={{ marginTop: 10, color: red }}>
            {durationError}
          </Text>
        ) : (
          <Text variant='caption' style={{ marginTop: 10, color: mutedFg }}>
            Pick a target sleep duration and wake time.
          </Text>
        )}

        <View style={{ marginTop: 16 }}>
          <Separator />
        </View>

        <View style={{ marginTop: 16 }}>
          <WindowSlider
            valueMinutes={windowMinutes}
            onChangeMinutes={onWindowMinutesChange}
          />
        </View>
      </Card>
    </View>
  );
}
