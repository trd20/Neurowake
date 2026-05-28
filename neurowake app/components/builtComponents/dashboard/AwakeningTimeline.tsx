import React from 'react';
import { View } from 'react-native';
import { Text } from '@/components/ui/text';
import { useColor } from '@/hooks/useColor';
import { Check, AlertCircle } from 'lucide-react-native';

export interface AwakeningTimelineProps {
  targetWindowStart: string; // e.g., "7:30 AM"
  targetWindowEnd: string; // e.g., "8:00 AM"
  actualWakeUp: string; // e.g., "7:45 AM" or "N/A"
  isOptimal: boolean;
}

export function AwakeningTimeline({
  targetWindowStart,
  targetWindowEnd,
  actualWakeUp,
  isOptimal,
}: AwakeningTimelineProps) {
  const primaryColor = useColor('primary');
  const cardColor = useColor('card');
  const textColor = useColor('foreground');
  const textMutedColor = useColor('mutedForeground');

  const hasActualWakeUp = actualWakeUp !== 'N/A';

  return (
    <View
      style={{
        backgroundColor: cardColor,
        borderRadius: 24,
        padding: 20,
        marginHorizontal: 20,
      }}
    >
      {/* Header */}
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 20,
        }}
      >
        <Text
          style={{
            fontSize: 16,
            fontWeight: '700',
            color: textColor,
          }}
        >
          Awakening Window
        </Text>
        {hasActualWakeUp ? (
          isOptimal ? (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                backgroundColor: '#34C75920',
                paddingHorizontal: 10,
                paddingVertical: 4,
                borderRadius: 12,
              }}
            >
              <Check size={14} color="#34C759" />
              <Text style={{ fontSize: 12, color: '#34C759', fontWeight: '600' }}>
                Optimal
              </Text>
            </View>
          ) : (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                backgroundColor: '#FF9F0A20',
                paddingHorizontal: 10,
                paddingVertical: 4,
                borderRadius: 12,
              }}
            >
              <AlertCircle size={14} color="#FF9F0A" />
              <Text style={{ fontSize: 12, color: '#FF9F0A', fontWeight: '600' }}>
                Early
              </Text>
            </View>
          )
        ) : null}
      </View>

      {/* Timeline */}
      <View style={{ position: 'relative', height: 60 }}>
        {/* Timeline bar */}
        <View
          style={{
            position: 'absolute',
            top: 20,
            left: 0,
            right: 0,
            height: 4,
            backgroundColor: primaryColor + '30',
            borderRadius: 2,
          }}
        />

        {/* Target window highlight */}
        <View
          style={{
            position: 'absolute',
            top: 18,
            left: '20%',
            right: '20%',
            height: 8,
            backgroundColor: '#FF9F0A40',
            borderRadius: 4,
          }}
        />

        {/* Window start marker */}
        <View
          style={{
            position: 'absolute',
            left: '20%',
            top: 10,
            alignItems: 'center',
            transform: [{ translateX: -4 }],
          }}
        >
          <View
            style={{
              width: 12,
              height: 12,
              borderRadius: 6,
              backgroundColor: '#FF9F0A',
              borderWidth: 2,
              borderColor: cardColor,
            }}
          />
          <Text
            style={{
              fontSize: 11,
              color: textMutedColor,
              marginTop: 16,
            }}
          >
            {targetWindowStart}
          </Text>
        </View>

        {/* Window end marker */}
        <View
          style={{
            position: 'absolute',
            right: '20%',
            top: 10,
            alignItems: 'center',
            transform: [{ translateX: 4 }],
          }}
        >
          <View
            style={{
              width: 12,
              height: 12,
              borderRadius: 6,
              backgroundColor: '#34C759',
              borderWidth: 2,
              borderColor: cardColor,
            }}
          />
          <Text
            style={{
              fontSize: 11,
              color: textMutedColor,
              marginTop: 16,
            }}
          >
            {targetWindowEnd}
          </Text>
        </View>

        {/* Actual wake up marker - only show if data exists */}
        {hasActualWakeUp && (
          <View
            style={{
              position: 'absolute',
              left: isOptimal ? '50%' : '10%',
              top: 6,
              alignItems: 'center',
              transform: [{ translateX: -10 }],
            }}
          >
            <View
              style={{
                width: 20,
                height: 20,
                borderRadius: 10,
                backgroundColor: '#64D2FF',
                borderWidth: 3,
                borderColor: cardColor,
                justifyContent: 'center',
                alignItems: 'center',
                shadowColor: '#64D2FF',
                shadowOffset: { width: 0, height: 0 },
                shadowOpacity: 0.6,
                shadowRadius: 8,
                elevation: 4,
              }}
            />
            <View style={{ alignItems: 'center', marginTop: 12 }}>
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: '700',
                  color: '#64D2FF',
                }}
              >
                {actualWakeUp}
              </Text>
            </View>
          </View>
        )}
      </View>

      {/* Info text */}
      <Text
        style={{
          fontSize: 13,
          color: textMutedColor,
          textAlign: 'center',
          marginTop: 24,
        }}
      >
        {hasActualWakeUp
          ? isOptimal
            ? 'You woke up during your optimal window in light sleep!'
            : 'Try to wake up within your target window for better alertness.'
          : 'Waiting for your actual wake-up time...'}
      </Text>
    </View>
  );
}
