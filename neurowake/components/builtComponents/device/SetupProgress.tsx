import React from 'react';
import { View, StyleSheet, ViewStyle } from 'react-native';
import { Text } from '@/components/ui/text';
import { Icon } from '@/components/ui/icon';
import { useColor } from '@/hooks/useColor';
import { Check, Circle, Loader } from 'lucide-react-native';
import Animated, {
  useAnimatedStyle,
  withRepeat,
  withTiming,
  useSharedValue,
  withSequence,
} from 'react-native-reanimated';
import { SetupStep } from '@/hooks/useBLE';

export interface SetupProgressProps {
  currentStep: SetupStep;
  style?: ViewStyle;
}

type ProgressStep = {
  id: string;
  label: string;
  relatedSteps: SetupStep[];
};

const STEPS: ProgressStep[] = [
  {
    id: 'connect',
    label: 'Connect Device',
    relatedSteps: ['scanning', 'connecting'],
  },
  {
    id: 'wifi',
    label: 'WiFi Setup',
    relatedSteps: ['wifi_scan', 'wifi_select', 'wifi_password', 'sending_wifi'],
  },
  {
    id: 'auth',
    label: 'Sync Account',
    relatedSteps: ['sending_auth', 'verifying'],
  },
  {
    id: 'complete',
    label: 'Ready',
    relatedSteps: ['complete'],
  },
];

function getStepStatus(step: ProgressStep, currentStep: SetupStep): 'pending' | 'active' | 'complete' {
  const stepIndex = STEPS.indexOf(step);
  const currentIndex = STEPS.findIndex(s => s.relatedSteps.includes(currentStep));
  
  if (currentStep === 'complete') {
    return 'complete';
  }
  
  if (step.relatedSteps.includes(currentStep)) {
    return 'active';
  }
  
  if (stepIndex < currentIndex) {
    return 'complete';
  }
  
  return 'pending';
}

export function SetupProgress({ currentStep, style }: SetupProgressProps) {
  const primaryColor = useColor('primary');
  const successColor = useColor('green');
  const mutedColor = useColor('textMuted');
  const borderColor = useColor('border');

  const rotation = useSharedValue(0);

  React.useEffect(() => {
    rotation.value = withRepeat(
      withTiming(360, { duration: 1000 }),
      -1,
      false
    );
  }, []);

  const spinStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotation.value}deg` }],
  }));

  const renderStepIcon = (status: 'pending' | 'active' | 'complete') => {
    switch (status) {
      case 'complete':
        return (
          <View style={[styles.iconCircle, { backgroundColor: successColor }]}>
            <Icon name={Check} size={14} color="#fff" />
          </View>
        );
      case 'active':
        return (
          <Animated.View 
            style={[
              styles.iconCircle, 
              { 
                backgroundColor: primaryColor,
                shadowColor: primaryColor,
                shadowOffset: { width: 0, height: 0 },
                shadowOpacity: 0.6,
                shadowRadius: 12,
                elevation: 8,
              }, 
              spinStyle
            ]}
          >
            <Icon name={Loader} size={14} color="#fff" />
          </Animated.View>
        );
      default:
        return (
          <View style={[styles.iconCircle, { backgroundColor: 'transparent', borderWidth: 2, borderColor }]}>
            <Icon name={Circle} size={8} color={borderColor} />
          </View>
        );
    }
  };

  const renderConnector = (status: 'pending' | 'active' | 'complete') => {
    const color = status === 'complete' ? successColor : borderColor;
    return <View style={[styles.connector, { backgroundColor: color }]} />;
  };

  return (
    <View style={[styles.container, style]}>
      {STEPS.map((step, index) => {
        const status = getStepStatus(step, currentStep);
        const isLast = index === STEPS.length - 1;
        
        return (
          <View key={step.id} style={styles.stepContainer}>
            <View style={styles.stepRow}>
              {renderStepIcon(status)}
              <Text
                style={[
                  styles.stepLabel,
                  {
                    color: status === 'pending' ? mutedColor : status === 'active' ? primaryColor : successColor,
                    fontWeight: status === 'active' ? '600' : '400',
                  },
                ]}
              >
                {step.label}
              </Text>
            </View>
            {!isLast && (
              <View style={styles.connectorContainer}>
                {renderConnector(status === 'complete' ? 'complete' : 'pending')}
              </View>
            )}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingVertical: 20,
    paddingHorizontal: 4,
  },
  stepContainer: {
    alignItems: 'flex-start',
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  iconCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepLabel: {
    fontSize: 15,
    letterSpacing: 0.2,
  },
  connectorContainer: {
    marginLeft: 13,
    paddingVertical: 6,
  },
  connector: {
    width: 2,
    height: 24,
    borderRadius: 1,
  },
});
