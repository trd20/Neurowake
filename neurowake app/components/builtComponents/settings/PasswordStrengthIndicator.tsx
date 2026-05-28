import React, { useState } from 'react';
import { View } from 'react-native';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/alert';
import { useColor } from '@/hooks/useColor';
import { Eye, EyeOff, Lock, Check, X } from 'lucide-react-native';
import { Icon } from '@/components/ui/icon';

export interface PasswordRequirement {
  text: string;
  met: boolean;
}

export interface PasswordStrengthIndicatorProps {
  password: string;
  requirements: PasswordRequirement[];
}

export function PasswordStrengthIndicator({
  password,
  requirements,
}: PasswordStrengthIndicatorProps) {
  const textColor = useColor('text');
  const mutedColor = useColor('textMuted');
  const primaryColor = useColor('primary');
  const cardBackground = useColor('card');

  const metRequirements = requirements.filter((r) => r.met).length;
  const strength = (metRequirements / requirements.length) * 100;

  const getStrengthColor = () => {
    if (strength < 50) return '#ef4444'; // red
    if (strength < 80) return '#f59e0b'; // amber
    return '#10b981'; // green
  };

  const getStrengthLabel = () => {
    if (strength < 50) return 'Weak';
    if (strength < 80) return 'Medium';
    return 'Strong';
  };

  if (!password) return null;

  return (
    <Card
      style={{
        padding: 16,
        backgroundColor: cardBackground,
        borderRadius: 16,
      }}
    >
      {/* Strength Bar */}
      <View style={{ marginBottom: 12 }}>
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            marginBottom: 8,
          }}
        >
          <Text style={{ fontSize: 13, fontWeight: '600', color: textColor }}>
            Password Strength
          </Text>
          <Text
            style={{
              fontSize: 13,
              fontWeight: '600',
              color: getStrengthColor(),
            }}
          >
            {getStrengthLabel()}
          </Text>
        </View>
        <View
          style={{
            height: 6,
            backgroundColor: mutedColor + '20',
            borderRadius: 3,
            overflow: 'hidden',
          }}
        >
          <View
            style={{
              height: '100%',
              width: `${strength}%`,
              backgroundColor: getStrengthColor(),
              borderRadius: 3,
            }}
          />
        </View>
      </View>

      {/* Requirements List */}
      <View style={{ gap: 8 }}>
        {requirements.map((req, index) => (
          <View
            key={index}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
            }}
          >
            <Icon
              name={req.met ? Check : X}
              size={16}
              color={req.met ? '#10b981' : mutedColor}
            />
            <Text
              style={{
                fontSize: 13,
                color: req.met ? textColor : mutedColor,
                marginLeft: 8,
              }}
            >
              {req.text}
            </Text>
          </View>
        ))}
      </View>
    </Card>
  );
}
