import React from 'react';
import { View, TouchableOpacity, ViewStyle } from 'react-native';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { Icon } from '@/components/ui/icon';
import { useColor } from '@/hooks/useColor';
import { ChevronRight, User } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';

export interface UserProfileCardProps {
  name: string;
  email: string;
  avatarUrl?: string;
  onPress?: () => void;
  style?: ViewStyle;
}

export function UserProfileCard({
  name,
  email,
  avatarUrl,
  onPress,
  style,
}: UserProfileCardProps) {
  const primaryColor = useColor('primary');
  const mutedColor = useColor('textMuted');

  const getInitials = (fullName: string) => {
    return fullName
      .split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  const handlePress = () => {
    if (onPress) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      onPress();
    }
  };

  return (
    <TouchableOpacity
      onPress={handlePress}
      activeOpacity={onPress ? 0.7 : 1}
      disabled={!onPress}
    >
      <Card
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingVertical: 20,
          ...style,
        }}
      >
        <Avatar
          size={64}
          style={{
            shadowColor: primaryColor,
            shadowOffset: { width: 0, height: 0 },
            shadowOpacity: 0.3,
            shadowRadius: 12,
            elevation: 6,
          }}
        >
          {avatarUrl ? (
            <AvatarImage source={{ uri: avatarUrl }} />
          ) : (
            <AvatarFallback
              style={{ backgroundColor: primaryColor + '20' }}
              textStyle={{ color: primaryColor, fontSize: 22, fontWeight: '700' }}
            >
              {getInitials(name || 'U')}
            </AvatarFallback>
          )}
        </Avatar>

        <View style={{ flex: 1, marginLeft: 16 }}>
          <Text
            variant="subtitle"
            style={{ fontWeight: '700', marginBottom: 4 }}
          >
            {name || 'User'}
          </Text>
          <Text
            variant="caption"
            style={{ color: mutedColor, fontSize: 14 }}
          >
            {email}
          </Text>
        </View>

        {onPress && (
          <Icon name={ChevronRight} size={20} color={mutedColor} />
        )}
      </Card>
    </TouchableOpacity>
  );
}
