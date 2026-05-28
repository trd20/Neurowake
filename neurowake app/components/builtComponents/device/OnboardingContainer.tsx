import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Onboarding, OnboardingStep } from '@/components/ui/onboarding';
import { Icon } from '@/components/ui/icon';
import { useColor } from '@/hooks/useColor';
import { Router, Bluetooth, Wifi, Shield } from 'lucide-react-native';

// ============================================================================
// Icon Components
// ============================================================================

function OnboardingIcon({ IconComponent }: { IconComponent: any }) {
  const color = useColor('primary');
  return (
    <View style={styles.iconContainer}>
      <View style={styles.iconGlow}>
        <Icon name={IconComponent} size={80} color={color} strokeWidth={1.2} />
      </View>
    </View>
  );
}

// ============================================================================
// Onboarding Steps Configuration
// ============================================================================

const STEPS: OnboardingStep[] = [
  {
    id: 'welcome',
    title: 'Connect Your Station',
    description: 'Link your Neurowake Station to unlock advanced sleep tracking and personalized insights.',
    icon: <OnboardingIcon IconComponent={Router} />,
  },
  {
    id: 'bluetooth',
    title: 'Bluetooth Connection',
    description: "We'll use Bluetooth to securely communicate with your device during setup.",
    icon: <OnboardingIcon IconComponent={Bluetooth} />,
  },
  {
    id: 'wifi',
    title: 'WiFi Setup',
    description: 'Your station needs WiFi to sync sleep data and receive updates.',
    icon: <OnboardingIcon IconComponent={Wifi} />,
  },
  {
    id: 'account',
    title: 'Account Sync',
    description: "We'll link your account so your sleep data is stored securely in the cloud.",
    icon: <OnboardingIcon IconComponent={Shield} />,
  },
];

// ============================================================================
// Component
// ============================================================================

export interface OnboardingContainerProps {
  onComplete: () => void;
  backgroundColor: string;
}

export function OnboardingContainer({ onComplete, backgroundColor }: OnboardingContainerProps) {
  return (
    <Onboarding
      steps={STEPS}
      onComplete={onComplete}
      onSkip={onComplete}
      showSkip={true}
      primaryButtonText="Start Setup"
      style={{ backgroundColor }}
    />
  );
}

// ============================================================================
// Styles
// ============================================================================

const styles = StyleSheet.create({
  iconContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconGlow: {
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#AF52DE',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.6,
    shadowRadius: 40,
    elevation: 20,
  },
});
