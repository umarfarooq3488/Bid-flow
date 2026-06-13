/**
 * TenderCard — Card showing tender summary in lists.
 *
 * Displays: title, issuing_org, domain, deadline, status indicator.
 */

import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { useRouter } from 'expo-router';
import { Card } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { Colors } from '../../constants/colors';
import type { Tender } from '../../lib/types';

interface TenderCardProps {
  tender: Tender;
}

function formatDeadline(dateStr: string): string {
  const date = new Date(dateStr);
  const months = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  ];
  return `${date.getDate()} ${months[date.getMonth()]} ${date.getFullYear()}`;
}

function getDaysUntilDeadline(dateStr: string): number {
  const now = new Date();
  const deadline = new Date(dateStr);
  const diff = deadline.getTime() - now.getTime();
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
}

export function TenderCard({ tender }: TenderCardProps) {
  const router = useRouter();
  const daysLeft = getDaysUntilDeadline(tender.submission_deadline);
  const isUrgent = daysLeft <= 7 && daysLeft >= 0;
  const isOverdue = daysLeft < 0;

  return (
    <TouchableOpacity
      activeOpacity={0.7}
      onPress={() => router.push(`/tender/${tender.tender_id}`)}
    >
      <Card>
        <View style={{ gap: 10 }}>
          {/* Header row */}
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'flex-start',
            }}
          >
            <Text
              style={{
                fontSize: 16,
                fontWeight: '700',
                color: Colors.textPrimary,
                flex: 1,
                marginRight: 8,
              }}
              numberOfLines={2}
            >
              {tender.title}
            </Text>
            <Badge text={tender.domain} variant="info" />
          </View>

          {/* Issuing org */}
          <Text
            style={{
              fontSize: 13,
              color: Colors.textSecondary,
            }}
            numberOfLines={1}
          >
            {tender.issuing_org}
          </Text>

          {/* Footer row */}
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginTop: 4,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={{ fontSize: 12, color: Colors.textMuted }}>📅</Text>
              <Text
                style={{
                  fontSize: 13,
                  color: Colors.textSecondary,
                  fontWeight: '500',
                }}
              >
                {formatDeadline(tender.submission_deadline)}
              </Text>
            </View>

            {isOverdue ? (
              <Badge text="OVERDUE" variant="fail" />
            ) : isUrgent ? (
              <Badge text={`${daysLeft}d left`} variant="partial" />
            ) : (
              <Text
                style={{
                  fontSize: 12,
                  color: Colors.textMuted,
                  fontWeight: '500',
                }}
              >
                {tender.mandatory_requirements.length} requirements
              </Text>
            )}
          </View>
        </View>
      </Card>
    </TouchableOpacity>
  );
}
