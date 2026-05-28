import React, { useEffect, useState } from 'react';
import { View, ViewStyle, LayoutChangeEvent } from 'react-native';
import { Text } from '@/components/ui/text';
import { useColor } from '@/hooks/useColor';
import Svg, { Path, G, Line, Text as SvgText, Rect, Defs, LinearGradient, Stop } from 'react-native-svg';
import Animated, { useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import { Moon } from 'lucide-react-native';

const AnimatedPath = Animated.createAnimatedComponent(Path);

export interface SleepStagePoint {
  time: string; // e.g., "23:00"
  stage: 0 | 1 | 2 | 3; // 0=Awake, 1=Light, 2=Deep, 3=REM
}

export interface HypnogramChartProps {
  data: SleepStagePoint[];
  height?: number;
  style?: ViewStyle;
  animated?: boolean;
}

const STAGE_COLORS: Record<number, string> = {
  0: '#FFD60A', // Awake - Yellow
  1: '#FF9F0A', // Light - Orange
  2: '#AF52DE', // Deep - Purple
  3: '#FF2D92', // REM - Pink
};

const STAGE_LABELS = ['Awake', 'Light', 'Deep', 'REM'];

export function HypnogramChart({
  data,
  height = 160,
  style,
  animated = true,
}: HypnogramChartProps) {
  const [containerWidth, setContainerWidth] = useState(300);
  const mutedColor = useColor('textMuted');
  const borderColor = useColor('border');
  const cardColor = useColor('card');

  const handleLayout = (event: LayoutChangeEvent) => {
    const { width } = event.nativeEvent.layout;
    if (width > 0) {
      setContainerWidth(width);
    }
  };

  // Empty state when no data
  if (!data.length) {
    return (
      <View 
        style={[
          { 
            width: '100%', 
            height,
            justifyContent: 'center',
            alignItems: 'center',
            backgroundColor: cardColor,
            borderRadius: 12,
          }, 
          style
        ]}
      >
        <Moon size={32} color={mutedColor} />
        <Text
          style={{
            fontSize: 13,
            color: mutedColor,
            marginTop: 12,
            textAlign: 'center',
          }}
        >
          Sleep data will appear here
        </Text>
      </View>
    );
  }

  const padding = { top: 20, right: 16, bottom: 30, left: 50 };
  const chartWidth = containerWidth - padding.left - padding.right;
  const chartHeight = height - padding.top - padding.bottom;

  // Map stage to Y position (0=top, 3=bottom for stepped visualization)
  const stageToY = (stage: number) => {
    const stageHeight = chartHeight / 4;
    return padding.top + stage * stageHeight + stageHeight / 2;
  };

  // Generate stepped path
  const generatePath = () => {
    if (data.length === 0) return '';

    const segmentWidth = chartWidth / (data.length - 1 || 1);
    let path = '';

    data.forEach((point, index) => {
      const x = padding.left + index * segmentWidth;
      const y = stageToY(point.stage);

      if (index === 0) {
        path += `M ${x} ${y}`;
      } else {
        // Stepped line: horizontal then vertical
        const prevX = padding.left + (index - 1) * segmentWidth;
        path += ` H ${x} V ${y}`;
      }
    });

    return path;
  };

  // Generate filled areas for each stage
  const generateAreaPath = () => {
    if (data.length === 0) return '';

    const segmentWidth = chartWidth / (data.length - 1 || 1);
    let path = '';
    const bottomY = padding.top + chartHeight;

    // Start at bottom left
    path += `M ${padding.left} ${bottomY}`;

    data.forEach((point, index) => {
      const x = padding.left + index * segmentWidth;
      const y = stageToY(point.stage);

      if (index === 0) {
        path += ` L ${x} ${y}`;
      } else {
        const prevX = padding.left + (index - 1) * segmentWidth;
        path += ` H ${x} V ${y}`;
      }
    });

    // Close path to bottom right
    path += ` L ${padding.left + chartWidth} ${bottomY} Z`;

    return path;
  };

  // Get unique time labels (every 2-3 hours)
  const getTimeLabels = () => {
    if (data.length <= 1) return data.map((d) => d.time);
    const step = Math.ceil(data.length / 5);
    return data.filter((_, i) => i % step === 0 || i === data.length - 1).map((d) => d.time);
  };

  return (
    <View style={[{ width: '100%' }, style]} onLayout={handleLayout}>
      <Svg width={containerWidth} height={height}>
        <Defs>
          <LinearGradient id="areaGradient" x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor="#AF52DE" stopOpacity="0.4" />
            <Stop offset="50%" stopColor="#FF2D92" stopOpacity="0.2" />
            <Stop offset="100%" stopColor="#FF9F0A" stopOpacity="0.1" />
          </LinearGradient>
        </Defs>

        {/* Y-axis labels */}
        {STAGE_LABELS.map((label, index) => (
          <SvgText
            key={label}
            x={padding.left - 8}
            y={stageToY(index)}
            fill={mutedColor}
            fontSize={10}
            textAnchor="end"
            alignmentBaseline="middle"
          >
            {label}
          </SvgText>
        ))}

        {/* Horizontal grid lines */}
        {[0, 1, 2, 3].map((stage) => (
          <Line
            key={`grid-${stage}`}
            x1={padding.left}
            y1={stageToY(stage)}
            x2={padding.left + chartWidth}
            y2={stageToY(stage)}
            stroke={borderColor}
            strokeWidth={0.5}
            strokeDasharray="4,4"
          />
        ))}

        {/* Filled area */}
        <Path
          d={generateAreaPath()}
          fill="url(#areaGradient)"
        />

        {/* Stepped line */}
        <Path
          d={generatePath()}
          stroke="#AF52DE"
          strokeWidth={2}
          fill="none"
          strokeLinecap="round"
        />

        {/* X-axis time labels */}
        {getTimeLabels().map((time, index) => {
          const dataIndex = data.findIndex((d) => d.time === time);
          const segmentWidth = chartWidth / (data.length - 1 || 1);
          const x = padding.left + dataIndex * segmentWidth;

          return (
            <SvgText
              key={`time-${index}`}
              x={x}
              y={height - 8}
              fill={mutedColor}
              fontSize={10}
              textAnchor="middle"
            >
              {time}
            </SvgText>
          );
        })}
      </Svg>
    </View>
  );
}
