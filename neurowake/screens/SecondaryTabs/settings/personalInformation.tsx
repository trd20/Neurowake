import React, { useState, useCallback, useEffect } from 'react';
import { View, RefreshControl } from 'react-native';
import { ScrollView } from '@/components/ui/scroll-view';
import { Text } from '@/components/ui/text';
import { Button } from '@/components/ui/button';
import { AlertDialog } from '@/components/ui/alert-dialog';
import { useColor } from '@/hooks/useColor';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/components/ui/toast';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { ArrowLeft } from 'lucide-react-native';
import { Icon } from '@/components/ui/icon';
import { ProfileInfoField, DatePickerField } from '@/components/builtComponents/settings';
import { getPersonalInfo, updatePersonalInfo } from '@/backend/settings/settings';
import { VALIDATION_RANGES } from '@/backend/settings/helperFunctions';

type FormData = { username: string; age: string; height: string; weight: string; birthDate?: Date; exerciseIndex: string };
type FormErrors = Record<keyof Omit<FormData, 'birthDate'>, string>;

const FIELD_CONFIG = [
  { key: 'username' as const, label: 'User name', placeholder: 'Enter your user name', autoCapitalize: 'words' as const },
  { key: 'age' as const, label: 'Age', placeholder: 'Enter your age', keyboardType: 'numeric' as const },
  { key: 'height' as const, label: 'Height (cm)', placeholder: 'Enter your height in cm', keyboardType: 'numeric' as const },
  { key: 'weight' as const, label: 'Weight (kg)', placeholder: 'Enter your weight in kg', keyboardType: 'numeric' as const },
  { key: 'exerciseIndex' as const, label: 'Exercise Index (0-2)', placeholder: 'Enter exercise level (0=sedentary, 2=very active)', keyboardType: 'numeric' as const },
];

export default function PersonalInformation({ navigation }: any) {
  const { user } = useAuth();
  const { success: showSuccessToast, error: showErrorToast } = useToast();
  const insets = useSafeAreaInsets();
  const [backgroundColor, primaryColor, textColor] = [useColor('background'), useColor('primary'), useColor('text')];
  const [refreshing, setRefreshing] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isFetching, setIsFetching] = useState(true);
  const [showSuccessDialog, setShowSuccessDialog] = useState(false);
  const [form, setForm] = useState<FormData>({ username: '', age: '', height: '', weight: '', exerciseIndex: '' });
  const [errors, setErrors] = useState<FormErrors>({ username: '', age: '', height: '', weight: '', exerciseIndex: '' });

  const updateForm = (key: keyof FormData, value: string | Date | undefined) => setForm(prev => ({ ...prev, [key]: value }));

  const fetchPersonalInfo = useCallback(async () => {
    if (!user?.id) return;
    setIsFetching(true);
    try {
      const { data, error } = await getPersonalInfo(user.id);
      if (error) showErrorToast('Failed to load', error);
      else if (data) {
        setForm({
          username: data.userName,
          age: data.age?.toString() || '',
          height: data.height?.toString() || '',
          weight: data.weight?.toString() || '',
          exerciseIndex: data.exerciseIndex?.toString() || '',
          birthDate: data.dateOfBirth ? new Date(data.dateOfBirth) : undefined,
        });
      }
    } catch { showErrorToast('Error', 'Failed to load personal information'); }
    finally { setIsFetching(false); }
  }, [user?.id]);

  useEffect(() => { fetchPersonalInfo(); }, [fetchPersonalInfo]);

  const onRefresh = useCallback(async () => { setRefreshing(true); await fetchPersonalInfo(); setRefreshing(false); }, [fetchPersonalInfo]);

  const validateForm = (): boolean => {
    const newErrors: FormErrors = { username: '', age: '', height: '', weight: '', exerciseIndex: '' };
    if (!form.username.trim()) newErrors.username = 'User name is required';
    
    (['age', 'height', 'weight', 'exerciseIndex'] as const).forEach(key => {
      const val = parseFloat(form[key]);
      if (form[key] && !isNaN(val)) {
        const range = VALIDATION_RANGES[key];
        if (val < range.min || val > range.max) {
          newErrors[key] = `Must be between ${range.min} and ${range.max}`;
        }
      }
    });
    
    setErrors(newErrors);
    return !Object.values(newErrors).some(e => e);
  };

  const handleSave = async () => {
    if (!user?.id) return showErrorToast('Error', 'User not authenticated');
    if (!validateForm()) return Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);

    setIsLoading(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    try {
      const { error } = await updatePersonalInfo(user.id, {
        userName: form.username,
        age: form.age ? parseInt(form.age) : null,
        height: form.height ? parseFloat(form.height) : null,
        weight: form.weight ? parseFloat(form.weight) : null,
        dateOfBirth: form.birthDate ? form.birthDate.toISOString().split('T')[0] : null,
        exerciseIndex: form.exerciseIndex ? parseFloat(form.exerciseIndex) : null,
      });

      if (error) showErrorToast('Update failed', error);
      else { setShowSuccessDialog(true); await fetchPersonalInfo(); }
    } catch (error) {
      showErrorToast('Update failed', error instanceof Error ? error.message : 'Could not update profile');
    } finally { setIsLoading(false); }
  };

  return (
    <View style={{ flex: 1, backgroundColor }}>
      <View style={{ paddingTop: insets.top + 16, paddingHorizontal: 24, paddingBottom: 16, flexDirection: 'row', alignItems: 'center', gap: 16 }}>
        <Button variant="ghost" onPress={() => navigation?.goBack()} style={{ width: 40, height: 40, padding: 0 }}>
          <Icon name={ArrowLeft} size={24} color={textColor} />
        </Button>
        <Text variant="heading" style={{ fontWeight: '800', flex: 1 }}>Personal Information</Text>
      </View>

      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 100, gap: 24 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={primaryColor} />}
        showsVerticalScrollIndicator={false}
      >
        {isFetching ? (
          <View style={{ paddingVertical: 40, alignItems: 'center' }}>
            <Text variant="body" style={{ opacity: 0.6 }}>Loading...</Text>
          </View>
        ) : (
          <>
            {FIELD_CONFIG.map(({ key, label, placeholder, keyboardType, autoCapitalize }) => (
              <ProfileInfoField
                key={key}
                label={label}
                value={form[key]}
                onChangeText={(val) => updateForm(key, val)}
                placeholder={placeholder}
                error={errors[key]}
                keyboardType={keyboardType}
                autoCapitalize={autoCapitalize}
              />
            ))}

            <DatePickerField
              label="Date of Birth"
              value={form.birthDate}
              onChange={(date) => updateForm('birthDate', date)}
              maximumDate={new Date()}
              placeholder="Select your birth date"
            />

            <Button onPress={handleSave} disabled={isLoading} style={{ width: '100%', marginTop: 8 }}>
              <Text style={{ color: '#FFFFFF', fontWeight: '600' }}>{isLoading ? 'Saving...' : 'Save Changes'}</Text>
            </Button>
          </>
        )}
      </ScrollView>

      <AlertDialog
        isVisible={showSuccessDialog}
        onClose={() => { setShowSuccessDialog(false); navigation?.goBack(); }}
        title="Profile Updated"
        description="Your personal information has been successfully updated."
        confirmText="Done"
        onConfirm={() => { setShowSuccessDialog(false); navigation?.goBack(); }}
      />
    </View>
  );
}
