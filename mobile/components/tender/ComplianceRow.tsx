/**
 * ComplianceRow — Expandable compliance result row.
 *
 * Shows: status icon | req-id badge | requirement text (2-line truncated,
 * tap to expand) | confidence pill.
 */

import React, { useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Badge } from '../ui/Badge';
import { Colors } from '../../constants/colors';
import type { ComplianceItem, ComplianceStatus } from '../../lib/types';

interface ComplianceRowProps {
  item: ComplianceItem;
}

const statusIcons: Record<ComplianceStatus, string> = {
  PASS: '✅',
  PARTIAL: '⚠️',
  FAIL: '❌',
};

const statusVariants: Record<ComplianceStatus, 'pass' | 'partial' | 'fail'> = {
  PASS: 'pass',
  PARTIAL: 'partial',
  FAIL: 'fail',
};

export function ComplianceRow({ item }: ComplianceRowProps) {
  const [expanded, setExpanded] = useState(false);

  return (
    <TouchableOpacity
      activeOpacity={0.7}
      onPress={() => setExpanded(!expanded)}
      style={{
        backgroundColor: Colors.card,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: Colors.border,
        padding: 14,
        gap: 8,
      }}
    >
      {/* Top row */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'flex-start',
          gap: 10,
        }}
      >
        <Text style={{ fontSize: 18, marginTop: 1 }}>
          {statusIcons[item.status]}
        </Text>

        <View style={{ flex: 1, gap: 6 }}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <Badge text={item.requirement_id} variant="default" />
            <Badge
              text={item.status}
              variant={statusVariants[item.status]}
            />
          </View>

          <Text
            style={{
              fontSize: 14,
              color: Colors.textPrimary,
              lineHeight: 20,
            }}
            numberOfLines={expanded ? undefined : 2}
          >
            {item.requirement_text}
          </Text>
        </View>

        {/* Confidence pill */}
        <View
          style={{
            backgroundColor: `${Colors.primaryLight}15`,
            paddingHorizontal: 8,
            paddingVertical: 3,
            borderRadius: 12,
          }}
        >
          <Text
            style={{
              fontSize: 11,
              fontWeight: '700',
              color: Colors.primaryLight,
            }}
          >
            {Math.round(item.confidence * 100)}%
          </Text>
        </View>
      </View>

      {/* Expanded evidence section */}
      {expanded && (
        <View
          style={{
            marginTop: 4,
            paddingTop: 10,
            borderTopWidth: 1,
            borderTopColor: Colors.border,
            gap: 6,
          }}
        >
          <Text
            style={{
              fontSize: 12,
              fontWeight: '600',
              color: Colors.textSecondary,
              textTransform: 'uppercase',
              letterSpacing: 0.5,
            }}
          >
            Evidence
          </Text>
          <Text
            style={{
              fontSize: 13,
              color: Colors.textPrimary,
              lineHeight: 19,
            }}
          >
            {item.evidence}
          </Text>
          <Text
            style={{
              fontSize: 12,
              color: Colors.textMuted,
              marginTop: 2,
            }}
          >
            Source: {item.source_doc}
          </Text>
        </View>
      )}
    </TouchableOpacity>
  );
}
