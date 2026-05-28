import React, { useState, useCallback, useEffect } from 'react';
import { View, RefreshControl } from 'react-native';
import { ScrollView } from '@/components/ui/scroll-view';
import { Text } from '@/components/ui/text';
import { Card } from '@/components/ui/card';
import { AlertDialog } from '@/components/ui/alert-dialog';
import { useColor } from '@/hooks/useColor';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/components/ui/toast';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { Bell, Shield, LogOut } from 'lucide-react-native';
import { UserProfileCard, SettingsGroup, SettingsListItem, PrivacyToggle } from '@/components/builtComponents/settings';
import { getPersonalInfo } from '@/backend/settings/settings';

export default function Settings({ navigation }: any) {
  const { signOut, user } = useAuth();
  const { success: showSuccessToast, error: showErrorToast } = useToast();
  const insets = useSafeAreaInsets();
  const [backgroundColor, primaryColor] = [useColor('background'), useColor('primary')];
  const [profileName, setProfileName] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [showLogoutDialog, setShowLogoutDialog] = useState(false);
  const [notifications, setNotifications] = useState(true);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    await new Promise(resolve => setTimeout(resolve, 300));
    setRefreshing(false);
  }, []);

  const loadProfileName = useCallback(async () => {
    if (!user?.id) return;
    try {
      const { data, error } = await getPersonalInfo(user.id);
      if (error) {
        showErrorToast('Failed to load name', error);
        return;
      }
      setProfileName(data?.userName || null);
    } catch (error) {
      showErrorToast('Failed to load name', error instanceof Error ? error.message : 'Unable to load user name');
    }
  }, [user?.id, showErrorToast]);

  useEffect(() => {
    loadProfileName();
  }, [loadProfileName]);

  const handleLogout = async () => {
    setShowLogoutDialog(false);
    setLoading(true);
    try {
      await signOut();
      showSuccessToast('Signed out', 'You have been signed out successfully');
    } catch (error) {
      showErrorToast('Sign out failed', error instanceof Error ? error.message : 'Something went wrong');
    } finally { setLoading(false); }
  };

  const navigate = (screen: string) => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); navigation.navigate(screen); };

  return (
    <View style={{ flex: 1, backgroundColor }}>
      <View style={{ paddingTop: insets.top + 16, paddingHorizontal: 24, paddingBottom: 8 }}>
        <Text variant="heading" style={{ fontWeight: '800' }}>Profile</Text>
      </View>

      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 100, gap: 24 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={primaryColor} />}
        showsVerticalScrollIndicator={false}
      >
        <UserProfileCard
          name={profileName || user?.email?.split('@')[0] || 'User'}
          email={user?.email || ''}
          onPress={() => navigate('PersonalInformation')}
        />

        <SettingsGroup title="Account">
          <SettingsListItem label="Password & Security" icon={Shield} onPress={() => navigate('PasswordUpdate')} />
        </SettingsGroup>

        <View>
          <Text variant="caption" style={{ fontSize: 13, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 12, marginLeft: 4 }}>System</Text>
          <Card style={{ paddingVertical: 8, paddingHorizontal: 16 }}>
            <PrivacyToggle icon={Bell} label="Notifications" description="Receive sleep reminders and insights" value={notifications} onValueChange={setNotifications} />
          </Card>
        </View>

        <SettingsGroup>
          <SettingsListItem label="Sign Out" icon={LogOut} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); setShowLogoutDialog(true); }} destructive showChevron={false} />
        </SettingsGroup>
      </ScrollView>

      <AlertDialog
        isVisible={showLogoutDialog}
        onClose={() => setShowLogoutDialog(false)}
        title="Sign Out"
        description="Are you sure you want to sign out? You'll need to sign in again to access your sleep data."
        confirmText="Sign Out"
        cancelText="Cancel"
        onConfirm={handleLogout}
        onCancel={() => setShowLogoutDialog(false)}
      />
    </View>
  );
}

