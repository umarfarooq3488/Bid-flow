/**
 * ProposalCard — Editable proposal section card with auto-save debounce.
 *
 * Features:
 * - Section ID badge + question text (2-line truncated, tap header to expand)
 * - Draft text in scrollable TextInput (multiline, editable)
 * - Word count footer
 * - Evidence chips (horizontal ScrollView)
 * - Footer: "Regenerate ↺" | "Reviewed ✓" toggle | "Edited" badge
 * - Auto-save: debounce 1500ms → calls onSave
 * - "Saving…" / "Saved ✓" micro-text in footer
 */

import React, { useState, useRef, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { Card } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { Colors } from '../../constants/colors';
import type { ProposalSection } from '../../lib/types';

interface ProposalCardProps {
  section: ProposalSection;
  onRegenerate: (sectionId: string) => Promise<void>;
  onSave: (sectionId: string, draft: string) => Promise<void>;
  onMarkReviewed: (sectionId: string) => void;
}

type SaveStatus = 'idle' | 'saving' | 'saved';

export function ProposalCard({
  section,
  onRegenerate,
  onSave,
  onMarkReviewed,
}: ProposalCardProps) {
  const [draft, setDraft] = useState(section.draft);
  const [questionExpanded, setQuestionExpanded] = useState(false);
  const [isReviewed, setIsReviewed] = useState(false);
  const [isEdited, setIsEdited] = useState(section.is_edited);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const [isRegenerating, setIsRegenerating] = useState(false);
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Word count
  const wordCount = draft.trim().split(/\s+/).filter(Boolean).length;

  // Auto-save with debounce
  const handleTextChange = useCallback(
    (text: string) => {
      setDraft(text);
      setIsEdited(true);
      setSaveStatus('idle');

      if (debounceTimer.current) {
        clearTimeout(debounceTimer.current);
      }

      debounceTimer.current = setTimeout(async () => {
        setSaveStatus('saving');
        try {
          await onSave(section.section_id, text);
          setSaveStatus('saved');
          setTimeout(() => setSaveStatus('idle'), 2000);
        } catch {
          setSaveStatus('idle');
        }
      }, 1500);
    },
    [onSave, section.section_id]
  );

  // Cleanup debounce timer on unmount
  useEffect(() => {
    return () => {
      if (debounceTimer.current) {
        clearTimeout(debounceTimer.current);
      }
    };
  }, []);

  const handleRegenerate = async () => {
    setIsRegenerating(true);
    try {
      await onRegenerate(section.section_id);
    } finally {
      setIsRegenerating(false);
    }
  };

  const handleReviewed = () => {
    setIsReviewed(!isReviewed);
    onMarkReviewed(section.section_id);
  };

  return (
    <Card
      style={
        isReviewed
          ? {
              borderLeftWidth: 4,
              borderLeftColor: Colors.success,
            }
          : undefined
      }
    >
      <View style={{ gap: 12 }}>
        {/* Header: Section ID + Question */}
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={() => setQuestionExpanded(!questionExpanded)}
        >
          <View style={{ gap: 6 }}>
            <Badge text={section.section_id} variant="info" />
            <Text
              style={{
                fontSize: 14,
                fontWeight: '600',
                color: Colors.textPrimary,
                lineHeight: 20,
              }}
              numberOfLines={questionExpanded ? undefined : 2}
            >
              {section.question}
            </Text>
          </View>
        </TouchableOpacity>

        {/* Draft TextInput */}
        <TextInput
          style={{
            backgroundColor: Colors.surface,
            borderRadius: 10,
            borderWidth: 1,
            borderColor: Colors.border,
            padding: 12,
            fontSize: 14,
            color: Colors.textPrimary,
            lineHeight: 20,
            minHeight: 120,
            maxHeight: 300,
            textAlignVertical: 'top',
          }}
          multiline
          value={draft}
          onChangeText={handleTextChange}
          placeholder="Draft response will appear here..."
          placeholderTextColor={Colors.textMuted}
        />

        {/* Word count + Save status */}
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <Text
            style={{
              fontSize: 11,
              color: Colors.textMuted,
              fontWeight: '500',
            }}
          >
            {wordCount} words
          </Text>
          {saveStatus === 'saving' && (
            <Text
              style={{
                fontSize: 11,
                color: Colors.accent,
                fontWeight: '600',
              }}
            >
              Saving…
            </Text>
          )}
          {saveStatus === 'saved' && (
            <Text
              style={{
                fontSize: 11,
                color: Colors.success,
                fontWeight: '600',
              }}
            >
              Saved ✓
            </Text>
          )}
        </View>

        {/* Evidence chips */}
        {section.evidence_used.length > 0 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ marginHorizontal: -4 }}
          >
            <View style={{ flexDirection: 'row', gap: 6, paddingHorizontal: 4 }}>
              {section.evidence_used.map((doc) => (
                <View
                  key={doc}
                  style={{
                    backgroundColor: `${Colors.textMuted}20`,
                    paddingHorizontal: 10,
                    paddingVertical: 5,
                    borderRadius: 14,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 11,
                      color: Colors.textSecondary,
                      fontWeight: '500',
                    }}
                  >
                    📎 {doc}
                  </Text>
                </View>
              ))}
            </View>
          </ScrollView>
        )}

        {/* Footer actions */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderTopWidth: 1,
            borderTopColor: Colors.border,
            paddingTop: 10,
          }}
        >
          <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
            {/* Regenerate */}
            <TouchableOpacity
              onPress={handleRegenerate}
              disabled={isRegenerating}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
              }}
            >
              {isRegenerating ? (
                <ActivityIndicator size="small" color={Colors.primaryLight} />
              ) : (
                <Text style={{ fontSize: 16 }}>↺</Text>
              )}
              <Text
                style={{
                  fontSize: 13,
                  color: Colors.primaryLight,
                  fontWeight: '600',
                }}
              >
                Regenerate
              </Text>
            </TouchableOpacity>

            {/* Reviewed toggle */}
            <TouchableOpacity
              onPress={handleReviewed}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                backgroundColor: isReviewed
                  ? `${Colors.success}15`
                  : 'transparent',
                paddingHorizontal: 10,
                paddingVertical: 5,
                borderRadius: 8,
              }}
            >
              <Text style={{ fontSize: 14 }}>✓</Text>
              <Text
                style={{
                  fontSize: 13,
                  color: isReviewed
                    ? Colors.success
                    : Colors.textSecondary,
                  fontWeight: '600',
                }}
              >
                Reviewed
              </Text>
            </TouchableOpacity>
          </View>

          {/* Edited badge */}
          {isEdited && <Badge text="Edited" variant="partial" />}
        </View>
      </View>
    </Card>
  );
}
