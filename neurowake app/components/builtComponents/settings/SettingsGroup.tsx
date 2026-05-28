import React from 'react';
import { View, ViewStyle } from 'react-native';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { Separator } from '@/components/ui/separator';
import { useColor } from '@/hooks/useColor';

export interface SettingsGroupProps {
  title?: string;
  children: React.ReactNode;
  style?: ViewStyle;
}

export function SettingsGroup({
  title,
  children,
  style,
}: SettingsGroupProps) {
  const mutedColor = useColor('textMuted');

  // Convert children to array and filter out null/undefined
  const childrenArray = React.Children.toArray(children).filter(Boolean);

  return (
    <View style={style}>
      {title && (
        <Text
          variant="caption"
          style={{
            color: mutedColor,
            fontSize: 13,
            fontWeight: '600',
            textTransform: 'uppercase',
            letterSpacing: 0.5,
            marginBottom: 10,
            marginLeft: 4,
          }}
        >
          {title}
        </Text>
      )}
      <Card style={{ paddingVertical: 4, paddingHorizontal: 16 }}>
        {childrenArray.map((child, index) => (
          <React.Fragment key={index}>
            {child}
            {index < childrenArray.length - 1 && (
              <Separator style={{ marginLeft: 5 }} />
            )}
          </React.Fragment>
        ))}
      </Card>
    </View>
  );
}
