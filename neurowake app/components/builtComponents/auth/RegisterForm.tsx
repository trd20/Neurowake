import React, { useState } from 'react';
import { View, ViewStyle } from 'react-native';
import { Mail, Lock, User, Eye, EyeOff } from 'lucide-react-native';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { useToast } from '@/components/ui/toast';

interface RegisterFormProps {
  onSubmit: (email: string, password: string, fullName: string) => Promise<void>;
  onNavigateToLogin?: () => void;
  loading?: boolean;
  style?: ViewStyle;
}

export function RegisterForm({
  onSubmit,
  onNavigateToLogin,
  loading = false,
  style,
}: RegisterFormProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [errors, setErrors] = useState<{ 
    email?: string; 
    password?: string; 
    confirmPassword?: string;
    fullName?: string;
  }>({});
  const { error: showErrorToast } = useToast();

  const validateForm = () => {
    const newErrors: { 
      email?: string; 
      password?: string; 
      confirmPassword?: string;
      fullName?: string;
    } = {};

    if (!fullName.trim()) {
      newErrors.fullName = 'Full name is required';
    }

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

    if (!confirmPassword.trim()) {
      newErrors.confirmPassword = 'Please confirm your password';
    } else if (password !== confirmPassword) {
      newErrors.confirmPassword = 'Passwords do not match';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async () => {
    if (!validateForm()) {
      return;
    }

    try {
      await onSubmit(email, password, fullName);
    } catch (error) {
      showErrorToast(
        'Registration failed',
        error instanceof Error ? error.message : 'Something went wrong'
      );
    }
  };

  return (
    <View style={[{ gap: 24 }, style]}>
      <View style={{ gap: 8 }}>
        <Text variant="title" style={{ textAlign: 'center', fontSize: 28 }}>
          Create Account
        </Text>
        <Text variant="body" style={{ textAlign: 'center', opacity: 0.7 }}>
          Join NeuroWake and start your journey
        </Text>
      </View>

      <View style={{ gap: 16 }}>
        <Input
          icon={User}
          placeholder="Enter your full name"
          value={fullName}
          onChangeText={setFullName}
          error={errors.fullName}
          autoCapitalize="words"
          autoCorrect={false}
        />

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
          placeholder="Create a password"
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

        <Input
          icon={Lock}
          placeholder="Confirm your password"
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          error={errors.confirmPassword}
          secureTextEntry={!showConfirmPassword}
          rightComponent={() => (
            <Button
              variant="ghost"
              size="icon"
              icon={showConfirmPassword ? EyeOff : Eye}
              onPress={() => setShowConfirmPassword(!showConfirmPassword)}
            />
          )}
        />
      </View>

      <Button
        onPress={handleSubmit}
        loading={loading}
        style={{ width: '100%' }}
      >
        Create Account
      </Button>

      {onNavigateToLogin && (
        <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 }}>
          <Text variant="body" style={{ opacity: 0.7 }}>
            Already have an account?
          </Text>
          <Button variant="link" onPress={onNavigateToLogin}>
            Sign In
          </Button>
        </View>
      )}
    </View>
  );
}