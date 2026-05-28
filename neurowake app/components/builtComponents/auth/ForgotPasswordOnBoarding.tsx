import React, { useState } from 'react';
import { View, ViewStyle } from 'react-native';
import { Mail, ArrowLeft } from 'lucide-react-native';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { useToast } from '@/components/ui/toast';

interface ForgotPasswordOnBoardingProps {
  onSubmit: (email: string) => Promise<void>;
  onNavigateBack?: () => void;
  loading?: boolean;
  style?: ViewStyle;
}

export function ForgotPasswordOnBoarding({
  onSubmit,
  onNavigateBack,
  loading = false,
  style,
}: ForgotPasswordOnBoardingProps) {
  const [email, setEmail] = useState('');
  const [errors, setErrors] = useState<{ email?: string }>({});
  const [isSubmitted, setIsSubmitted] = useState(false);
  const { error: showErrorToast, success: showSuccessToast } = useToast();

  const validateForm = () => {
    const newErrors: { email?: string } = {};

    if (!email.trim()) {
      newErrors.email = 'Email is required';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      newErrors.email = 'Please enter a valid email';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async () => {
    if (!validateForm()) {
      return;
    }

    try {
      await onSubmit(email);
      setIsSubmitted(true);
      showSuccessToast(
        'Reset link sent',
        'Check your email for password reset instructions'
      );
    } catch (error) {
      showErrorToast(
        'Reset failed',
        error instanceof Error ? error.message : 'Something went wrong'
      );
    }
  };

  if (isSubmitted) {
    return (
      <View style={[{ gap: 24, alignItems: 'center' }, style]}>
        <View style={{ gap: 12, alignItems: 'center' }}>
          <Text variant="title" style={{ fontSize: 28, textAlign: 'center' }}>
            Check Your Email
          </Text>
          <Text variant="body" style={{ textAlign: 'center', opacity: 0.7 }}>
            We've sent password reset instructions to:
          </Text>
          <Text variant="subtitle" style={{ textAlign: 'center' }}>
            {email}
          </Text>
        </View>

        <View style={{ gap: 12, alignItems: 'center' }}>
          <Text variant="body" style={{ textAlign: 'center', opacity: 0.7 }}>
            Follow the link in your email to create a new password.
          </Text>
          
          <Button
            variant="outline"
            onPress={() => {
              setIsSubmitted(false);
              setEmail('');
              setErrors({});
            }}
          >
            Try different email
          </Button>
        </View>

        {onNavigateBack && (
          <Button variant="ghost" icon={ArrowLeft} onPress={onNavigateBack}>
            Back to Sign In
          </Button>
        )}
      </View>
    );
  }

  return (
    <View style={[{ gap: 24 }, style]}>
      <View style={{ gap: 8 }}>
        <Text variant="title" style={{ textAlign: 'center', fontSize: 28 }}>
          Reset Password
        </Text>
        <Text variant="body" style={{ textAlign: 'center', opacity: 0.7 }}>
          Enter your email and we'll send you reset instructions
        </Text>
      </View>

      <Input
        icon={Mail}
        placeholder="Enter your email"
        value={email}
        onChangeText={setEmail}
        error={errors.email}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
      />

      <View style={{ gap: 12 }}>
        <Button
          onPress={handleSubmit}
          loading={loading}
          style={{ width: '100%' }}
        >
          Send Reset Link
        </Button>

        {onNavigateBack && (
          <Button variant="ghost" icon={ArrowLeft} onPress={onNavigateBack}>
            Back to Sign In
          </Button>
        )}
      </View>
    </View>
  );
}