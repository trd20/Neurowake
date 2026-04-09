import React, { useState } from 'react';
import { View, TouchableOpacity } from 'react-native';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { useColor } from '@/hooks/useColor';
import { ChevronDown, ChevronUp } from 'lucide-react-native';
import { Icon } from '@/components/ui/icon';
import * as Haptics from 'expo-haptics';

export interface FAQItem {
  question: string;
  answer: string;
}

export interface FAQAccordionProps {
  items: FAQItem[];
}

export function FAQAccordion({ items }: FAQAccordionProps) {
  const [expandedIndex, setExpandedIndex] = useState<number | null>(null);
  const textColor = useColor('text');
  const mutedColor = useColor('textMuted');
  const cardBackground = useColor('card');
  const primaryColor = useColor('primary');

  const toggleItem = (index: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setExpandedIndex(expandedIndex === index ? null : index);
  };

  return (
    <View style={{ gap: 12 }}>
      {items.map((item, index) => {
        const isExpanded = expandedIndex === index;

        return (
          <Card
            key={index}
            style={{
              padding: 0,
              backgroundColor: cardBackground,
              borderRadius: 16,
              overflow: 'hidden',
            }}
          >
            <TouchableOpacity
              onPress={() => toggleItem(index)}
              activeOpacity={0.7}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                padding: 18,
              }}
            >
              <Text
                style={{
                  flex: 1,
                  fontSize: 16,
                  fontWeight: '600',
                  color: textColor,
                  marginRight: 12,
                }}
              >
                {item.question}
              </Text>
              <Icon
                name={isExpanded ? ChevronUp : ChevronDown}
                size={20}
                color={primaryColor}
              />
            </TouchableOpacity>

            {isExpanded && (
              <View
                style={{
                  paddingHorizontal: 18,
                  paddingBottom: 18,
                  paddingTop: 4,
                }}
              >
                <Text
                  style={{
                    fontSize: 14,
                    lineHeight: 22,
                    color: mutedColor,
                  }}
                >
                  {item.answer}
                </Text>
              </View>
            )}
          </Card>
        );
      })}
    </View>
  );
}
