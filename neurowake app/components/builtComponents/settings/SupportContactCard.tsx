import React from 'react';
import { View, TouchableOpacity, Linking } from 'react-native';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { useColor } from '@/hooks/useColor';
import { Mail, MessageCircle, Phone, ExternalLink, LucideIcon } from 'lucide-react-native';
import { Icon } from '@/components/ui/icon';
import * as Haptics from 'expo-haptics';

export interface ContactOption {
  type: 'email' | 'chat' | 'phone' | 'link';
  label: string;
  value: string;
  description?: string;
}

export interface SupportContactCardProps {
  options: ContactOption[];
}

export function SupportContactCard({ options }: SupportContactCardProps) {
  const textColor = useColor('text');
  const mutedColor = useColor('textMuted');
  const cardBackground = useColor('card');
  const primaryColor = useColor('primary');

  const getIcon = (type: ContactOption['type']): LucideIcon => {
    switch (type) {
      case 'email':
        return Mail;
      case 'chat':
        return MessageCircle;
      case 'phone':
        return Phone;
      case 'link':
        return ExternalLink;
    }
  };

  const handleContactPress = async (option: ContactOption) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    let url = '';
    switch (option.type) {
      case 'email':
        url = `mailto:${option.value}`;
        break;
      case 'phone':
        url = `tel:${option.value}`;
        break;
      case 'chat':
      case 'link':
        url = option.value;
        break;
    }

    if (url && (await Linking.canOpenURL(url))) {
      Linking.openURL(url);
    }
  };

  return (
    <Card
      style={{
        padding: 0,
        backgroundColor: cardBackground,
        borderRadius: 20,
        overflow: 'hidden',
      }}
    >
      {options.map((option, index) => (
        <TouchableOpacity
          key={index}
          onPress={() => handleContactPress(option)}
          activeOpacity={0.7}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            padding: 18,
            borderBottomWidth: index < options.length - 1 ? 1 : 0,
            borderBottomColor: mutedColor + '20',
          }}
        >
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
            <Icon name={getIcon(option.type)} size={20} color={primaryColor} />
          </View>

          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 16, fontWeight: '600', color: textColor }}>
              {option.label}
            </Text>
            {option.description && (
              <Text style={{ fontSize: 13, color: mutedColor, marginTop: 2 }}>
                {option.description}
              </Text>
            )}
            <Text
              style={{
                fontSize: 13,
                color: primaryColor,
                marginTop: 4,
              }}
            >
              {option.value}
            </Text>
          </View>

          <Icon name={ExternalLink} size={18} color={mutedColor} />
        </TouchableOpacity>
      ))}
    </Card>
  );
}
