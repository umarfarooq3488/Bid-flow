/**
 * Win Score Screen — Score gauge, factor breakdown, and reasoning.
 *
 * - Centred ScoreGauge (SVG, animated arc)
 * - GO/NO-GO badge
 * - Factor breakdown (ScoreFactorBar rows)
 * - Reasoning card
 * - "Generate Proposal" button
 * - "Re-score" text link
 * - Empty state if not run
 */

import React, { useState, useCallback, useEffect } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Alert } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { calculateWinScore, getWinScore } from '../../../lib/api';
import { ScreenHeader } from '../../../components/layout/ScreenHeader';
import { ScoreGauge } from '../../../components/ui/ScoreGauge';
import { ScoreFactorBar } from '../../../components/tender/ScoreFactorBar';
import { Card } from '../../../components/ui/Card';
import { EmptyState } from '../../../components/layout/EmptyState';
import { Button } from '../../../components/ui/Button';
import { Spinner } from '../../../components/ui/Spinner';
import { Colors } from '../../../constants/colors';
import type { WinScore } from '../../../lib/types';

const FACTOR_LABELS: Record<string, string> = {
  mandatory_requirements_met: 'Requirements Met',
  budget_alignment: 'Budget Alignment',
  domain_win_rate: 'Domain Win Rate',
  deadline_feasibility: 'Deadline Feasibility',
  capability_coverage: 'Capability Coverage',
};

export default function ScoreScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [score, setScore] = useState<WinScore | null>(null);
  const [loading, setLoading] = useState(true);
  const [calculating, setCalculating] = useState(false);

  const fetchScore = useCallback(async () => {
    if (!id) return;
    try {
      const response = await getWinScore(id);
      if (response.success) {
        setScore(response.data);
      }
    } catch {
      // No score yet
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchScore();
  }, [fetchScore]);

  const handleCalculate = async () => {
    if (!id) return;
    setCalculating(true);
    try {
      const response = await calculateWinScore(id);
      if (response.success) {
        setScore(response.data);
      }
    } catch {
      Alert.alert('Error', 'Failed to calculate win score.');
    } finally {
      setCalculating(false);
    }
  };

  if (loading) {
    return <Spinner fullScreen message="Loading score data..." />;
  }

  if (calculating) {
    return (
      <View style={{ flex: 1, backgroundColor: Colors.surface }}>
        <View style={{ paddingTop: insets.top }}>
          <ScreenHeader title="Win Score" showBack />
        </View>
        <Spinner fullScreen message="Calculating win probability..." />
      </View>
    );
  }

  if (!score) {
    return (
      <View style={{ flex: 1, backgroundColor: Colors.surface }}>
        <View style={{ paddingTop: insets.top }}>
          <ScreenHeader title="Win Score" showBack />
        </View>
        <EmptyState
          icon="📊"
          title="No Score Yet"
          message="Calculate your win probability to see a GO/NO-GO recommendation."
          actionLabel="Calculate Win Score"
          onAction={handleCalculate}
        />
      </View>
    );
  }

  const factors = Object.entries(score.factors) as [string, number][];

  return (
    <View style={{ flex: 1, backgroundColor: Colors.surface }}>
      <View style={{ paddingTop: insets.top }}>
        <ScreenHeader title="Win Score" showBack />
      </View>

      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingBottom: 32,
          gap: 20,
        }}
        showsVerticalScrollIndicator={false}
      >
        {/* Score Gauge */}
        <View style={{ alignItems: 'center', paddingVertical: 20 }}>
          <ScoreGauge
            score={score.overall_score}
            decision={score.decision}
            size={200}
          />
        </View>

        {/* Factor Breakdown */}
        <Card>
          <Text
            style={{
              fontSize: 16,
              fontWeight: '700',
              color: Colors.textPrimary,
              marginBottom: 8,
            }}
          >
            Score Breakdown
          </Text>
          {factors.map(([key, value]) => (
            <ScoreFactorBar
              key={key}
              label={FACTOR_LABELS[key] || key}
              score={value}
            />
          ))}
        </Card>

        {/* Reasoning */}
        <Card>
          <Text
            style={{
              fontSize: 16,
              fontWeight: '700',
              color: Colors.textPrimary,
              marginBottom: 8,
            }}
          >
            Strategic Assessment
          </Text>
          <Text
            style={{
              fontSize: 14,
              color: Colors.textSecondary,
              lineHeight: 22,
            }}
          >
            {score.reasoning}
          </Text>
        </Card>

        {/* Actions */}
        <View style={{ gap: 10 }}>
          <Button
            title="Generate Proposal"
            onPress={() => router.push(`/tender/${id}/proposal`)}
            fullWidth
            size="lg"
          />
          <TouchableOpacity
            onPress={handleCalculate}
            style={{ alignItems: 'center', paddingVertical: 8 }}
          >
            <Text
              style={{
                fontSize: 14,
                color: Colors.primaryLight,
                fontWeight: '600',
              }}
            >
              Re-score ↻
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}
