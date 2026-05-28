import React, { useState, useRef, useEffect, useCallback } from 'react';
import { View, StyleSheet, TextInput, Keyboard } from 'react-native';
import { AlertDialog } from '@/components/ui/alert-dialog';
import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { Icon } from '@/components/ui/icon';
import { Button } from '@/components/ui/button';
import { useColor } from '@/hooks/useColor';
import { Wifi, Eye, EyeOff } from 'lucide-react-native';
import { WiFiNetwork } from '@/lib/bleService';

export interface WiFiPasswordDialogProps {
  isVisible: boolean;
  network: WiFiNetwork | null;
  isSubmitting: boolean;
  error?: string | null;
  onSubmit: (password: string) => void;
  onCancel: () => void;
}

export function WiFiPasswordDialog({
  isVisible,
  network,
  isSubmitting,
  error,
  onSubmit,
  onCancel,
}: WiFiPasswordDialogProps) {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const inputRef = useRef<TextInput>(null);
  const focusTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  
  const primaryColor = useColor('primary');
  const mutedColor = useColor('textMuted');
  const errorColor = useColor('red');

  // Reset password when dialog opens/closes
  useEffect(() => {
    if (isVisible) {
      setPassword('');
      setShowPassword(false);
      // Focus input after dialog animation - with cleanup to prevent memory leaks
      focusTimeoutRef.current = setTimeout(() => {
        try {
          inputRef.current?.focus();
        } catch (e) {
          // Ignore focus errors if component unmounted
        }
      }, 300);
    }
    
    // Cleanup timeout on unmount or when visibility changes
    return () => {
      if (focusTimeoutRef.current) {
        clearTimeout(focusTimeoutRef.current);
        focusTimeoutRef.current = null;
      }
    };
  }, [isVisible]);

  const handleSubmit = useCallback(() => {
    if (password.length > 0) {
      Keyboard.dismiss();
      onSubmit(password);
    }
  }, [password, onSubmit]);

  const handleCancel = useCallback(() => {
    setPassword('');
    onCancel();
  }, [onCancel]);

  if (!network) return null;

  return (
    <AlertDialog
      isVisible={isVisible}
      onClose={handleCancel}
      title="Enter Password"
      confirmText={isSubmitting ? 'Connecting...' : 'Connect'}
      cancelText="Cancel"
      onConfirm={handleSubmit}
      onCancel={handleCancel}
      dismissible={!isSubmitting}
    >
      <View style={styles.container}>
        {/* Network Info */}
        <View style={styles.networkInfo}>
          <Icon name={Wifi} size={24} color={primaryColor} />
          <Text style={styles.ssid}>{network.ssid}</Text>
        </View>

        {/* Password Input */}
        <Input
          ref={inputRef}
          label="Password"
          placeholder="Enter WiFi password"
          value={password}
          onChangeText={setPassword}
          secureTextEntry={!showPassword}
          autoCapitalize="none"
          autoCorrect={false}
          editable={!isSubmitting}
          error={error || undefined}
          rightComponent={() => (
            <Button
              variant="ghost"
              size="icon"
              onPress={() => setShowPassword(!showPassword)}
              style={styles.eyeButton}
            >
              <Icon
                name={showPassword ? EyeOff : Eye}
                size={18}
                color={mutedColor}
              />
            </Button>
          )}
          containerStyle={styles.inputContainer}
        />

        {/* Hint */}
        <Text variant="caption" style={styles.hint}>
          The password will be securely transmitted to your device
        </Text>
      </View>
    </AlertDialog>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingVertical: 8,
  },
  networkInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
    gap: 10,
  },
  ssid: {
    fontSize: 18,
    fontWeight: '600',
  },
  inputContainer: {
    marginBottom: 8,
  },
  eyeButton: {
    marginRight: -8,
  },
  hint: {
    textAlign: 'center',
    marginTop: 8,
    opacity: 0.7,
  },
});
