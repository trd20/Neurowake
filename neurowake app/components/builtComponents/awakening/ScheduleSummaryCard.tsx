import React from 'react';
import { Card } from '@/components/ui/card';
import { View } from '@/components/ui/view';
import { Text } from '@/components/ui/text';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { Separator } from '@/components/ui/separator';
import { useColor } from '@/hooks/useColor';
import { WindowSlider } from './WindowSlider';
import { formatTime } from './utils';

export interface ScheduleSummaryCardProps {
  bedtime: Date;
  wakeTime: Date;
  windowMinutes: number;
  isEditing: boolean;
  editBedtime: Date;
  editWakeTime: Date;
  editWindowMinutes: number;
  onEditPress: () => void;
  onSavePress: () => void;
  onDiscardPress: () => void;
  onEditBedtimeChange: (next: Date) => void;
  onEditWakeTimeChange: (next: Date) => void;
  onEditWindowMinutesChange: (next: number) => void;
  durationError?: string | null;
}

export function ScheduleSummaryCard({
  bedtime,
  wakeTime,
  windowMinutes,
  isEditing,
  editBedtime,
  editWakeTime,
  editWindowMinutes,
  onEditPress,
  onSavePress,
  onDiscardPress,
  onEditBedtimeChange,
  onEditWakeTimeChange,
  onEditWindowMinutesChange,
  durationError,
}: ScheduleSummaryCardProps) {
  const mutedFg = useColor('mutedForeground');
  const red = useColor('red');
  const text = useColor('text');

  const Row = ({ label, value }: { label: string; value: string }) => (
    <View
      style={{
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 10,
      }}
    >
      <Text variant='caption' style={{ color: mutedFg }}>
        {label}
      </Text>
      <Text style={{ fontWeight: '800', color: text }}>{value}</Text>
    </View>
  );

  return (
    <Card>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text variant='subtitle' style={{ fontWeight: '700', color: text }}>
          Tonight
        </Text>
        {!isEditing ? (
          <Button variant='ghost' size='sm' onPress={onEditPress}>
            Edit
          </Button>
        ) : null}
      </View>

      <View style={{ marginTop: 10 }}>
        <Separator />
      </View>

      {!isEditing ? (
        <View style={{ marginTop: 6 }}>
          <Row label='Bedtime' value={formatTime(bedtime)} />
          <Separator />
          <Row label='Wake-up' value={formatTime(wakeTime)} />
          <Separator />
          <Row label='Window' value={`${windowMinutes} min`} />
        </View>
      ) : (
        <View style={{ marginTop: 16, gap: 12 }}>
          <DatePicker
            mode='time'
            variant='outline'
            timeFormat='24'
            label='Bedtime'
            value={editBedtime}
            onChange={(d) => d && onEditBedtimeChange(d)}
          />
          <DatePicker
            mode='time'
            variant='outline'
            timeFormat='24'
            label='Wake-up'
            value={editWakeTime}
            onChange={(d) => d && onEditWakeTimeChange(d)}
            error={durationError ? ' ' : undefined}
          />
          {durationError ? (
            <Text style={{ color: red }}>{durationError}</Text>
          ) : null}

          <WindowSlider
            valueMinutes={editWindowMinutes}
            onChangeMinutes={onEditWindowMinutesChange}
          />

          <View style={{ marginTop: 6, flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Button
                variant='success'
                onPress={onSavePress}
                disabled={!!durationError}
              >
                Save Changes
              </Button>
            </View>
            <View style={{ flex: 1 }}>
              <Button variant='outline' onPress={onDiscardPress}>
                Discard
              </Button>
            </View>
          </View>
          {durationError ? (
            <Text variant='caption' style={{ color: mutedFg }}>
              Fix the time range to save.
            </Text>
          ) : null}
        </View>
      )}
    </Card>
  );
}
