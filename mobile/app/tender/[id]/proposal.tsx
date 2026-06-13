/**
 * Proposal Screen — Section-by-section proposal editor.
 *
 * - FlatList of ProposalCard components (one per qa_section)
 * - "Generate All" button in header
 * - "Export DOCX" button in header
 * - Progress toast during generation
 */

import React, { useState, useCallback, useEffect } from 'react';
import { View, Text, FlatList, Alert } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import {
  generateProposal,
  getProposal,
  updateProposalSection,
  regenerateProposalSection,
  exportProposalDocx,
} from '../../../lib/api';
import { ScreenHeader } from '../../../components/layout/ScreenHeader';
import { ProposalCard } from '../../../components/tender/ProposalCard';
import { EmptyState } from '../../../components/layout/EmptyState';
import { Button } from '../../../components/ui/Button';
import { Spinner } from '../../../components/ui/Spinner';
import { Toast } from '../../../components/ui/Toast';
import { Colors } from '../../../constants/colors';
import type { ProposalResult, ProposalSection } from '../../../lib/types';

export default function ProposalScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const [proposal, setProposal] = useState<ProposalResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [toast, setToast] = useState<{
    visible: boolean;
    message: string;
    variant: 'success' | 'error' | 'info';
  }>({ visible: false, message: '', variant: 'info' });

  const fetchProposal = useCallback(async () => {
    if (!id) return;
    try {
      const response = await getProposal(id);
      if (response.success) {
        setProposal(response.data);
      }
    } catch {
      // No proposal yet
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchProposal();
  }, [fetchProposal]);

  const handleGenerateAll = async () => {
    if (!id) return;
    setGenerating(true);
    setToast({
      visible: true,
      message: 'Generating proposal sections...',
      variant: 'info',
    });

    try {
      const response = await generateProposal(id);
      if (response.success) {
        setProposal(response.data);
        setToast({
          visible: true,
          message: 'Proposal generated successfully!',
          variant: 'success',
        });
      }
    } catch {
      setToast({
        visible: true,
        message: 'Failed to generate proposal.',
        variant: 'error',
      });
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveSection = async (sectionId: string, draft: string) => {
    if (!id) return;
    await updateProposalSection(id, sectionId, draft);
    // Update local state
    setProposal((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        sections: prev.sections.map((s) =>
          s.section_id === sectionId
            ? { ...s, draft, is_edited: true, last_edited_at: new Date().toISOString() }
            : s
        ),
      };
    });
  };

  const handleRegenerateSection = async (sectionId: string) => {
    if (!id) return;
    try {
      const response = await regenerateProposalSection(id, sectionId);
      if (response.success) {
        setProposal((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            sections: prev.sections.map((s) =>
              s.section_id === sectionId ? response.data : s
            ),
          };
        });
      }
    } catch {
      Alert.alert('Error', 'Failed to regenerate section.');
    }
  };

  const handleMarkReviewed = (_sectionId: string) => {
    // Handled locally in ProposalCard component
  };

  const handleExportDocx = async () => {
    if (!id) return;
    setExporting(true);
    try {
      const response = await exportProposalDocx(id);
      const blob = await response.blob();

      // Convert blob to base64 for saving
      const reader = new FileReader();
      const base64Promise = new Promise<string>((resolve) => {
        reader.onloadend = () => {
          const base64 = (reader.result as string).split(',')[1];
          resolve(base64);
        };
      });
      reader.readAsDataURL(blob);
      const base64 = await base64Promise;

      const fileUri = `${FileSystem.cacheDirectory}proposal_${id}.docx`;
      await FileSystem.writeAsStringAsync(fileUri, base64, {
        encoding: FileSystem.EncodingType.Base64,
      });

      await Sharing.shareAsync(fileUri, {
        mimeType:
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        dialogTitle: 'Export Proposal',
      });
    } catch {
      Alert.alert('Error', 'Failed to export DOCX.');
    } finally {
      setExporting(false);
    }
  };

  if (loading) {
    return <Spinner fullScreen message="Loading proposal..." />;
  }

  if (generating && !proposal) {
    return (
      <View style={{ flex: 1, backgroundColor: Colors.surface }}>
        <View style={{ paddingTop: insets.top }}>
          <ScreenHeader title="Proposal" showBack />
        </View>
        <Spinner fullScreen message="Generating proposal sections..." />
      </View>
    );
  }

  if (!proposal || proposal.sections.length === 0) {
    return (
      <View style={{ flex: 1, backgroundColor: Colors.surface }}>
        <View style={{ paddingTop: insets.top }}>
          <ScreenHeader title="Proposal" showBack />
        </View>
        <EmptyState
          icon="📝"
          title="No Proposal Yet"
          message="Generate AI-drafted proposal sections based on the tender requirements."
          actionLabel="Generate Proposal"
          onAction={handleGenerateAll}
        />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: Colors.surface }}>
      {/* Toast */}
      <Toast
        message={toast.message}
        variant={toast.variant}
        visible={toast.visible}
        onDismiss={() => setToast((prev) => ({ ...prev, visible: false }))}
      />

      {/* Header */}
      <View style={{ paddingTop: insets.top }}>
        <ScreenHeader
          title="Proposal"
          showBack
          rightActions={
            <View style={{ flexDirection: 'row', gap: 6 }}>
              <Button
                title="Generate"
                variant="outline"
                size="sm"
                onPress={handleGenerateAll}
                loading={generating}
              />
              <Button
                title="DOCX"
                variant="outline"
                size="sm"
                onPress={handleExportDocx}
                loading={exporting}
              />
            </View>
          }
        />
      </View>

      {/* Proposal Sections */}
      <FlatList
        data={proposal.sections}
        keyExtractor={(item) => item.section_id}
        renderItem={({ item }) => (
          <ProposalCard
            section={item}
            onRegenerate={handleRegenerateSection}
            onSave={handleSaveSection}
            onMarkReviewed={handleMarkReviewed}
          />
        )}
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingBottom: 32,
          gap: 14,
        }}
        showsVerticalScrollIndicator={false}
      />
    </View>
  );
}
