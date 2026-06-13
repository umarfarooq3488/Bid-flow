/**
 * Workspace Screen — Per-tender workspace hub.
 *
 * - Single API call (GET /workspace) loads all data
 * - Embedded tab content: Overview, Compliance, Score, Proposal
 * - Top action bar: Export DOCX, Export PDF, Re-score, Regenerate
 */

import React, { useState, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  FlatList,
  Alert,
} from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import {
  getWorkspace,
  exportProposalDocx,
  exportProposalPdf,
  calculateWinScore,
  generateProposal,
  updateProposalSection,
  regenerateProposalSection,
} from '../../../lib/api';
import { ScreenHeader } from '../../../components/layout/ScreenHeader';
import { Card } from '../../../components/ui/Card';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Spinner } from '../../../components/ui/Spinner';
import { ScoreGauge } from '../../../components/ui/ScoreGauge';
import { ComplianceRow } from '../../../components/tender/ComplianceRow';
import { ScoreFactorBar } from '../../../components/tender/ScoreFactorBar';
import { ProposalCard } from '../../../components/tender/ProposalCard';
import { Colors } from '../../../constants/colors';
import type { WorkspaceData } from '../../../lib/types';

type WorkspaceTab = 'Overview' | 'Compliance' | 'Score' | 'Proposal';
const TABS: WorkspaceTab[] = ['Overview', 'Compliance', 'Score', 'Proposal'];

const FACTOR_LABELS: Record<string, string> = {
  mandatory_requirements_met: 'Requirements Met',
  budget_alignment: 'Budget Alignment',
  domain_win_rate: 'Domain Win Rate',
  deadline_feasibility: 'Deadline Feasibility',
  capability_coverage: 'Capability Coverage',
};

function formatDeadline(dateStr: string): string {
  const date = new Date(dateStr);
  const months = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  ];
  return `${date.getDate()} ${months[date.getMonth()]} ${date.getFullYear()}`;
}

