import React from 'react';
import { View } from 'react-native';
import { Text } from '@/components/ui/text';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Mail, Lock, CheckCircle, KeyRound, ArrowLeft } from 'lucide-react-native';

// Step 1: Email Input
interface EmailStepProps {
  email: string;
  emailError: string;
  loading: boolean;
  primaryColor: string;
  mutedColor: string;
  onEmailChange: (email: string) => void;
  onSubmit: () => void;
  onBack: () => void;
}

export function EmailStep({
  email,
  emailError,
  loading,
  primaryColor,
  mutedColor,
  onEmailChange,
  onSubmit,
  onBack,
}: EmailStepProps) {
  return (
    <View style={{ alignItems: 'center', gap: 24 }}>
      <View style={{ alignItems: 'center', gap: 12 }}>
        <Mail size={80} color={primaryColor} />
        <Text variant="title" style={{ textAlign: 'center', fontWeight: '800' }}>
          Reset Your Password
        </Text>
        <Text variant="body" style={{ textAlign: 'center', color: mutedColor, paddingHorizontal: 20 }}>
          Enter your email address and we'll send you a verification code
        </Text>
      </View>
      
      <Card style={{ width: '100%', padding: 20 }}>
        <Input
          label="Email"
          placeholder="your@email.com"
          value={email}
          onChangeText={onEmailChange}
          keyboardType="email-address"
          autoCapitalize="none"
          error={emailError}
        />
        <View style={{ height: 16 }} />
        <Button onPress={onSubmit} disabled={loading}>
          <Text style={{ color: '#FFFFFF', fontWeight: '600' }}>
            {loading ? 'Sending...' : 'Send Verification Code'}
          </Text>
        </Button>
        <View style={{ height: 12 }} />
        <Button variant="ghost" onPress={onBack}>
          <ArrowLeft size={16} color={mutedColor} />
          <Text style={{ marginLeft: 8 }}>Back to Login</Text>
        </Button>
      </Card>
    </View>
  );
}

// Step 2: OTP Verification
interface OtpStepProps {
  email: string;
  otp: string;
  otpError: string;
  loading: boolean;
  primaryColor: string;
  mutedColor: string;
  onOtpChange: (otp: string) => void;
  onSubmit: () => void;
  onResend: () => void;
}

export function OtpStep({
  email,
  otp,
  otpError,
  loading,
  primaryColor,
  mutedColor,
  onOtpChange,
  onSubmit,
  onResend,
}: OtpStepProps) {
  return (
    <View style={{ alignItems: 'center', gap: 24 }}>
      <View style={{ alignItems: 'center', gap: 12 }}>
        <KeyRound size={80} color={primaryColor} />
        <Text variant="title" style={{ textAlign: 'center', fontWeight: '800' }}>
          Verify Code
        </Text>
        <Text variant="body" style={{ textAlign: 'center', color: mutedColor, paddingHorizontal: 20 }}>
          Enter the 6-digit code we sent to {email}
        </Text>
      </View>
      
      <Card style={{ width: '100%', padding: 20 }}>
        <Input
          label="Verification Code"
          placeholder="000000"
          value={otp}
          onChangeText={onOtpChange}
          keyboardType="number-pad"
          maxLength={6}
          error={otpError}
        />
        <View style={{ height: 16 }} />
        <Button onPress={onSubmit} disabled={loading}>
          <Text style={{ color: '#FFFFFF', fontWeight: '600' }}>
            {loading ? 'Verifying...' : 'Verify Code'}
          </Text>
        </Button>
        <View style={{ height: 12 }} />
        <Button variant="ghost" onPress={onResend}>
          <Text>Resend Code</Text>
        </Button>
      </Card>
    </View>
  );
}

// Step 3: New Password
interface PasswordStepProps {
  newPassword: string;
  confirmPassword: string;
  passwordError: string;
  loading: boolean;
  primaryColor: string;
  mutedColor: string;
  onNewPasswordChange: (password: string) => void;
  onConfirmPasswordChange: (password: string) => void;
  onSubmit: () => void;
}

export function PasswordStep({
  newPassword,
  confirmPassword,
  passwordError,
  loading,
  primaryColor,
  mutedColor,
  onNewPasswordChange,
  onConfirmPasswordChange,
  onSubmit,
}: PasswordStepProps) {
  return (
    <View style={{ alignItems: 'center', gap: 24 }}>
      <View style={{ alignItems: 'center', gap: 12 }}>
        <Lock size={80} color={primaryColor} />
        <Text variant="title" style={{ textAlign: 'center', fontWeight: '800' }}>
          Create New Password
        </Text>
        <Text variant="body" style={{ textAlign: 'center', color: mutedColor, paddingHorizontal: 20 }}>
          Choose a strong password for your account
        </Text>
      </View>
      
      <Card style={{ width: '100%', padding: 20 }}>
        <Input
          label="New Password"
          placeholder="Enter new password"
          value={newPassword}
          onChangeText={onNewPasswordChange}
          secureTextEntry
          error={passwordError}
        />
        <View style={{ height: 16 }} />
        <Input
          label="Confirm Password"
          placeholder="Re-enter new password"
          value={confirmPassword}
          onChangeText={onConfirmPasswordChange}
          secureTextEntry
        />
        <View style={{ height: 16 }} />
        <Button onPress={onSubmit} disabled={loading}>
          <Text style={{ color: '#FFFFFF', fontWeight: '600' }}>
            {loading ? 'Updating...' : 'Update Password'}
          </Text>
        </Button>
      </Card>
    </View>
  );
}

// Step 4: Success
interface SuccessStepProps {
  mutedColor: string;
}

export function SuccessStep({ mutedColor }: SuccessStepProps) {
  return (
    <View style={{ alignItems: 'center', gap: 24 }}>
      <View style={{ alignItems: 'center', gap: 12 }}>
        <CheckCircle size={80} color="#34C759" />
        <Text variant="title" style={{ textAlign: 'center', fontWeight: '800' }}>
          All Set!
        </Text>
        <Text variant="body" style={{ textAlign: 'center', color: mutedColor, paddingHorizontal: 20 }}>
          Your password has been updated successfully. Redirecting you to login...
        </Text>
      </View>
    </View>
  );
}

// Step Indicator Component
interface StepIndicatorProps {
  currentStep: number;
  totalSteps: number;
  primaryColor: string;
  mutedColor: string;
}

export function StepIndicator({ currentStep, totalSteps, primaryColor, mutedColor }: StepIndicatorProps) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8, marginBottom: 32 }}>
      {Array.from({ length: totalSteps }).map((_, index) => (
        <View
          key={index}
          style={{
            width: currentStep === index ? 24 : 8,
            height: 8,
            borderRadius: 4,
            backgroundColor: currentStep >= index ? primaryColor : mutedColor,
            opacity: currentStep >= index ? 1 : 0.3,
          }}
        />
      ))}
    </View>
  );
}
