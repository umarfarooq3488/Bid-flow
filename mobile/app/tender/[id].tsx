/**
 * Tender Detail — Overview Screen
 *
 * Scrollable screen with sticky header + horizontal pill tab bar.
 * Content: info section, mandatory requirements, evaluation criteria,
 * SLA/KPIs, and action buttons.
 */

import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  FlatList,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTender } from '../../hooks/useTender';
import { ScreenHeader } from '../../components/layout/ScreenHeader';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Spinner } from '../../components/ui/Spinner';
import { RequirementRow } from '../../components/tender/RequirementRow';
import { Colors } from '../../constants/colors';

const TABS = ['Overview', 'Compliance', 'Score', 'Proposal', 'Workspace'] as const;

function formatDeadline(dateStr: string): string {
  const date = new Date(dateStr);
  const months = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  ];
  return `${date.getDate()} ${months[date.getMonth()]} ${date.getFullYear()}`;
}

function formatBudget(min: number, max: number, currency: string): string {
  const format = (n: number) => {
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
    if (n >= 1_000) return `${(n / 1_000).toFixed(0)}K`;
    return n.toString();
  };
  return `${currency} ${format(min)} — ${format(max)}`;
}

export default function TenderDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { tender, loading, error } = useTender(id);
  const [activeTab, setActiveTab] = useState<(typeof TABS)[number]>('Overview');
  const [requirementsExpanded, setRequirementsExpanded] = useState(false);
  const [criteriaExpanded, setCriteriaExpanded] = useState(false);

  if (loading) {
    return <Spinner fullScreen message="Loading tender..." />;
  }

  if (error || !tender) {
    return (
      <View
        style={{
          flex: 1,
          justifyContent: 'center',
          alignItems: 'center',
          padding: 24,
        }}
      >
        <Text style={{ fontSize: 16, color: Colors.danger, textAlign: 'center' }}>
          {error || 'Tender not found'}
        </Text>
      </View>
    );
  }

  const navigateToTab = (tab: (typeof TABS)[number]) => {
    setActiveTab(tab);
    if (tab === 'Compliance') {
      router.push(`/tender/${id}/compliance`);
    } else if (tab === 'Score') {
      router.push(`/tender/${id}/score`);
    } else if (tab === 'Proposal') {
      router.push(`/tender/${id}/proposal`);
    } else if (tab === 'Workspace') {
      router.push(`/tender/${id}/workspace`);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: Colors.surface }}>
      {/* Header */}
      <View style={{ paddingTop: insets.top }}>
        <ScreenHeader title={tender.title} showBack />

        {/* Pill Tab Bar */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{
            paddingHorizontal: 20,
            paddingBottom: 12,
            gap: 8,
          }}
        >
          {TABS.map((tab) => (
            <TouchableOpacity
              key={tab}
              onPress={() => navigateToTab(tab)}
              activeOpacity={0.7}
              style={{
                paddingHorizontal: 16,
                paddingVertical: 8,
                borderRadius: 20,
                backgroundColor:
                  activeTab === tab ? Colors.primary : `${Colors.primary}10`,
              }}
            >
              <Text
                style={{
                  fontSize: 13,
                  fontWeight: '600',
                  color:
                    activeTab === tab ? '#FFFFFF' : Colors.primary,
                }}
              >
                {tab}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* Content */}
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingBottom: 32,
          gap: 16,
        }}
        showsVerticalScrollIndicator={false}
      >
        {/* Info Section */}
        <Card>
          <View style={{ gap: 14 }}>
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              <Badge text={tender.domain} variant="info" size="md" />
              <Badge text={tender.status || 'active'} variant="default" size="md" />
            </View>

            <InfoRow label="Issuing Organization" value={tender.issuing_org} />
            <InfoRow
              label="Submission Deadline"
              value={formatDeadline(tender.submission_deadline)}
            />
            <InfoRow
              label="Budget Range"
              value={formatBudget(
                tender.budget_min,
                tender.budget_max,
                tender.currency
              )}
            />
          </View>
        </Card>

        {/* Mandatory Requirements */}
        <View>
          <TouchableOpacity
            onPress={() => setRequirementsExpanded(!requirementsExpanded)}
            activeOpacity={0.7}
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'center',
              paddingVertical: 8,
            }}
          >
            <Text
              style={{
                fontSize: 16,
                fontWeight: '700',
                color: Colors.textPrimary,
              }}
            >
              Mandatory Requirements ({tender.mandatory_requirements.length})
            </Text>
            <Text style={{ fontSize: 14, color: Colors.textMuted }}>
              {requirementsExpanded ? '▲' : '▼'}
            </Text>
          </TouchableOpacity>

          {requirementsExpanded && (
            <Card>
              {tender.mandatory_requirements.map((req, idx) => (
                <RequirementRow
                  key={req.id}
                  requirement={req}
                  index={idx}
                />
              ))}
            </Card>
          )}
        </View>

        {/* Evaluation Criteria */}
        <View>
          <TouchableOpacity
            onPress={() => setCriteriaExpanded(!criteriaExpanded)}
            activeOpacity={0.7}
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'center',
              paddingVertical: 8,
            }}
          >
            <Text
              style={{
                fontSize: 16,
                fontWeight: '700',
                color: Colors.textPrimary,
              }}
            >
              Evaluation Criteria ({tender.evaluation_criteria.length})
            </Text>
            <Text style={{ fontSize: 14, color: Colors.textMuted }}>
              {criteriaExpanded ? '▲' : '▼'}
            </Text>
          </TouchableOpacity>

          {criteriaExpanded && (
            <Card>
              {tender.evaluation_criteria.map((criteria) => (
                <View
                  key={criteria.criterion}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    paddingVertical: 10,
                    borderBottomWidth: 1,
                    borderBottomColor: Colors.border,
                    gap: 12,
                  }}
                >
                  <Text
                    style={{
                      flex: 1,
                      fontSize: 14,
                      color: Colors.textPrimary,
                    }}
                  >
                    {criteria.criterion}
                  </Text>
                  {/* Weight bar */}
                  <View
                    style={{
                      width: 80,
                      height: 8,
                      backgroundColor: `${Colors.primary}15`,
                      borderRadius: 4,
                      overflow: 'hidden',
                    }}
                  >
                    <View
                      style={{
                        width: `${criteria.weight}%`,
                        height: '100%',
                        backgroundColor: Colors.primary,
                        borderRadius: 4,
                      }}
                    />
                  </View>
                  <Text
                    style={{
                      fontSize: 13,
                      fontWeight: '700',
                      color: Colors.primary,
                      minWidth: 32,
                      textAlign: 'right',
                    }}
                  >
                    {criteria.weight}%
                  </Text>
                </View>
              ))}
            </Card>
          )}
        </View>

        {/* SLA Requirements */}
        {tender.sla_requirements.length > 0 && (
          <View style={{ gap: 8 }}>
            <Text
              style={{
                fontSize: 16,
                fontWeight: '700',
                color: Colors.textPrimary,
              }}
            >
              SLA Requirements
            </Text>
            <View
              style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                gap: 8,
              }}
            >
              {tender.sla_requirements.map((sla) => (
                <View
                  key={sla}
                  style={{
                    backgroundColor: `${Colors.accent}15`,
                    paddingHorizontal: 12,
                    paddingVertical: 6,
                    borderRadius: 16,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '600',
                      color: Colors.accent,
                    }}
                  >
                    {sla}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* KPIs */}
        {tender.kpis.length > 0 && (
          <View style={{ gap: 8 }}>
            <Text
              style={{
                fontSize: 16,
                fontWeight: '700',
                color: Colors.textPrimary,
              }}
            >
              KPIs
            </Text>
            <View
              style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                gap: 8,
              }}
            >
              {tender.kpis.map((kpi) => (
                <View
                  key={kpi}
                  style={{
                    backgroundColor: `${Colors.success}15`,
                    paddingHorizontal: 12,
                    paddingVertical: 6,
                    borderRadius: 16,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '600',
                      color: Colors.success,
                    }}
                  >
                    {kpi}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Action Buttons */}
        <View style={{ gap: 10, marginTop: 8 }}>
          <Button
            title="Run Compliance Check"
            onPress={() => router.push(`/tender/${id}/compliance`)}
            fullWidth
            size="lg"
          />
          <Button
            title="Calculate Win Score"
            onPress={() => router.push(`/tender/${id}/score`)}
            variant="secondary"
            fullWidth
            size="lg"
          />
          <Button
            title="Generate Proposal"
            onPress={() => router.push(`/tender/${id}/proposal`)}
            variant="secondary"
            fullWidth
            size="lg"
          />
        </View>
      </ScrollView>
    </View>
  );
}

// ─── Info Row Helper ─────────────────────────────────────────────────

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ gap: 2 }}>
      <Text
        style={{
          fontSize: 11,
          fontWeight: '600',
          color: Colors.textMuted,
          textTransform: 'uppercase',
          letterSpacing: 0.5,
        }}
      >
        {label}
      </Text>
      <Text
        style={{
          fontSize: 15,
          fontWeight: '600',
          color: Colors.textPrimary,
        }}
      >
        {value}
      </Text>
    </View>
  );
}