export default function WorkspaceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const [data, setData] = useState<WorkspaceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('Overview');
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const fetchWorkspace = useCallback(async () => {
    if (!id) return;
    try {
      const response = await getWorkspace(id);
      if (response.success) {
        setData(response.data);
      }
    } catch {
      Alert.alert('Error', 'Failed to load workspace data.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchWorkspace();
  }, [fetchWorkspace]);

  const handleExport = async (format: 'docx' | 'pdf') => {
    if (!id) return;
    setActionLoading(`export-${format}`);
    try {
      const response =
        format === 'docx'
          ? await exportProposalDocx(id)
          : await exportProposalPdf(id);

      const blob = await response.blob();
      const reader = new FileReader();
      const base64Promise = new Promise<string>((resolve) => {
        reader.onloadend = () => {
          const base64 = (reader.result as string).split(',')[1];
          resolve(base64);
        };
      });
      reader.readAsDataURL(blob);
      const base64 = await base64Promise;

      const ext = format === 'docx' ? 'docx' : 'pdf';
      const mimeType =
        format === 'docx'
          ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
          : 'application/pdf';

      const fileUri = `${FileSystem.cacheDirectory}proposal_${id}.${ext}`;
      await FileSystem.writeAsStringAsync(fileUri, base64, {
        encoding: FileSystem.EncodingType.Base64,
      });

      await Sharing.shareAsync(fileUri, { mimeType });
    } catch {
      Alert.alert('Error', `Failed to export ${format.toUpperCase()}.`);
    } finally {
      setActionLoading(null);
    }
  };

  const handleRescore = async () => {
    if (!id) return;
    setActionLoading('rescore');
    try {
      const response = await calculateWinScore(id);
      if (response.success && data) {
        setData({ ...data, score: response.data });
      }
    } catch {
      Alert.alert('Error', 'Failed to re-score.');
    } finally {
      setActionLoading(null);
    }
  };

  const handleRegenerate = async () => {
    if (!id) return;
    setActionLoading('regenerate');
    try {
      const response = await generateProposal(id);
      if (response.success && data) {
        setData({ ...data, proposal: response.data });
      }
    } catch {
      Alert.alert('Error', 'Failed to regenerate proposal.');
    } finally {
      setActionLoading(null);
    }
  };

  const handleSaveSection = async (sectionId: string, draft: string) => {
    if (!id) return;
    await updateProposalSection(id, sectionId, draft);
    setData((prev) => {
      if (!prev?.proposal) return prev;
      return {
        ...prev,
        proposal: {
          ...prev.proposal,
          sections: prev.proposal.sections.map((s) =>
            s.section_id === sectionId
              ? { ...s, draft, is_edited: true, last_edited_at: new Date().toISOString() }
              : s
          ),
        },
      };
    });
  };

  const handleRegenerateSection = async (sectionId: string) => {
    if (!id) return;
    const response = await regenerateProposalSection(id, sectionId);
    if (response.success && data?.proposal) {
      setData({
        ...data,
        proposal: {
          ...data.proposal,
          sections: data.proposal.sections.map((s) =>
            s.section_id === sectionId ? response.data : s
          ),
        },
      });
    }
  };

  if (loading) {
    return <Spinner fullScreen message="Loading workspace..." />;
  }

  if (!data) {
    return (
      <View
        style={{
          flex: 1,
          justifyContent: 'center',
          alignItems: 'center',
          backgroundColor: Colors.surface,
        }}
      >
        <Text style={{ fontSize: 16, color: Colors.danger }}>
          Failed to load workspace
        </Text>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: Colors.surface }}>
      {/* Header */}
      <View style={{ paddingTop: insets.top }}>
        <ScreenHeader
          title="Workspace"
          subtitle={data.tender.title}
          showBack
        />

        {/* Action Bar */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{
            paddingHorizontal: 20,
            paddingBottom: 10,
            gap: 8,
          }}
        >
          <Button
            title="📄 DOCX"
            variant="outline"
            size="sm"
            onPress={() => handleExport('docx')}
            loading={actionLoading === 'export-docx'}
          />
          <Button
            title="📊 PDF"
            variant="outline"
            size="sm"
            onPress={() => handleExport('pdf')}
            loading={actionLoading === 'export-pdf'}
          />
          <Button
            title="↻ Re-score"
            variant="outline"
            size="sm"
            onPress={handleRescore}
            loading={actionLoading === 'rescore'}
          />
          <Button
            title="↺ Regenerate"
            variant="outline"
            size="sm"
            onPress={handleRegenerate}
            loading={actionLoading === 'regenerate'}
          />
        </ScrollView>

        {/* Tab Bar */}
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
              onPress={() => setActiveTab(tab)}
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

      {/* Tab Content — instant switching, no loading (AC-MOB-24) */}
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingBottom: 32,
          gap: 14,
        }}
        showsVerticalScrollIndicator={false}
      >
        {activeTab === 'Overview' && (
          <OverviewContent tender={data.tender} />
        )}
        {activeTab === 'Compliance' && (
          <ComplianceContent compliance={data.compliance} />
        )}
        {activeTab === 'Score' && <ScoreContent score={data.score} />}
        {activeTab === 'Proposal' && (
          <ProposalContent
            proposal={data.proposal}
            onSave={handleSaveSection}
            onRegenerate={handleRegenerateSection}
          />
        )}
      </ScrollView>
    </View>
  );
}

// ─── Tab Content Components ──────────────────────────────────────────

