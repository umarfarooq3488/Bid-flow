/**
 * Dashboard / Home Tab
 *
 * Layout (ScrollView):
 * - Greeting header: "Good morning, {user.displayName}"
 * - Stats row — three compact stat cards
 * - "Recent Tenders" section
 * - "Quick Actions" section
 */

import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTenders } from '../../hooks/useTender';
import { Card } from '../../components/ui/Card';
import { TenderCard } from '../../components/tender/TenderCard';
import { Spinner } from '../../components/ui/Spinner';
import { Colors } from '../../constants/colors';

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function DashboardScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { tenders, loading, refetch } = useTenders();
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  }, [refetch]);

  // Derived stats
  const activeTenders = tenders.length;
  const proposalsReady = tenders.filter(
    (t) => t.status === 'submitted'
  ).length;
  const avgScore = 0; // Derived from win scores — placeholder until data available

  const recentTenders = tenders.slice(0, 3);

  if (loading && !refreshing) {
    return <Spinner fullScreen message="Loading dashboard..." />;
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: Colors.surface }}
      contentContainerStyle={{
        paddingTop: insets.top + 16,
        paddingBottom: 32,
        paddingHorizontal: 20,
      }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={Colors.primary}
        />
      }
    >
      {/* Greeting Header */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          marginBottom: 24,
        }}
      >
        <View>
          <Text
            style={{
              fontSize: 14,
              color: Colors.textSecondary,
              fontWeight: '500',
            }}
          >
            {getGreeting()} 👋
          </Text>
          <Text
            style={{
              fontSize: 24,
              fontWeight: '800',
              color: Colors.textPrimary,
              marginTop: 2,
            }}
          >
            BidFlow Dashboard
          </Text>
        </View>
      </View>

      {/* Stats Row */}
      <View
        style={{
          flexDirection: 'row',
          gap: 10,
          marginBottom: 28,
        }}
      >
        <StatCard
          icon="📄"
          label="Active Tenders"
          value={activeTenders.toString()}
          color={Colors.primary}
        />
        <StatCard
          icon="✅"
          label="Proposals Ready"
          value={proposalsReady.toString()}
          color={Colors.success}
        />
        <StatCard
          icon="📊"
          label="Avg Win Score"
          value={avgScore > 0 ? `${avgScore}%` : '—'}
          color={Colors.accent}
        />
      </View>

      {/* Recent Tenders */}
      <View style={{ marginBottom: 28 }}>
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 14,
          }}
        >
          <Text
            style={{
              fontSize: 18,
              fontWeight: '700',
              color: Colors.textPrimary,
            }}
          >
            Recent Tenders
          </Text>
          {tenders.length > 3 && (
            <TouchableOpacity onPress={() => router.push('/(tabs)/tenders')}>
              <Text
                style={{
                  fontSize: 13,
                  color: Colors.primaryLight,
                  fontWeight: '600',
                }}
              >
                View All →
              </Text>
            </TouchableOpacity>
          )}
        </View>

        {recentTenders.length === 0 ? (
          <Card>
            <View style={{ alignItems: 'center', paddingVertical: 20 }}>
              <Text style={{ fontSize: 36, marginBottom: 8 }}>📋</Text>
              <Text
                style={{
                  fontSize: 14,
                  color: Colors.textSecondary,
                  textAlign: 'center',
                }}
              >
                No tenders yet. Upload your first tender to get started!
              </Text>
            </View>
          </Card>
        ) : (
          <View style={{ gap: 10 }}>
            {recentTenders.map((tender) => (
              <TenderCard key={tender.tender_id} tender={tender} />
            ))}
          </View>
        )}
      </View>

      {/* Quick Actions */}
      <View>
        <Text
          style={{
            fontSize: 18,
            fontWeight: '700',
            color: Colors.textPrimary,
            marginBottom: 14,
          }}
        >
          Quick Actions
        </Text>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={() => router.push('/(tabs)/tenders')}
            style={{ flex: 1 }}
          >
            <Card>
              <View style={{ alignItems: 'center', paddingVertical: 12, gap: 10 }}>
                <View
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: 14,
                    backgroundColor: `${Colors.primary}15`,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Text style={{ fontSize: 24 }}>📄</Text>
                </View>
                <Text
                  style={{
                    fontSize: 13,
                    fontWeight: '600',
                    color: Colors.textPrimary,
                    textAlign: 'center',
                  }}
                >
                  Upload New{'\n'}Tender
                </Text>
              </View>
            </Card>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.7}
            onPress={() => router.push('/(tabs)/library')}
            style={{ flex: 1 }}
          >
            <Card>
              <View style={{ alignItems: 'center', paddingVertical: 12, gap: 10 }}>
                <View
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: 14,
                    backgroundColor: `${Colors.success}15`,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Text style={{ fontSize: 24 }}>📚</Text>
                </View>
                <Text
                  style={{
                    fontSize: 13,
                    fontWeight: '600',
                    color: Colors.textPrimary,
                    textAlign: 'center',
                  }}
                >
                  Manage Capability{'\n'}Library
                </Text>
              </View>
            </Card>
          </TouchableOpacity>
        </View>
      </View>
    </ScrollView>
  );
}

// ─── Stat Card ───────────────────────────────────────────────────────

interface StatCardProps {
  icon: string;
  label: string;
  value: string;
  color: string;
}

function StatCard({ icon, label, value, color }: StatCardProps) {
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: Colors.card,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: Colors.border,
        padding: 14,
        alignItems: 'center',
        gap: 6,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.04,
        shadowRadius: 4,
        elevation: 2,
      }}
    >
      <Text style={{ fontSize: 20 }}>{icon}</Text>
      <Text
        style={{
          fontSize: 22,
          fontWeight: '800',
          color,
        }}
      >
        {value}
      </Text>
      <Text
        style={{
          fontSize: 10,
          color: Colors.textMuted,
          fontWeight: '600',
          textAlign: 'center',
          textTransform: 'uppercase',
          letterSpacing: 0.5,
        }}
      >
        {label}
      </Text>
    </View>
  );
}
