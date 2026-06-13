/**
 * Badge — Status badges for PASS/FAIL/PARTIAL, GO/NO-GO, and generic labels.
 */

import React from 'react';
import { View, Text, type ViewStyle, type TextStyle } from 'react-native';
import { Colors } from '../../constants/colors';

type BadgeVariant = 'pass' | 'partial' | 'fail' | 'go' | 'nogo' | 'info' | 'default';

interface BadgeProps {
  text: string;
  variant?: BadgeVariant;
  size?: 'sm' | 'md';
}

const variantColors: Record<BadgeVariant, { bg: string; text: string }> = {
  pass: { bg: `${Colors.success}20`, text: Colors.success },
  partial: { bg: `${Colors.accent}20`, text: Colors.accent },
  fail: { bg: `${Colors.danger}20`, text: Colors.danger },
  go: { bg: `${Colors.success}20`, text: Colors.success },
  nogo: { bg: `${Colors.danger}20`, text: Colors.danger },
  info: { bg: `${Colors.primaryLight}20`, text: Colors.primaryLight },
  default: { bg: `${Colors.textMuted}20`, text: Colors.textSecondary },
};

export function Badge({ text, variant = 'default', size = 'sm' }: BadgeProps) {
  const colors = variantColors[variant];
  const isSm = size === 'sm';

  const containerStyle: ViewStyle = {
    backgroundColor: colors.bg,
    paddingHorizontal: isSm ? 8 : 12,
    paddingVertical: isSm ? 3 : 5,
    borderRadius: 20,
    alignSelf: 'flex-start',
  };

  const textStyle: TextStyle = {
    color: colors.text,
    fontSize: isSm ? 11 : 13,
    fontWeight: '700',
    letterSpacing: 0.5,
  };

  return (
    <View style={containerStyle}>
      <Text style={textStyle}>{text}</Text>
    </View>
  );
}
