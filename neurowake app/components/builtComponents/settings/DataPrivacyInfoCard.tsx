import React from 'react';
import { View, TouchableOpacity } from 'react-native';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { useColor } from '@/hooks/useColor';
import { Shield, CheckCircle } from 'lucide-react-native';
import { Icon } from '@/components/ui/icon';

export interface DataPrivacyInfoCardProps {
  title: string;
  items: string[];
}

export function DataPrivacyInfoCard({ title, items }: DataPrivacyInfoCardProps) {
  const textColor = useColor('text');
  const mutedColor = useColor('textMuted');
  const primaryColor = useColor('primary');
  const cardBackground = useColor('card');

  return (
    <Card
      style={{
        padding: 20,
        backgroundColor: cardBackground,
        borderRadius: 20,
      }}
    >
      {/* Header */}
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 16 }}>
        <View
          style={{
            width: 44,
            height: 44,
            borderRadius: 12,
            backgroundColor: primaryColor + '15',
            alignItems: 'center',
            justifyContent: 'center',
            marginRight: 14,
          }}
        >
          <Icon name={Shield} size={22} color={primaryColor} />
        </View>
        <Text style={{ flex: 1, fontSize: 18, fontWeight: '700', color: textColor }}>
          {title}
        </Text>
      </View>

      {/* Items List */}
      <View style={{ gap: 12 }}>
        {items.map((item, index) => (
          <View
            key={index}
            style={{
              flexDirection: 'row',
              alignItems: 'flex-start',
            }}
          >
            <Icon
              name={CheckCircle}
              size={18}
              color={primaryColor}
              style={{ marginTop: 2, marginRight: 10 }}
            />
            <Text
              style={{
                flex: 1,
                fontSize: 14,
                lineHeight: 20,
                color: mutedColor,
              }}
            >
              {item}
            </Text>
          </View>
        ))}
      </View>
    </Card>
  );
}
