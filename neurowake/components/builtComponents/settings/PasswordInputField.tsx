import React, { useState } from 'react';
import { View, TouchableOpacity } from 'react-native';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { useColor } from '@/hooks/useColor';
import { Eye, EyeOff, Lock } from 'lucide-react-native';
import { Icon } from '@/components/ui/icon';
import * as Haptics from 'expo-haptics';

export interface PasswordInputFieldProps {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  error?: string;
  autoFocus?: boolean;
}

export function PasswordInputField({
  label,
  value,
  onChangeText,
  placeholder = 'Enter password',
  error,
  autoFocus = false,
}: PasswordInputFieldProps) {
  const [isVisible, setIsVisible] = useState(false);
  const textColor = useColor('text');
  const mutedColor = useColor('textMuted');
  const primaryColor = useColor('primary');
  const errorColor = useColor('red');

  const toggleVisibility = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setIsVisible(!isVisible);
  };

  return (
    <View>
      <Text
        style={{
          fontSize: 14,
          fontWeight: '600',
          color: textColor,
          marginBottom: 8,
        }}
      >
        {label}
      </Text>
      <View style={{ position: 'relative' }}>
        <Input
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          secureTextEntry={!isVisible}
          autoFocus={autoFocus}
          autoCapitalize="none"
          autoComplete="password"
          inputStyle={{
            paddingRight: 50,
          }}
        />
        <TouchableOpacity
          onPress={toggleVisibility}
          style={{
            position: 'absolute',
            right: 16,
            top: 0,
            bottom: 0,
            justifyContent: 'center',
          }}
          activeOpacity={0.7}
        >
          <Icon
            name={isVisible ? EyeOff : Eye}
            size={20}
            color={mutedColor}
          />
        </TouchableOpacity>
      </View>
    </View>
  );
}
