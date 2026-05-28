import React from 'react';
import { View } from 'react-native';
import { Skeleton } from '@/components/ui/skeleton';
import { useColor } from '@/hooks/useColor';

export interface MetricsSkeletonProps {
  variant?: 'daily' | 'weekly' | 'monthly';
}

export function MetricsSkeleton({ variant = 'daily' }: MetricsSkeletonProps) {
  const cardColor = useColor('card');

  if (variant === 'weekly') {
    return (
      <View style={{ gap: 20, paddingHorizontal: 16 }}>
        {/* Time horizon tabs skeleton */}
        <Skeleton height={48} style={{ borderRadius: 24 }} />

        {/* Bar chart skeleton */}
        <View
          style={{
            backgroundColor: cardColor,
            borderRadius: 24,
            padding: 20,
            gap: 16,
          }}
        >
          <Skeleton width={140} height={20} />
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, height: 160 }}>
            {[0.6, 0.8, 0.5, 0.9, 0.7, 0.85, 0.75].map((h, i) => (
              <Skeleton
                key={i}
                width={32}
                height={160 * h}
                style={{ borderRadius: 8, flex: 1 }}
              />
            ))}
          </View>
        </View>

        {/* Summary grid skeleton */}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
          {[1, 2, 3, 4].map((i) => (
            <View
              key={i}
              style={{
                width: '48%',
                backgroundColor: cardColor,
                borderRadius: 20,
                padding: 16,
                gap: 8,
              }}
            >
              <Skeleton width={80} height={12} />
              <Skeleton width={100} height={24} />
              <Skeleton width={60} height={12} />
            </View>
          ))}
        </View>

        {/* Comparison skeleton */}
        <View
          style={{
            backgroundColor: cardColor,
            borderRadius: 24,
            padding: 20,
            gap: 16,
          }}
        >
          <Skeleton width={120} height={18} />
          <View style={{ flexDirection: 'row', gap: 16 }}>
            <View style={{ flex: 1, gap: 8 }}>
              <Skeleton width={80} height={12} />
              <Skeleton width={60} height={28} />
            </View>
            <View style={{ flex: 1, gap: 8 }}>
              <Skeleton width={80} height={12} />
              <Skeleton width={60} height={28} />
            </View>
          </View>
        </View>
      </View>
    );
  }

  if (variant === 'monthly') {
    return (
      <View style={{ gap: 20, paddingHorizontal: 16 }}>
        {/* Time horizon tabs skeleton */}
        <Skeleton height={48} style={{ borderRadius: 24 }} />

        {/* Monthly comparison skeleton */}
        <View
          style={{
            backgroundColor: cardColor,
            borderRadius: 24,
            padding: 20,
            gap: 16,
          }}
        >
          <Skeleton width={160} height={20} />
          <View style={{ flexDirection: 'row', gap: 12 }}>
            {[1, 2].map((i) => (
              <View key={i} style={{ flex: 1, gap: 16 }}>
                <Skeleton width={100} height={16} />
                <Skeleton width={80} height={20} />
                <Skeleton width={60} height={20} />
                <Skeleton width={70} height={20} />
              </View>
            ))}
          </View>
        </View>

        {/* Stages breakdown skeleton */}
        <View
          style={{
            backgroundColor: cardColor,
            borderRadius: 24,
            padding: 20,
            gap: 16,
          }}
        >
          <Skeleton width={160} height={20} />
          <Skeleton height={12} style={{ borderRadius: 6 }} />
          {[1, 2, 3, 4].map((i) => (
            <View
              key={i}
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Skeleton width={12} height={12} style={{ borderRadius: 3 }} />
                <Skeleton width={80} height={14} />
              </View>
              <Skeleton width={60} height={14} />
            </View>
          ))}
        </View>

        {/* Goal progress skeleton */}
        <View
          style={{
            backgroundColor: cardColor,
            borderRadius: 24,
            padding: 20,
            gap: 16,
          }}
        >
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Skeleton width={40} height={40} style={{ borderRadius: 12 }} />
              <Skeleton width={100} height={18} />
            </View>
            <Skeleton width={50} height={24} />
          </View>
          <Skeleton height={12} style={{ borderRadius: 6 }} />
          <Skeleton width={140} height={14} />
        </View>
      </View>
    );
  }

  // Daily variant (default)
  return (
    <View style={{ gap: 20, paddingHorizontal: 16 }}>
      {/* Date dots skeleton */}
      <View style={{ flexDirection: 'row', gap: 12, paddingHorizontal: 4 }}>
        {[1, 2, 3, 4, 5, 6, 7].map((i) => (
          <View key={i} style={{ alignItems: 'center', gap: 8 }}>
            <Skeleton width={48} height={48} style={{ borderRadius: 24 }} />
            <Skeleton width={30} height={12} />
          </View>
        ))}
      </View>

      {/* Concentric rings skeleton */}
      <View
        style={{
          backgroundColor: cardColor,
          borderRadius: 24,
          padding: 24,
          alignItems: 'center',
        }}
      >
        <Skeleton width={260} height={260} style={{ borderRadius: 130 }} />
      </View>

      {/* Metrics grid skeleton */}
      <View style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          {[1, 2].map((i) => (
            <View
              key={i}
              style={{
                flex: 1,
                backgroundColor: cardColor,
                borderRadius: 20,
                padding: 16,
                gap: 8,
              }}
            >
              <Skeleton width={40} height={40} style={{ borderRadius: 12 }} />
              <Skeleton width={60} height={12} />
              <Skeleton width={80} height={22} />
            </View>
          ))}
        </View>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          {[1, 2].map((i) => (
            <View
              key={i}
              style={{
                flex: 1,
                backgroundColor: cardColor,
                borderRadius: 20,
                padding: 16,
                gap: 8,
              }}
            >
              <Skeleton width={40} height={40} style={{ borderRadius: 12 }} />
              <Skeleton width={60} height={12} />
              <Skeleton width={80} height={22} />
            </View>
          ))}
        </View>
      </View>

      {/* Hypnogram skeleton */}
      <View
        style={{
          backgroundColor: cardColor,
          borderRadius: 24,
          padding: 20,
          gap: 16,
        }}
      >
        <Skeleton width={120} height={18} />
        <Skeleton height={140} style={{ borderRadius: 12 }} />
      </View>
    </View>
  );
}
