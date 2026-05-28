import React, { useEffect, useState } from 'react';
import { View, ViewStyle, TouchableOpacity } from 'react-native';
import { useColor } from '@/hooks/useColor';
import { Text } from '@/components/ui/text';
import Svg, {
  Circle,
  Defs,
  RadialGradient,
  Stop,
  G,
} from 'react-native-svg';
import Animated, {
  useAnimatedProps,
  useSharedValue,
  withTiming,
  withSequence,
  FadeIn,
  FadeOut,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export interface SleepStageData {
  stage: 'awake' | 'light' | 'rem' | 'deep';
  duration: number; // in minutes
  label: string;
}

export interface ConcentricRingsChartProps {
  data: SleepStageData[];
  size?: number;
  style?: ViewStyle;
  animated?: boolean;
}

const STAGE_COLORS: Record<string, string> = {
  awake: '#64D2FF',   // Teal/Blue
  light: '#FF9F0A',   // Yellow/Orange
  rem: '#FF2D92',     // Pink/Red
  deep: '#AF52DE',    // Purple
};

const RING_ORDER = ['awake', 'light', 'rem', 'deep'];

export function ConcentricRingsChart({
  data,
  size = 280,
  style,
  animated = true,
}: ConcentricRingsChartProps) {
  const backgroundColor = useColor('background');
  const primaryColor = useColor('primary');
  const cardColor = useColor('card');
  const textColor = useColor('foreground');
  const mutedColor = useColor('muted');

  const [selectedStage, setSelectedStage] = useState<string | null>(null);
  const [popupPosition, setPopupPosition] = useState({ x: 0, y: 0 });
  const animationProgress = useSharedValue(0);
  const glowScale = useSharedValue(1);

  useEffect(() => {
    if (animated) {
      animationProgress.value = withTiming(1, { duration: 1200 });
    } else {
      animationProgress.value = 1;
    }
  }, [data, animated]);

  const center = size / 2;
  const strokeWidth = 18;
  const ringGap = 6;
  const startRadius = size / 2 - 50;

  // Calculate total duration for percentage
  const totalDuration = data.reduce((sum, d) => sum + d.duration, 0);

  // Early return if no valid data
  if (!data || data.length === 0 || totalDuration <= 0 || !Number.isFinite(totalDuration)) {
    return (
      <View style={[{ alignItems: 'center', justifyContent: 'center', height: size }, style]}>
        <Text variant="body" style={{ opacity: 0.6 }}>No sleep data available</Text>
      </View>
    );
  }

  // Sort data by ring order
  const sortedData = [...data].sort(
    (a, b) => RING_ORDER.indexOf(a.stage) - RING_ORDER.indexOf(b.stage)
  );

  const handleRingPress = (item: SleepStageData, index: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setSelectedStage(item.stage);
    
    // Trigger glow animation
    glowScale.value = withSequence(
      withTiming(1.15, { duration: 200 }),
      withTiming(1, { duration: 200 })
    );
  };

  const handleClosePopup = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSelectedStage(null);
  };

  const renderRing = (item: SleepStageData, index: number) => {
    const radius = startRadius - index * (strokeWidth + ringGap);
    
    // Validate radius to prevent NaN/invalid values
    if (!Number.isFinite(radius) || radius <= 0) {
      console.warn(`[ConcentricRingsChart] Invalid radius calculated: ${radius}`);
      return null;
    }
    
    const circumference = 2 * Math.PI * radius;
    const progress = item.duration / totalDuration;
    
    // Validate progress
    if (!Number.isFinite(progress) || progress < 0) {
      console.warn(`[ConcentricRingsChart] Invalid progress calculated: ${progress}`);
      return null;
    }
    
    const isSelected = selectedStage === item.stage;

    const ringAnimatedProps = useAnimatedProps(() => {
      const animatedProgress = animationProgress.value * progress;
      return {
        strokeDashoffset: circumference - animatedProgress * circumference,
      };
    });

    const glowAnimatedProps = useAnimatedProps(() => {
      const scale = isSelected ? glowScale.value : 1;
      return {
        opacity: isSelected ? 0.4 : 0,
        r: radius * scale,
      };
    });

    return (
      <G key={item.stage}>
        {/* Glow effect for selected ring */}
        <AnimatedCircle
          cx={center}
          cy={center}
          r={radius}
          stroke={STAGE_COLORS[item.stage]}
          strokeWidth={strokeWidth + 8}
          fill="none"
          animatedProps={glowAnimatedProps}
        />
        {/* Background ring */}
        <Circle
          cx={center}
          cy={center}
          r={radius}
          stroke={STAGE_COLORS[item.stage] + '30'}
          strokeWidth={strokeWidth}
          fill="none"
        />
        {/* Animated progress ring */}
        <AnimatedCircle
          cx={center}
          cy={center}
          r={radius}
          stroke={STAGE_COLORS[item.stage]}
          strokeWidth={strokeWidth}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={circumference}
          animatedProps={ringAnimatedProps}
          rotation={-90}
          origin={`${center}, ${center}`}
          onPress={() => handleRingPress(item, index)}
        />
      </G>
    );
  };

  const selectedData = sortedData.find(item => item.stage === selectedStage);
  const selectedPercentage = selectedData 
    ? Math.round((selectedData.duration / totalDuration) * 100)
    : 0;

  const formatDuration = (minutes: number) => {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    if (hours > 0) {
      return `${hours}h ${mins}m`;
    }
    return `${mins}m`;
  };

  const getStageLabel = (stage: string) => {
    const labels: Record<string, string> = {
      awake: 'Awake',
      light: 'Light Sleep',
      rem: 'REM Sleep',
      deep: 'Deep Sleep',
    };
    return labels[stage] || stage;
  };

  return (
    <View style={[{ alignItems: 'center', justifyContent: 'center' }, style]}>
      {/* Chart Container with TouchableOpacity for ring interaction */}
      <View 
        onStartShouldSetResponder={() => true}
        style={{ position: 'relative' }}
      >
        <Svg width={size} height={size}>
          <Defs>
            {/* Central glow effect */}
            <RadialGradient id="centerGlow" cx="50%" cy="50%" r="50%">
              <Stop offset="0%" stopColor={primaryColor} stopOpacity="0.3" />
              <Stop offset="60%" stopColor={primaryColor} stopOpacity="0.1" />
              <Stop offset="100%" stopColor={backgroundColor} stopOpacity="0" />
            </RadialGradient>
          </Defs>

          {/* Central glow */}
          <Circle
            cx={center}
            cy={center}
            r={startRadius - sortedData.length * (strokeWidth + ringGap) + 10}
            fill="url(#centerGlow)"
          />

          {/* Render rings from outside to inside */}
          {sortedData.map((item, index) => renderRing(item, index))}
        </Svg>

        {/* Interactive ring touch areas */}
        {sortedData.map((item, index) => {
          const radius = startRadius - index * (strokeWidth + ringGap);
          
          // Skip invalid radius calculations
          if (!Number.isFinite(radius) || radius <= 0) {
            return null;
          }
          
          const ringSize = radius * 2;
          const offset = center - radius;
          
          // Validate dimensions before rendering
          if (!Number.isFinite(ringSize) || !Number.isFinite(offset) || ringSize <= 0) {
            return null;
          }
          
          return (
            <TouchableOpacity
              key={`touch-${item.stage}`}
              onPress={() => handleRingPress(item, index)}
              style={{
                position: 'absolute',
                top: offset,
                left: offset,
                width: ringSize,
                height: ringSize,
                borderRadius: ringSize / 2,
              }}
              activeOpacity={0.7}
            />
          );
        })}
      </View>

      {/* Legend at the bottom */}
      <View style={{ marginTop: 16, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 16 }}>
        {sortedData.map((item) => (
          <View key={`legend-${item.stage}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View
              style={{
                width: 10,
                height: 10,
                borderRadius: 5,
                backgroundColor: STAGE_COLORS[item.stage],
              }}
            />
            <Text style={{ fontSize: 13, color: textColor }}>
              {getStageLabel(item.stage)}
            </Text>
          </View>
        ))}
      </View>

      {/* Popup Card positioned to the side */}
      {selectedStage !== null && selectedData && (
        <Animated.View
          entering={FadeIn.duration(200)}
          exiting={FadeOut.duration(150)}
          style={{
            position: 'absolute',
            right: 20,
            top: size / 2 - 50,
            backgroundColor: cardColor,
            borderRadius: 10,
            padding: 10,
            width: 110,
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.25,
            shadowRadius: 6,
            elevation: 6,
            borderWidth: 1,
            borderColor: STAGE_COLORS[selectedStage] + '40',
          }}
        >
          <TouchableOpacity
            onPress={handleClosePopup}
            style={{
              position: 'absolute',
              top: 2,
              right: 2,
              width: 18,
              height: 18,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text style={{ fontSize: 14, color: textColor, fontWeight: '700' }}>×</Text>
          </TouchableOpacity>

          <View style={{ gap: 6, marginTop: 2 }}>
            {/* Stage name with color indicator */}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <View
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: 3,
                  backgroundColor: STAGE_COLORS[selectedStage],
                }}
              />
              <Text style={{ fontSize: 11, fontWeight: '700', color: textColor, flex: 1 }} numberOfLines={1}>
                {getStageLabel(selectedStage)}
              </Text>
            </View>

            {/* Duration */}
            <View>
              <Text style={{ fontSize: 9, color: textColor, opacity: 0.6, marginBottom: 1 }}>
                Duration
              </Text>
              <Text style={{ fontSize: 15, fontWeight: '700', color: textColor }}>
                {formatDuration(selectedData.duration)}
              </Text>
            </View>

            {/* Percentage */}
            <View>
              <Text style={{ fontSize: 9, color: textColor, opacity: 0.6, marginBottom: 1 }}>
                % of sleep
              </Text>
              <Text style={{ fontSize: 14, fontWeight: '700', color: STAGE_COLORS[selectedStage] }}>
                {selectedPercentage}%
              </Text>
            </View>
          </View>
        </Animated.View>
      )}
    </View>
  );
}
