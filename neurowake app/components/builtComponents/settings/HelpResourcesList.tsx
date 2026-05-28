import React from 'react';
import { View, TouchableOpacity, Linking } from 'react-native';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { useColor } from '@/hooks/useColor';
import { Book, FileText, Video, ExternalLink, LucideIcon } from 'lucide-react-native';
import { Icon } from '@/components/ui/icon';
import * as Haptics from 'expo-haptics';

export interface ResourceItem {
  title: string;
  description: string;
  type: 'guide' | 'documentation' | 'video' | 'article';
  url: string;
}

export interface HelpResourcesListProps {
  resources: ResourceItem[];
}

export function HelpResourcesList({ resources }: HelpResourcesListProps) {
  const textColor = useColor('text');
  const mutedColor = useColor('textMuted');
  const cardBackground = useColor('card');
  const primaryColor = useColor('primary');

  const getIcon = (type: ResourceItem['type']): LucideIcon => {
    switch (type) {
      case 'guide':
        return Book;
      case 'documentation':
        return FileText;
      case 'video':
        return Video;
      case 'article':
        return FileText;
    }
  };

  const handleResourcePress = async (url: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (await Linking.canOpenURL(url)) {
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
      {resources.map((resource, index) => (
        <TouchableOpacity
          key={index}
          onPress={() => handleResourcePress(resource.url)}
          activeOpacity={0.7}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            padding: 18,
            borderBottomWidth: index < resources.length - 1 ? 1 : 0,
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
            <Icon name={getIcon(resource.type)} size={20} color={primaryColor} />
          </View>

          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 16, fontWeight: '600', color: textColor }}>
              {resource.title}
            </Text>
            <Text
              style={{
                fontSize: 13,
                color: mutedColor,
                marginTop: 4,
                lineHeight: 18,
              }}
            >
              {resource.description}
            </Text>
          </View>

          <Icon name={ExternalLink} size={18} color={mutedColor} />
        </TouchableOpacity>
      ))}
    </Card>
  );
}
