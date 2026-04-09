import React, { useState, useEffect } from 'react';
import { View, StyleSheet, ViewStyle, ScrollView } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useAuth } from '../../contexts/AuthContext';
import { useColor } from '../../hooks/useColor';
import { useToast } from '@/components/ui/toast';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { 
  EmailStep, 
  OtpStep, 
  PasswordStep, 
  SuccessStep, 
  StepIndicator 
} from '@/components/builtComponents/auth/PasswordResetSteps';

export default function ForgotPassword() {
  const navigation = useNavigation();
  const { resetPassword, verifyOtpForRecovery, updatePasswordAfterRecovery, completePasswordReset, isResettingPassword } = useAuth();
  const backgroundColor = useColor('background');
  const cardColor = useColor('card');
  const primaryColor = useColor('primary');
  const mutedColor = useColor('mutedForeground');
  const { success: showSuccessToast, error: showErrorToast } = useToast();
  const insets = useSafeAreaInsets();

  // Step state
  const [currentStep, setCurrentStep] = useState(0);
  
  // Step 1 state
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState('');
  
  // Step 2 state
  const [otp, setOtp] = useState('');
  const [otpError, setOtpError] = useState('');
  
  // Step 3 state
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');
  
  const [loading, setLoading] = useState(false);

  // Step 1: Request OTP
  const handleRequestOtp = async () => {
    setEmailError('');
    
    if (!email || !email.includes('@')) {
      setEmailError('Please enter a valid email address');
      return;
    }

    setLoading(true);
    try {
      await resetPassword(email);
      showSuccessToast('OTP sent', 'Check your email for the verification code');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setCurrentStep(1);
    } catch (error: any) {
      showErrorToast('Failed to send OTP', error?.message || 'Please try again');
      setEmailError(error?.message || 'Failed to send OTP');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      setLoading(false);
    }
  };

  // Step 2: Verify OTP
  const handleVerifyOtp = async () => {
    setOtpError('');
    
    if (!otp || otp.length !== 6) {
      setOtpError('Please enter a valid 6-digit code');
      return;
    }

    setLoading(true);
    try {
      await verifyOtpForRecovery(email, otp);
      showSuccessToast('OTP verified', 'Now set your new password');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setCurrentStep(2);
    } catch (error: any) {
      showErrorToast('Invalid OTP', error?.message || 'Please check your code and try again');
      setOtpError(error?.message || 'Invalid OTP');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      setLoading(false);
    }
  };

  // Step 3: Update Password
  const handleUpdatePassword = async () => {
    setPasswordError('');
    
    if (!newPassword || newPassword.length < 6) {
      setPasswordError('Password must be at least 6 characters');
      return;
    }
    
    if (newPassword !== confirmPassword) {
      setPasswordError('Passwords do not match');
      return;
    }

    setLoading(true);
    try {
      await updatePasswordAfterRecovery(newPassword);
      showSuccessToast('Password updated', 'You can now sign in with your new password');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setCurrentStep(3);
      
      // Complete the password reset flow
      completePasswordReset();
      
      // Navigate to login after 2 seconds
      setTimeout(() => {
        // @ts-ignore
        navigation.navigate('Login');
      }, 2000);
    } catch (error: any) {
      showErrorToast('Failed to update password', error?.message || 'Please try again');
      setPasswordError(error?.message || 'Failed to update password');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      setLoading(false);
    }
  };

  const renderStepIndicator = () => (
    <StepIndicator 
      currentStep={currentStep} 
      totalSteps={3} 
      primaryColor={primaryColor} 
      mutedColor={mutedColor} 
    />
  );

  const renderStep = () => {
    switch (currentStep) {
      case 0:
        return (
          <EmailStep
            email={email}
            emailError={emailError}
            loading={loading}
            primaryColor={primaryColor}
            mutedColor={mutedColor}
            onEmailChange={setEmail}
            onSubmit={handleRequestOtp}
            onBack={() => navigation.goBack()}
          />
        );
      
      case 1:
        return (
          <OtpStep
            email={email}
            otp={otp}
            otpError={otpError}
            loading={loading}
            primaryColor={primaryColor}
            mutedColor={mutedColor}
            onOtpChange={setOtp}
            onSubmit={handleVerifyOtp}
            onResend={() => {
              setCurrentStep(0);
              setOtp('');
              setOtpError('');
            }}
          />
        );
      
      case 2:
        return (
          <PasswordStep
            newPassword={newPassword}
            confirmPassword={confirmPassword}
            passwordError={passwordError}
            loading={loading}
            primaryColor={primaryColor}
            mutedColor={mutedColor}
            onNewPasswordChange={setNewPassword}
            onConfirmPasswordChange={setConfirmPassword}
            onSubmit={handleUpdatePassword}
          />
        );
      
      case 3:
        return <SuccessStep mutedColor={mutedColor} />;
      
      default:
        return null;
    }
  };

  return (
    <View style={[dynamicStyles(backgroundColor).container as ViewStyle, { paddingTop: insets.top }]}>
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: 'center',
          paddingHorizontal: 24,
          paddingVertical: 40,
        }}
        showsVerticalScrollIndicator={false}
      >
        {currentStep < 3 && renderStepIndicator()}
        {renderStep()}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  form: {
    maxWidth: 400,
    alignSelf: 'center',
    width: '100%',
  },
});

const dynamicStyles = (backgroundColor: string) => ({
  container: {
    flex: 1,
    justifyContent: 'center',
    backgroundColor,
    paddingHorizontal: 24,
  },
});
