import React from 'react';
import { View } from '@/components/ui/view';
import { Button } from '@/components/ui/button';
import { useColor } from '@/hooks/useColor';
import type { AwakeningRoute } from './types';

export interface AwakeningTabHeaderProps {
  index: number;
  routes: AwakeningRoute[];
  onIndexChange: (nextIndex: number) => void;
}

export function AwakeningTabHeader({
  index,
  routes,
  onIndexChange,
}: AwakeningTabHeaderProps) {
  const primary = useColor('primary');
  const muted = useColor('muted');
  const mutedFg = useColor('mutedForeground');
  const text = useColor('text');

  return (
    <View
      style={{
        flexDirection: 'row',
        backgroundColor: muted,
        borderRadius: 999,
        padding: 4,
      }}
    >
      {routes.map((r, i) => {
        const active = i === index;
        return (
          <View key={r.key} style={{ flex: 1 }}>
            <Button
              variant={active ? 'secondary' : 'ghost'}
              size='sm'
              animation={true}
              haptic={true}
              onPress={() => onIndexChange(i)}
              style={{
                width: '100%',
                minHeight: 44,
                borderRadius: 999,
              }}
              textStyle={{
                fontWeight: '700',
                color: active ? text : mutedFg,
              }}
            >
              {r.title}
            </Button>
            {active ? (
              <View
                style={{
                  height: 2,
                  backgroundColor: primary,
                  borderRadius: 1,
                  marginTop: 6,
                  marginHorizontal: 18,
                }}
              />
            ) : (
              <View style={{ height: 2, marginTop: 6 }} />
            )}
          </View>
        );
      })}
    </View>
  );
}
