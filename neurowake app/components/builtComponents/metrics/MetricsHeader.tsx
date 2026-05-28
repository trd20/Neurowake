import React from 'react';
import { View, TouchableOpacity, ViewStyle } from 'react-native';
import { Text } from '@/components/ui/text';
import { Icon } from '@/components/ui/icon';
import { useColor } from '@/hooks/useColor';
import { ChevronLeft, Share2, Settings } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export interface MetricsHeaderProps {
  title: string;
  onBack?: () => void;
  onAction?: () => void;
  actionIcon?: typeof Share2;
  style?: ViewStyle;
}

export function MetricsHeader({
  title,
  onBack,
  onAction,
  actionIcon = Share2,
  style,
}: MetricsHeaderProps) {
  const insets = useSafeAreaInsets();
  const textColor = useColor('text');
  const mutedColor = useColor('textMuted');

  return (
    <View
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: 16,
          paddingTop: insets.top + 8,
          paddingBottom: 12,
        },
        style,
      ]}
    >
      {/* Back button */}
      {onBack ? (
        <TouchableOpacity
          onPress={onBack}
          style={{
            width: 40,
            height: 40,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon name={ChevronLeft} size={24} color={textColor} />
        </TouchableOpacity>
      ) : (
        <View style={{ width: 40 }} />
      )}

      {/* Title */}
      <Text
        variant="subtitle"
        style={{ fontWeight: '700', textAlign: 'center' }}
      >
        {title}
      </Text>

      {/* Action button */}
      {onAction ? (
        <TouchableOpacity
          onPress={onAction}
          style={{
            width: 40,
            height: 40,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon name={actionIcon} size={20} color={mutedColor} />
        </TouchableOpacity>
      ) : (
        <View style={{ width: 40 }} />
      )}
    </View>
  );
}
