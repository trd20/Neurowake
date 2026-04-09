import React, { useState } from 'react';
import { View, ViewStyle, StyleSheet } from 'react-native';
import { Mail, Lock, Eye, EyeOff } from 'lucide-react-native';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { useToast } from '@/components/ui/toast';

interface LoginFormProps {
  onSubmit: (email: string, password: string) => Promise<void>;
  onNavigateToRegister?: () => void;
  onNavigateToForgotPassword?: () => void;
  loading?: boolean;
  style?: ViewStyle;
}

export function LoginForm({
  onSubmit,
  onNavigateToRegister,
  onNavigateToForgotPassword,
  loading = false,
  style,
}: LoginFormProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const { error: showErrorToast } = useToast();

  const validateForm = () => {
    const newErrors: { email?: string; password?: string } = {};

    if (!email.trim()) {
      newErrors.email = 'Email is required';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      newErrors.email = 'Please enter a valid email';
    }

    if (!password.trim()) {
      newErrors.password = 'Password is required';
    } else if (password.length < 6) {
      newErrors.password = 'Password must be at least 6 characters';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async () => {
    if (!validateForm()) {
      return;
    }

    try {
      await onSubmit(email, password);
    } catch (error) {
      showErrorToast(
        'Sign in failed',
        error instanceof Error ? error.message : 'Something went wrong'
      );
    }
  };

  return (
    <View style={[{ gap: 24 }, style]}>
      <View style={{ gap: 8 }}>
        <Text variant="title" style={{ textAlign: 'center', fontSize: 28 }}>
          Welcome Back
        </Text>
        <Text variant="body" style={{ textAlign: 'center', opacity: 0.7 }}>
          Sign in to your NeuroWake account
        </Text>
      </View>

      <View style={{ gap: 16 }}>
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

        <Input
          icon={Lock}
          placeholder="Enter your password"
          value={password}
          onChangeText={setPassword}
          error={errors.password}
          secureTextEntry={!showPassword}
          rightComponent={() => (
            <Button
              variant="ghost"
              size="icon"
              icon={showPassword ? EyeOff : Eye}
              onPress={() => setShowPassword(!showPassword)}
            />
          )}
        />
      </View>

      <View style={{ gap: 12 }}>
        <Button
          onPress={handleSubmit}
          loading={loading}
          style={{ width: '100%' }}
        >
          Sign In
        </Button>

        {onNavigateToForgotPassword && (
          <Button
            variant="ghost"
            onPress={onNavigateToForgotPassword}
            style={{ alignSelf: 'center' }}
          >
            Forgot Password?
          </Button>
        )}
      </View>

      {onNavigateToRegister && (
        <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 }}>
          <Text variant="body" style={{ opacity: 0.7 }}>
            Don't have an account?
          </Text>
          <Button variant="link" onPress={onNavigateToRegister}>
            Sign Up
          </Button>
        </View>
      )}
    </View>
  );
}