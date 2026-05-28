import React from 'react';
import { View } from 'react-native';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { Input } from '@/components/ui/input';
import { useColor } from '@/hooks/useColor';

export interface ProfileInfoFieldProps {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  error?: string;
  editable?: boolean;
  keyboardType?: 'default' | 'email-address' | 'numeric' | 'phone-pad';
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
}

export function ProfileInfoField({
  label,
  value,
  onChangeText,
  placeholder,
  error,
  editable = true,
  keyboardType = 'default',
  autoCapitalize = 'words',
}: ProfileInfoFieldProps) {
  const textColor = useColor('text');
  const mutedColor = useColor('textMuted');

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
      <Input
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        editable={editable}
        keyboardType={keyboardType}
        autoCapitalize={autoCapitalize}
        error={error}
      />
    </View>
  );
}
