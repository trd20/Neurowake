import React, { useState, useCallback } from 'react';
import { View, RefreshControl } from 'react-native';
import { ScrollView } from '@/components/ui/scroll-view';
import { Text } from '@/components/ui/text';
import { Button } from '@/components/ui/button';
import { AlertDialog } from '@/components/ui/alert-dialog';
import { useColor } from '@/hooks/useColor';
import { useToast } from '@/components/ui/toast';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { ArrowLeft } from 'lucide-react-native';
import { Icon } from '@/components/ui/icon';
import {
  PasswordInputField,
  PasswordStrengthIndicator,
  type PasswordRequirement,
} from '@/components/builtComponents/settings';
import { changePassword } from '@/backend/settings/settings';
import { PASSWORD_REQUIREMENTS } from '@/backend/settings/helperFunctions';

export default function PasswordUpdate({ navigation }: any) {
  const { success: showSuccessToast, error: showErrorToast } = useToast();
  const insets = useSafeAreaInsets();
  const [backgroundColor, primaryColor, textColor] = [useColor('background'), useColor('primary'), useColor('text')];
  const [refreshing, setRefreshing] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showSuccessDialog, setShowSuccessDialog] = useState(false);
  const [errors, setErrors] = useState({ new: '', confirm: '' });

  const requirements: PasswordRequirement[] = [
    { text: `At least ${PASSWORD_REQUIREMENTS.minLength} characters`, met: newPassword.length >= PASSWORD_REQUIREMENTS.minLength },
    { text: 'Contains uppercase letter', met: /[A-Z]/.test(newPassword) },
    { text: 'Contains lowercase letter', met: /[a-z]/.test(newPassword) },
    { text: 'Contains number', met: /[0-9]/.test(newPassword) },
    { text: 'Contains special character', met: /[^A-Za-z0-9]/.test(newPassword) },
  ];

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await new Promise(resolve => setTimeout(resolve, 300));
    setRefreshing(false);
  }, []);

  const validateForm = (): boolean => {
    const newErrors = { new: '', confirm: '' };
    if (!newPassword) {
      newErrors.new = 'New password is required';
      setErrors(newErrors);
      return false;
    }
    if (!requirements.every(r => r.met)) {
      newErrors.new = 'Password does not meet all requirements';
      setErrors(newErrors);
      return false;
    }
    if (!confirmPassword) {
      newErrors.confirm = 'Please confirm your new password';
      setErrors(newErrors);
      return false;
    }
    if (newPassword !== confirmPassword) {
      newErrors.confirm = 'Passwords do not match';
      setErrors(newErrors);
      return false;
    }
    setErrors(newErrors);
    return true;
  };

  const handleUpdatePassword = async () => {
    if (!validateForm()) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return;
    }

    setIsLoading(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    try {
      const { success, error } = await changePassword({ newPassword });

      if (error) {
        showErrorToast('Update failed', error);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      } else if (success) {
        setShowSuccessDialog(true);
        setNewPassword('');
        setConfirmPassword('');
        setErrors({ new: '', confirm: '' });
        showSuccessToast('Password updated', 'Your password has been successfully changed');
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    } catch (error) {
      showErrorToast('Update failed', error instanceof Error ? error.message : 'Could not update password');
    } finally { setIsLoading(false); }
  };

  const handleSuccessClose = () => {
    setShowSuccessDialog(false);
    if (navigation) navigation.goBack();
  };

  return (
    <View style={{ flex: 1, backgroundColor }}>
      <View style={{ paddingTop: insets.top + 16, paddingHorizontal: 24, paddingBottom: 16, flexDirection: 'row', alignItems: 'center', gap: 16 }}>
        <Button variant="ghost" onPress={() => navigation?.goBack()} style={{ width: 40, height: 40, padding: 0 }}>
          <Icon name={ArrowLeft} size={24} color={textColor} />
        </Button>
        <Text variant="heading" style={{ fontWeight: '800', flex: 1 }}>Update Password</Text>
      </View>

      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 100, gap: 24 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={primaryColor} />}
        showsVerticalScrollIndicator={false}
      >
        <PasswordInputField
          label="New Password"
          value={newPassword}
          onChangeText={setNewPassword}
          placeholder="Enter new password"
          error={errors.new}
          autoFocus
        />

        {newPassword.length > 0 && (
          <PasswordStrengthIndicator password={newPassword} requirements={requirements} />
        )}

        <PasswordInputField
          label="Confirm New Password"
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          placeholder="Re-enter new password"
          error={errors.confirm}
        />

        <Button onPress={handleUpdatePassword} disabled={isLoading} style={{ width: '100%', marginTop: 8 }}>
          <Text style={{ color: '#FFFFFF', fontWeight: '600' }}>{isLoading ? 'Updating...' : 'Update Password'}</Text>
        </Button>
      </ScrollView>

      <AlertDialog
        isVisible={showSuccessDialog}
        onClose={handleSuccessClose}
        title="Password Updated"
        description="Your password has been successfully updated. Please use your new password the next time you sign in."
        confirmText="Done"
        onConfirm={handleSuccessClose}
      />
    </View>
  );
}
