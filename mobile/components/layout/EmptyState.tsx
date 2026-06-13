/**
 * EmptyState — Placeholder for screens/lists with no data.
 */

import React from 'react';
import { View, Text } from 'react-native';
import { Colors } from '../../constants/colors';
import { Button } from '../ui/Button';

interface EmptyStateProps {
  icon?: string;
  title: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({
  icon = '📋',
  title,
  message,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <View
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        padding: 40,
        gap: 16,
      }}
    >
      <Text style={{ fontSize: 48 }}>{icon}</Text>
      <Text
        style={{
          fontSize: 20,
          fontWeight: '700',
          color: Colors.textPrimary,
          textAlign: 'center',
        }}
      >
        {title}
      </Text>
      <Text
        style={{
          fontSize: 14,
          color: Colors.textSecondary,
          textAlign: 'center',
          lineHeight: 20,
          maxWidth: 280,
        }}
      >
        {message}
      </Text>
      {actionLabel && onAction && (
        <Button title={actionLabel} onPress={onAction} size="md" />
      )}
    </View>
  );
}
