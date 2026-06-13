/**
 * Compliance Screen — Tender compliance check results.
 *
 * - Status summary row (PASS / PARTIAL / FAIL counts + overall %)
 * - Filter pill tabs: All | PASS | PARTIAL | FAIL
 * - FlatList of ComplianceRow components
 * - Empty state with "Run Compliance Check" button
 * - Loading skeleton while POST is in-flight
 * - "Export CSV" button in header
 */

import React, { useState, useCallback, useEffect } from 'react';
import { View, Text, FlatList, TouchableOpacity, Alert } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import {
  runComplianceCheck,
  getComplianceResults,
  exportComplianceCsv,
} from '../../../lib/api';
import { ScreenHeader } from '../../../components/layout/ScreenHeader';
import { ComplianceRow } from '../../../components/tender/ComplianceRow';
import { EmptyState } from '../../../components/layout/EmptyState';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { Spinner } from '../../../components/ui/Spinner';
import { Colors } from '../../../constants/colors';
import type { ComplianceResult, ComplianceStatus } from '../../../lib/types';

type FilterTab = 'All' | ComplianceStatus;
const FILTER_TABS: FilterTab[] = ['All', 'PASS', 'PARTIAL', 'FAIL'];

export default function ComplianceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const [result, setResult] = useState<ComplianceResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [activeFilter, setActiveFilter] = useState<FilterTab>('All');
  const [exporting, setExporting] = useState(false);

  const fetchResults = useCallback(async () => {
    if (!id) return;
    try {
      const response = await getComplianceResults(id);
      if (response.success) {
        setResult(response.data);
      }
    } catch {
      // No results yet
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchResults();
  }, [fetchResults]);

  const handleRunCheck = async () => {
    if (!id) return;
    setRunning(true);
    try {
      const response = await runComplianceCheck(id);
      if (response.success) {
        setResult(response.data);
      }
    } catch {
      Alert.alert('Error', 'Failed to run compliance check.');
    } finally {
      setRunning(false);
    }
  };

  const handleExportCsv = async () => {
    if (!id) return;
    setExporting(true);
    try {
      const csvContent = await exportComplianceCsv(id);
      const fileUri = `${FileSystem.cacheDirectory}compliance_${id}.csv`;
      await FileSystem.writeAsStringAsync(fileUri, csvContent);
      await Sharing.shareAsync(fileUri, {
        mimeType: 'text/csv',
        dialogTitle: 'Export Compliance Results',
      });
    } catch {
      Alert.alert('Error', 'Failed to export CSV.');
    } finally {
      setExporting(false);
    }
  };

  const filteredItems =
    result?.items.filter(
      (item) => activeFilter === 'All' || item.status === activeFilter
    ) || [];

  if (loading) {
    return <Spinner fullScreen message="Loading compliance data..." />;
  }

  // Loading skeleton while running
  if (running) {
    return (
      <View style={{ flex: 1, backgroundColor: Colors.surface }}>
        <View style={{ paddingTop: insets.top }}>
          <ScreenHeader title="Compliance Check" showBack />
        </View>
        <View style={{ padding: 20, gap: 12 }}>
          {[1, 2, 3].map((i) => (
            <View
              key={i}
              style={{
                backgroundColor: Colors.card,
                borderRadius: 12,
                padding: 16,
                gap: 10,
                borderWidth: 1,
                borderColor: Colors.border,
              }}
            >
              <View
                style={{
                  height: 12,
                  width: '60%',
                  backgroundColor: Colors.border,
                  borderRadius: 6,
                }}
              />
              <View
                style={{
                  height: 10,
                  width: '90%',
                  backgroundColor: `${Colors.border}80`,
                  borderRadius: 5,
                }}
              />
              <View
                style={{
                  height: 10,
                  width: '40%',
                  backgroundColor: `${Colors.border}60`,
                  borderRadius: 5,
                }}
              />
            </View>
          ))}
          <Text
            style={{
              textAlign: 'center',
              color: Colors.textSecondary,
              fontSize: 14,
              fontWeight: '500',
              marginTop: 8,
            }}
          >
            Running compliance check…
          </Text>
        </View>
      </View>
    );
  }

  if (!result) {
    return (
      <View style={{ flex: 1, backgroundColor: Colors.surface }}>
        <View style={{ paddingTop: insets.top }}>
          <ScreenHeader title="Compliance Check" showBack />
        </View>
        <EmptyState
          icon="📋"
          title="No Compliance Data"
          message="Run a compliance check to match tender requirements against your capability library."
          actionLabel="Run Compliance Check"
          onAction={handleRunCheck}
        />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: Colors.surface }}>
      {/* Header */}
      <View style={{ paddingTop: insets.top }}>
        <ScreenHeader
          title="Compliance Check"
          showBack
          rightActions={
            <Button
              title="CSV"
              variant="outline"
              size="sm"
              onPress={handleExportCsv}
              loading={exporting}
            />
          }
        />
      </View>

      {/* Summary Stats */}
      <View
        style={{
          flexDirection: 'row',
          gap: 8,
          paddingHorizontal: 20,
          marginBottom: 12,
        }}
      >
        <StatChip
          label="PASS"
          count={result.summary.pass}
          color={Colors.success}
        />
        <StatChip
          label="PARTIAL"
          count={result.summary.partial}
          color={Colors.accent}
        />
        <StatChip
          label="FAIL"
          count={result.summary.fail}
          color={Colors.danger}
        />
        <View
          style={{
            backgroundColor: `${Colors.primary}15`,
            paddingHorizontal: 12,
            paddingVertical: 6,
            borderRadius: 12,
          }}
        >
          <Text
            style={{
              fontSize: 14,
              fontWeight: '700',
              color: Colors.primary,
            }}
          >
            {result.summary.overall_percentage}%
          </Text>
        </View>
      </View>

      {/* Filter Tabs */}
      <View
        style={{
          flexDirection: 'row',
          paddingHorizontal: 20,
          gap: 8,
          marginBottom: 12,
        }}
      >
        {FILTER_TABS.map((tab) => (
          <TouchableOpacity
            key={tab}
            onPress={() => setActiveFilter(tab)}
            activeOpacity={0.7}
            style={{
              paddingHorizontal: 14,
              paddingVertical: 7,
              borderRadius: 16,
              backgroundColor:
                activeFilter === tab ? Colors.primary : `${Colors.primary}10`,
            }}
          >
            <Text
              style={{
                fontSize: 12,
                fontWeight: '600',
                color:
                  activeFilter === tab ? '#FFFFFF' : Colors.primary,
              }}
            >
              {tab}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Compliance Items */}
      <FlatList
        data={filteredItems}
        keyExtractor={(item) => item.requirement_id}
        renderItem={({ item }) => <ComplianceRow item={item} />}
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingBottom: 32,
          gap: 8,
        }}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <Card>
            <Text
              style={{
                textAlign: 'center',
                color: Colors.textSecondary,
                fontSize: 14,
                paddingVertical: 16,
              }}
            >
              No items match the selected filter.
            </Text>
          </Card>
        }
      />
    </View>
  );
}

// ─── Stat Chip ───────────────────────────────────────────────────────

function StatChip({
  label,
  count,
  color,
}: {
  label: string;
  count: number;
  color: string;
}) {
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: `${color}15`,
        paddingVertical: 8,
        borderRadius: 10,
        alignItems: 'center',
        gap: 2,
      }}
    >
      <Text style={{ fontSize: 16, fontWeight: '700', color }}>
        {count}
      </Text>
      <Text style={{ fontSize: 9, fontWeight: '600', color, textTransform: 'uppercase' }}>
        {label}
      </Text>
    </View>
  );
}
