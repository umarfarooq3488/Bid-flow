/**
 * Card — Elevated card container with shadow, border, and padding.
 */

import React, { type ReactNode } from 'react';
import { View, type ViewStyle } from 'react-native';
import { Colors } from '../../constants/colors';

interface CardProps {
  children: ReactNode;
  style?: ViewStyle;
  noPadding?: boolean;
}

export function Card({ children, style, noPadding = false }: CardProps) {
  return (
    <View
      style={[
        {
          backgroundColor: Colors.card,
          borderRadius: 16,
          borderWidth: 1,
          borderColor: Colors.border,
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 2 },
          shadowOpacity: 0.06,
          shadowRadius: 8,
          elevation: 3,
        },
        !noPadding && { padding: 16 },
        style,
      ]}
    >
      {children}
    </View>
  );
}
