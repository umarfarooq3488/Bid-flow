/**
 * ScoreGauge — SVG circular gauge built with react-native-svg.
 *
 * Props: score (0–100), size (default 180), decision (GO/NO-GO).
 * Arc fill animated on mount using React Native's Animated API.
 */

import React, { useEffect, useRef } from 'react';
import { View, Animated, Text } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Colors } from '../../constants/colors';
import type { WinDecision } from '../../lib/types';

interface ScoreGaugeProps {
  score: number;
  size?: number;
  decision: WinDecision;
}

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export function ScoreGauge({
  score,
  size = 180,
  decision,
}: ScoreGaugeProps) {
  const animatedValue = useRef(new Animated.Value(0)).current;
  const strokeWidth = 12;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  const isGo = decision === 'GO';
  const arcColor = isGo ? Colors.success : Colors.danger;

  useEffect(() => {
    animatedValue.setValue(0);
    Animated.timing(animatedValue, {
      toValue: score,
      duration: 1200,
      useNativeDriver: false, // strokeDashoffset cannot use native driver
    }).start();
  }, [score, animatedValue]);

  const strokeDashoffset = animatedValue.interpolate({
    inputRange: [0, 100],
    outputRange: [circumference, 0],
  });

  return (
    <View style={{ alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size}>
        {/* Background track */}
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={Colors.border}
          strokeWidth={strokeWidth}
          fill="none"
        />
        {/* Foreground arc */}
        <AnimatedCircle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={arcColor}
          strokeWidth={strokeWidth}
          fill="none"
          strokeDasharray={`${circumference}`}
          strokeDashoffset={strokeDashoffset}
          strokeLinecap="round"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>

      {/* Centred score and decision label */}
      <View
        style={{
          position: 'absolute',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Text
          style={{
            fontSize: 42,
            fontWeight: '800',
            color: Colors.textPrimary,
          }}
        >
          {score}
        </Text>
        <View
          style={{
            backgroundColor: isGo
              ? `${Colors.success}20`
              : `${Colors.danger}20`,
            paddingHorizontal: 14,
            paddingVertical: 4,
            borderRadius: 12,
            marginTop: 4,
          }}
        >
          <Text
            style={{
              fontSize: 13,
              fontWeight: '700',
              color: arcColor,
              letterSpacing: 1,
            }}
          >
            {decision}
          </Text>
        </View>
      </View>
    </View>
  );
}
