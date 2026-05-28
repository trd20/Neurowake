import React from 'react';
import { View, TouchableOpacity } from 'react-native';
import { Text } from '@/components/ui/text';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { useColor } from '@/hooks/useColor';
import * as Haptics from 'expo-haptics';

export interface DashboardHeaderProps {
  userName: string;
  lastNightDate?: string | null; // ISO timestamp string from Go_to_sleep
  onAvatarPress?: () => void;
}

export const DashboardHeader = React.memo<DashboardHeaderProps>(({ userName, lastNightDate, onAvatarPress }) => {
  const primaryColor = useColor('primary');
  const cardColor = useColor('card');
  const mutedColor = useColor('mutedForeground');

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    return 'Good evening';
  };

  const formatLastNightDate = () => {
    if (!lastNightDate) return null;
    try {
      const date = new Date(lastNightDate);
      const month = (date.getMonth() + 1).toString().padStart(2, '0');
      const day = date.getDate().toString().padStart(2, '0');
      return `Your last night, ${month}/${day}`;
    } catch (error) {
      console.error('Error formatting date:', error);
      return null;
    }
  };

  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  const handleAvatarPress = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onAvatarPress?.();
  };

  const lastNightText = formatLastNightDate();

  return (
    <View
      style={{
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 24,
        paddingVertical: 16,
      }}
    >
      <View>
        <Text
          variant="heading"
          style={{
            fontSize: 28,
            fontWeight: '800',
          }}
        >
          {getGreeting()},
        </Text>
        <Text
          variant="heading"
          style={{
            fontSize: 28,
            fontWeight: '800',
            color: primaryColor,
          }}
        >
          {userName}
        </Text>
        {lastNightText && (
          <Text
            variant="body"
            style={{
              fontSize: 14,
              color: mutedColor,
              marginTop: 4,
            }}
          >
            {lastNightText}
          </Text>
        )}
      </View>

      <TouchableOpacity
        onPress={handleAvatarPress}
        activeOpacity={0.8}
        style={{
          shadowColor: primaryColor,
          shadowOffset: { width: 0, height: 0 },
          shadowOpacity: 0.4,
          shadowRadius: 12,
          elevation: 8,
        }}
      >
        <Avatar size={52}>
          <AvatarFallback
            style={{
              backgroundColor: cardColor,
              borderWidth: 0,
              borderColor: primaryColor + '60',
            }}
            textStyle={{
              color: primaryColor,
              fontWeight: '700',
              fontSize: 18,
            }}
          >
            {getInitials(userName)}
          </AvatarFallback>
        </Avatar>
      </TouchableOpacity>
    </View>
  );
});

DashboardHeader.displayName = 'DashboardHeader';
