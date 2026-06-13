/**
 * RequirementRow — Expandable row for mandatory requirements.
 */

import React, { useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Badge } from '../ui/Badge';
import { Colors } from '../../constants/colors';
import type { MandatoryRequirement } from '../../lib/types';

interface RequirementRowProps {
  requirement: MandatoryRequirement;
  index: number;
}

export function RequirementRow({ requirement, index }: RequirementRowProps) {
  const [expanded, setExpanded] = useState(false);

  return (
    <TouchableOpacity
      activeOpacity={0.7}
      onPress={() => setExpanded(!expanded)}
      style={{
        borderBottomWidth: 1,
        borderBottomColor: Colors.border,
        paddingVertical: 12,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
        <View
          style={{
            width: 28,
            height: 28,
            borderRadius: 8,
            backgroundColor: `${Colors.primary}15`,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text
            style={{
              fontSize: 12,
              fontWeight: '700',
              color: Colors.primary,
            }}
          >
            {index + 1}
          </Text>
        </View>

        <View style={{ flex: 1, gap: 6 }}>
          <Text
            style={{
              fontSize: 14,
              color: Colors.textPrimary,
              lineHeight: 20,
            }}
            numberOfLines={expanded ? undefined : 2}
          >
            {requirement.text}
          </Text>

          <View style={{ flexDirection: 'row', gap: 6 }}>
            <Badge text={requirement.id} variant="default" />
            <Badge text={requirement.category} variant="info" />
          </View>
        </View>

        <Text
          style={{
            fontSize: 12,
            color: Colors.textMuted,
            marginTop: 4,
          }}
        >
          {expanded ? '▲' : '▼'}
        </Text>
      </View>
    </TouchableOpacity>
  );
}
