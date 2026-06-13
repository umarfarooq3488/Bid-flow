/**
 * Spinner — Branded loading indicator.
 */

import React from 'react';
import { View, ActivityIndicator, Text } from 'react-native';
import { Colors } from '../../constants/colors';

interface SpinnerProps {
  size?: 'small' | 'large';
  message?: string;
  fullScreen?: boolean;
}

export function Spinner({
  size = 'large',
  message,
  fullScreen = false,
}: SpinnerProps) {
  const content = (
    <View
      style={{
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
        gap: 12,
      }}
    >
      <ActivityIndicator size={size} color={Colors.primary} />
      {message && (
        <Text
          style={{
            color: Colors.textSecondary,
            fontSize: 14,
            fontWeight: '500',
          }}
        >
          {message}
        </Text>
      )}
    </View>
  );

  if (fullScreen) {
    return (
      <View
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: Colors.surface,
        }}
      >
        {content}
      </View>
    );
  }

  return content;
}
