import React from 'react';
import { View } from 'react-native';
import { Text } from '@/components/ui/text';
import { DatePicker } from '@/components/ui/date-picker';
import { useColor } from '@/hooks/useColor';

export interface DatePickerFieldProps {
  label: string;
  value?: Date;
  onChange: (date: Date | undefined) => void;
  minimumDate?: Date;
  maximumDate?: Date;
  placeholder?: string;
}

export function DatePickerField({
  label,
  value,
  onChange,
  minimumDate,
  maximumDate,
  placeholder = 'Select date',
}: DatePickerFieldProps) {
  const textColor = useColor('text');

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
      <DatePicker
        value={value}
        onChange={onChange}
        minimumDate={minimumDate}
        maximumDate={maximumDate}
        placeholder={placeholder}
      />
    </View>
  );
}
