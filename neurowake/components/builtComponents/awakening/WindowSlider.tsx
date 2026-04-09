import React, { useMemo } from 'react';
import { View } from '@/components/ui/view';
import { Text } from '@/components/ui/text';
import { Progress } from '@/components/ui/progress';
import { useColor } from '@/hooks/useColor';
import { clamp } from './utils';

export interface WindowSliderProps {
  valueMinutes: number; // 0-60
  onChangeMinutes: (next: number) => void;
  disabled?: boolean;
}

export function WindowSlider({
  valueMinutes,
  onChangeMinutes,
  disabled = false,
}: WindowSliderProps) {
  const mutedFg = useColor('mutedForeground');
  const text = useColor('text');

  const clampedMinutes = clamp(valueMinutes, 0, 60);

  const percent = useMemo(
    () => (clampedMinutes / 60) * 100,
    [clampedMinutes]
  );

  const handleProgressChange = (p: number) => {
    if (disabled) return;
    const rawMinutes = (p / 100) * 60;
    const stepped = Math.round(rawMinutes / 5) * 5;
    onChangeMinutes(clamp(stepped, 0, 60));
  };

  return (
    <View style={{ gap: 10 }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'baseline',
          justifyContent: 'space-between',
        }}
      >
        <Text variant='subtitle' style={{ fontWeight: '700', color: text }}>
          Smart window
        </Text>
        <Text variant='caption' style={{ color: mutedFg }}>
          {clampedMinutes} min window
        </Text>
      </View>

      <Progress
        value={percent}
        interactive={!disabled}
        height={12}
        onValueChange={handleProgressChange}
        style={{ opacity: disabled ? 0.5 : 1 }}
      />

      <Text variant='caption' style={{ color: mutedFg }}>
        Adjust how flexible your wake-up time can be.
      </Text>
    </View>
  );
}