function OverviewContent({ tender }: { tender: WorkspaceData['tender'] }) {
  return (
    <>
      <Card>
        <View style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Badge text={tender.domain} variant="info" size="md" />
          </View>
          <InfoRow label="Issuing Organization" value={tender.issuing_org} />
          <InfoRow
            label="Deadline"
            value={formatDeadline(tender.submission_deadline)}
          />
          <InfoRow
            label="Budget"
            value={`${tender.currency} ${tender.budget_min.toLocaleString()} — ${tender.budget_max.toLocaleString()}`}
          />
          <InfoRow
            label="Requirements"
            value={`${tender.mandatory_requirements.length} mandatory`}
          />
        </View>
      </Card>

      {tender.sla_requirements.length > 0 && (
        <View style={{ gap: 8 }}>
          <Text
            style={{ fontSize: 14, fontWeight: '600', color: Colors.textPrimary }}
          >
            SLA Requirements
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {tender.sla_requirements.map((sla) => (
              <Badge key={sla} text={sla} variant="partial" />
            ))}
          </View>
        </View>
      )}
    </>
  );
}

function ComplianceContent({
  compliance,
}: {
  compliance: WorkspaceData['compliance'];
}) {
  if (!compliance) {
    return (
      <Card>
        <Text
          style={{
            textAlign: 'center',
            color: Colors.textSecondary,
            fontSize: 14,
            paddingVertical: 20,
          }}
        >
          Compliance check has not been run yet.
        </Text>
      </Card>
    );
  }

  return (
    <>
      {/* Summary */}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Badge
          text={`${compliance.summary.pass} Pass`}
          variant="pass"
          size="md"
        />
        <Badge
          text={`${compliance.summary.partial} Partial`}
          variant="partial"
          size="md"
        />
        <Badge
          text={`${compliance.summary.fail} Fail`}
          variant="fail"
          size="md"
        />
        <Badge
          text={`${compliance.summary.overall_percentage}%`}
          variant="info"
          size="md"
        />
      </View>

      {compliance.items.map((item) => (
        <ComplianceRow key={item.requirement_id} item={item} />
      ))}
    </>
  );
}

function ScoreContent({ score }: { score: WorkspaceData['score'] }) {
  if (!score) {
    return (
      <Card>
        <Text
          style={{
            textAlign: 'center',
            color: Colors.textSecondary,
            fontSize: 14,
            paddingVertical: 20,
          }}
        >
          Win score has not been calculated yet.
        </Text>
      </Card>
    );
  }

  const factors = Object.entries(score.factors) as [string, number][];

  return (
    <>
      <View style={{ alignItems: 'center', paddingVertical: 10 }}>
        <ScoreGauge
          score={score.overall_score}
          decision={score.decision}
          size={160}
        />
      </View>

      <Card>
        <Text
          style={{
            fontSize: 14,
            fontWeight: '700',
            color: Colors.textPrimary,
            marginBottom: 6,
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

      <Card>
        <Text
          style={{
            fontSize: 14,
            fontWeight: '700',
            color: Colors.textPrimary,
            marginBottom: 6,
          }}
        >
          Strategic Assessment
        </Text>
        <Text
          style={{
            fontSize: 13,
            color: Colors.textSecondary,
            lineHeight: 20,
          }}
        >
          {score.reasoning}
        </Text>
      </Card>
    </>
  );
}

function ProposalContent({
  proposal,
  onSave,
  onRegenerate,
}: {
  proposal: WorkspaceData['proposal'];
  onSave: (sectionId: string, draft: string) => Promise<void>;
  onRegenerate: (sectionId: string) => Promise<void>;
}) {
  if (!proposal || proposal.sections.length === 0) {
    return (
      <Card>
        <Text
          style={{
            textAlign: 'center',
            color: Colors.textSecondary,
            fontSize: 14,
            paddingVertical: 20,
          }}
        >
          No proposal sections generated yet.
        </Text>
      </Card>
    );
  }

  return (
    <>
      {proposal.sections.map((section) => (
        <ProposalCard
          key={section.section_id}
          section={section}
          onRegenerate={onRegenerate}
          onSave={onSave}
          onMarkReviewed={() => {}}
        />
      ))}
    </>
  );
}

// ─── Info Row ────────────────────────────────────────────────────────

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
          fontSize: 14,
          fontWeight: '600',
          color: Colors.textPrimary,
        }}
      >
        {value}
      </Text>
    </View>
  );
}
