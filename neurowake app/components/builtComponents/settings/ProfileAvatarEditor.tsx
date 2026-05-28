import React from 'react';
import { View, TouchableOpacity } from 'react-native';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { useColor } from '@/hooks/useColor';
import { Camera } from 'lucide-react-native';
import { Icon } from '@/components/ui/icon';
import * as Haptics from 'expo-haptics';

export interface ProfileAvatarEditorProps {
  imageUri?: string;
  name: string;
  onChangePhoto: () => void;
}

export function ProfileAvatarEditor({
  imageUri,
  name,
  onChangePhoto,
}: ProfileAvatarEditorProps) {
  const primaryColor = useColor('primary');
  const textColor = useColor('text');
  const mutedColor = useColor('textMuted');
  const cardBackground = useColor('card');

  const handlePress = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onChangePhoto();
  };

  const getInitials = (fullName: string) => {
    return fullName
      .split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  return (
    <Card
      style={{
        padding: 24,
        backgroundColor: cardBackground,
        borderRadius: 20,
        alignItems: 'center',
      }}
    >
      <TouchableOpacity
        onPress={handlePress}
        activeOpacity={0.8}
        style={{ position: 'relative' }}
      >
        <Avatar size={100}>
          {imageUri ? (
            <AvatarImage source={{ uri: imageUri }} />
          ) : (
            <AvatarFallback>{getInitials(name)}</AvatarFallback>
          )}
        </Avatar>
        <View
          style={{
            position: 'absolute',
            right: 0,
            bottom: 0,
            width: 36,
            height: 36,
            borderRadius: 18,
            backgroundColor: primaryColor,
            alignItems: 'center',
            justifyContent: 'center',
            borderWidth: 3,
            borderColor: cardBackground,
          }}
        >
          <Icon name={Camera} size={18} color="#FFFFFF" />
        </View>
      </TouchableOpacity>

      <Text
        style={{
          fontSize: 14,
          color: mutedColor,
          marginTop: 16,
          textAlign: 'center',
        }}
      >
        Tap to change profile photo
      </Text>
    </Card>
  );
}
