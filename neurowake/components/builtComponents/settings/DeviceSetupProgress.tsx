import React from 'react';
import { View } from 'react-native';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { Progress } from '@/components/ui/progress';
import { useColor } from '@/hooks/useColor';
import { Check, Circle } from 'lucide-react-native';
import { Icon } from '@/components/ui/icon';
import { LinearGradient } from 'expo-linear-gradient';

export interface SetupStep {
  id: string;
  label: string;
  completed: boolean;
}

export interface DeviceSetupProgressProps {
  steps: SetupStep[];
  currentStep: number;
}

export function DeviceSetupProgress({
  steps,
  currentStep,
}: DeviceSetupProgressProps) {
  const textColor = useColor('text');
  const mutedColor = useColor('textMuted');
  const cardBackground = useColor('card');
  const primaryColor = useColor('primary');

  const progress = ((currentStep + 1) / steps.length) * 100;

  return (
    <Card
      style={{
        padding: 20,
        backgroundColor: cardBackground,
        borderRadius: 20,
      }}
    >
      {/* Header */}
      <View style={{ marginBottom: 16 }}>
        <Text style={{ fontSize: 16, fontWeight: '700', color: textColor }}>
          Setup Progress
        </Text>
        <Text style={{ fontSize: 13, color: mutedColor, marginTop: 4 }}>
          Step {currentStep + 1} of {steps.length}
        </Text>
      </View>

      {/* Progress Bar */}
      <View style={{ marginBottom: 20 }}>
        <Progress value={progress} style={{ height: 8 }} />
      </View>

      {/* Steps List */}
      <View style={{ gap: 12 }}>
        {steps.map((step, index) => {
          const isCompleted = step.completed;
          const isCurrent = index === currentStep;
          const isPending = index > currentStep;

          return (
            <View
              key={step.id}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
              }}
            >
              {/* Step Indicator */}
              <View
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 16,
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginRight: 12,
                  backgroundColor: isCompleted
                    ? primaryColor + '20'
                    : isCurrent
                    ? primaryColor + '15'
                    : mutedColor + '10',
                  borderWidth: isCurrent ? 2 : 0,
                  borderColor: primaryColor,
                }}
              >
                {isCompleted ? (
                  <Icon name={Check} size={18} color={primaryColor} />
                ) : (
                  <Icon
                    name={Circle}
                    size={10}
                    color={isCurrent ? primaryColor : mutedColor}
                  />
                )}
              </View>

              {/* Step Label */}
              <Text
                style={{
                  fontSize: 15,
                  fontWeight: isCurrent ? '600' : '500',
                  color: isCompleted || isCurrent ? textColor : mutedColor,
                }}
              >
                {step.label}
              </Text>
            </View>
          );
        })}
      </View>
    </Card>
  );
}
