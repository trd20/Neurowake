import React from 'react';
import { View } from 'react-native';
import { Skeleton } from '@/components/ui/skeleton';
import { useColor } from '@/hooks/useColor';

export function DashboardSkeleton() {
  const cardColor = useColor('card');

  return (
    <View style={{ gap: 20 }}>
      {/* Header skeleton */}
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          paddingHorizontal: 24,
          paddingVertical: 16,
        }}
      >
        <View style={{ gap: 8 }}>
          <Skeleton width={180} height={28} />
          <Skeleton width={120} height={28} />
        </View>
        <Skeleton width={52} height={52} style={{ borderRadius: 26 }} />
      </View>

      {/* Mood selector skeleton */}
      <View
        style={{
          backgroundColor: cardColor,
          borderRadius: 24,
          padding: 24,
          marginHorizontal: 20,
          alignItems: 'center',
          gap: 16,
        }}
      >
        <Skeleton width={120} height={16} />
        <Skeleton width={120} height={120} style={{ borderRadius: 60 }} />
        <Skeleton width={80} height={20} />
      </View>

      {/* Sleep times skeleton */}
      <View
        style={{
          flexDirection: 'row',
          marginHorizontal: 20,
          gap: 12,
        }}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: cardColor,
            borderRadius: 20,
            padding: 16,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
          }}
        >
          <Skeleton width={44} height={44} style={{ borderRadius: 22 }} />
          <View style={{ gap: 6 }}>
            <Skeleton width={50} height={12} />
            <Skeleton width={70} height={18} />
          </View>
        </View>
        <View
          style={{
            flex: 1,
            backgroundColor: cardColor,
            borderRadius: 20,
            padding: 16,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
          }}
        >
          <Skeleton width={44} height={44} style={{ borderRadius: 22 }} />
          <View style={{ gap: 6 }}>
            <Skeleton width={50} height={12} />
            <Skeleton width={70} height={18} />
          </View>
        </View>
      </View>

      {/* Sleep score card skeleton */}
      <View
        style={{
          backgroundColor: cardColor,
          borderRadius: 24,
          padding: 20,
          marginHorizontal: 20,
          alignItems: 'center',
          gap: 16,
        }}
      >
        <Skeleton width={220} height={220} style={{ borderRadius: 110 }} />
        <Skeleton width={140} height={24} />
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-around',
            width: '100%',
            paddingTop: 16,
          }}
        >
          {[1, 2, 3, 4].map((i) => (
            <View key={i} style={{ alignItems: 'center', gap: 4 }}>
              <Skeleton width={10} height={10} style={{ borderRadius: 5 }} />
              <Skeleton width={40} height={12} />
              <Skeleton width={50} height={14} />
            </View>
          ))}
        </View>
      </View>

      {/* Quick metrics skeleton */}
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          paddingHorizontal: 20,
          gap: 12,
        }}
      >
        {[1, 2, 3, 4].map((i) => (
          <View
            key={i}
            style={{
              width: '47.5%',
              backgroundColor: cardColor,
              borderRadius: 20,
              padding: 16,
              gap: 12,
            }}
          >
            <Skeleton width={40} height={40} style={{ borderRadius: 12 }} />
            <Skeleton width={60} height={12} />
            <Skeleton width={80} height={22} />
          </View>
        ))}
      </View>

      {/* Navigation grid skeleton */}
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          paddingHorizontal: 20,
          gap: 12,
        }}
      >
        {[1, 2, 3, 4].map((i) => (
          <View
            key={i}
            style={{
              width: '47.5%',
              backgroundColor: cardColor,
              borderRadius: 20,
              padding: 20,
              alignItems: 'center',
              gap: 12,
            }}
          >
            <Skeleton width={56} height={56} style={{ borderRadius: 16 }} />
            <Skeleton width={70} height={14} />
          </View>
        ))}
      </View>
    </View>
  );
}
