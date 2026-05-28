import React from 'react';
import { View } from 'react-native';
import { Text } from '@/components/ui/text';
import { useColor } from '@/hooks/useColor';

export interface SleepStageBreakdownItem {
  stage: 'awake' | 'light' | 'rem' | 'deep';
  percentage: number;
  duration: string;
}

export interface SleepStagesBreakdownProps {
  stages: SleepStageBreakdownItem[];
  title?: string;
}

const STAGE_COLORS: Record<string, string> = {
  awake: '#64D2FF',
  light: '#FF9F0A',
  rem: '#FF2D92',
  deep: '#AF52DE',
};

const STAGE_LABELS: Record<string, string> = {
  awake: 'Awake',
  light: 'Light Sleep',
  rem: 'REM Sleep',
  deep: 'Deep Sleep',
};

export function SleepStagesBreakdown({
  stages,
  title = 'Sleep Stages Breakdown',
}: SleepStagesBreakdownProps) {
  const cardColor = useColor('card');
  const textColor = useColor('foreground');
  const textMutedColor = useColor('mutedForeground');

  // Sort stages by order: deep, rem, light, awake
  const sortOrder = ['deep', 'rem', 'light', 'awake'];
  const sortedStages = [...stages].sort(
    (a, b) => sortOrder.indexOf(a.stage) - sortOrder.indexOf(b.stage)
  );

  return (
    <View
      style={{
        backgroundColor: cardColor,
        borderRadius: 24,
        padding: 20,
      }}
    >
      <Text
        style={{
          fontSize: 16,
          fontWeight: '700',
          color: textColor,
          marginBottom: 20,
        }}
      >
        {title}
      </Text>

      {/* Stacked progress bar */}
      <View
        style={{
          height: 12,
          borderRadius: 6,
          flexDirection: 'row',
          overflow: 'hidden',
          marginBottom: 20,
        }}
      >
        {sortedStages.map((stage, index) => (
          <View
            key={stage.stage}
            style={{
              flex: stage.percentage,
              backgroundColor: STAGE_COLORS[stage.stage],
              borderTopLeftRadius: index === 0 ? 6 : 0,
              borderBottomLeftRadius: index === 0 ? 6 : 0,
              borderTopRightRadius: index === sortedStages.length - 1 ? 6 : 0,
              borderBottomRightRadius: index === sortedStages.length - 1 ? 6 : 0,
            }}
          />
        ))}
      </View>

      {/* Legend */}
      <View style={{ gap: 12 }}>
        {sortedStages.map((stage) => (
          <View
            key={stage.stage}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View
                style={{
                  width: 12,
                  height: 12,
                  borderRadius: 3,
                  backgroundColor: STAGE_COLORS[stage.stage],
                }}
              />
              <Text
                style={{
                  fontSize: 14,
                  color: textColor,
                }}
              >
                {STAGE_LABELS[stage.stage]}
              </Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Text
                style={{
                  fontSize: 14,
                  fontWeight: '600',
                  color: textColor,
                }}
              >
                {stage.duration}
              </Text>
              <Text
                style={{
                  fontSize: 13,
                  color: textMutedColor,
                  width: 40,
                  textAlign: 'right',
                }}
              >
                {stage.percentage}%
              </Text>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}
