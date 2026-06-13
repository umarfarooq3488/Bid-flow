/**
 * ScoreFactorBar — Animated bar showing a single win score factor.
 *
 * Row: label text (flex 1) | animated bar (flex 2) | score text + weight badge.
 * Bar colour: ≥70 green, 40–69 amber, <40 red.
 */

import React, { useEffect, useRef } from 'react';
import { View, Text, Animated } from 'react-native';
import { Colors } from '../../constants/colors';

interface ScoreFactorBarProps {
  label: string;
  score: number;
  weight?: number;
}

function getBarColor(score: number): string {
  if (score >= 70) return Colors.success;
  if (score >= 40) return Colors.accent;
  return Colors.danger;
}

export function ScoreFactorBar({ label, score, weight }: ScoreFactorBarProps) {
  const widthAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    widthAnim.setValue(0);
    Animated.timing(widthAnim, {
      toValue: score,
      duration: 800,
      useNativeDriver: false,
    }).start();
  }, [score, widthAnim]);

  const barColor = getBarColor(score);

  const animatedWidth = widthAnim.interpolate({
    inputRange: [0, 100],
    outputRange: ['0%', '100%'],
  });

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 8,
      }}
    >
      {/* Label */}
      <Text
        style={{
          flex: 1,
          fontSize: 13,
          color: Colors.textSecondary,
          fontWeight: '500',
        }}
        numberOfLines={1}
      >
        {label}
      </Text>

      {/* Bar */}
      <View
        style={{
          flex: 2,
          height: 10,
          backgroundColor: `${barColor}20`,
          borderRadius: 5,
          overflow: 'hidden',
        }}
      >
        <Animated.View
          style={{
            height: '100%',
            width: animatedWidth,
            backgroundColor: barColor,
            borderRadius: 5,
          }}
        />
      </View>

      {/* Score + weight */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 60 }}>
        <Text
          style={{
            fontSize: 14,
            fontWeight: '700',
            color: barColor,
            minWidth: 28,
            textAlign: 'right',
          }}
        >
          {score}
        </Text>
        {weight !== undefined && (
          <View
            style={{
              backgroundColor: `${Colors.textMuted}20`,
              paddingHorizontal: 6,
              paddingVertical: 2,
              borderRadius: 6,
            }}
          >
            <Text
              style={{
                fontSize: 10,
                fontWeight: '600',
                color: Colors.textMuted,
              }}
            >
              w{weight}
            </Text>
          </View>
        )}
      </View>
    </View>
  );
}
