/**
 * Capability Library Tab
 *
 * - List of uploaded capability documents
 * - "Add Document" button
 * - Delete confirmation bottom sheet
 * - Empty state
 */

import React, { useState, useCallback, useEffect, useRef } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as DocumentPicker from 'expo-document-picker';
import BottomSheet, { BottomSheetView } from '@gorhom/bottom-sheet';
import {
  getCapabilityDocuments,
  uploadCapabilityDocument,
  deleteCapabilityDocument,
} from '../../lib/api';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { EmptyState } from '../../components/layout/EmptyState';
import { Spinner } from '../../components/ui/Spinner';
import { Colors } from '../../constants/colors';
import type { CapabilityDocument } from '../../lib/types';

export default function LibraryScreen() {
  const insets = useSafeAreaInsets();
  const [documents, setDocuments] = useState<CapabilityDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<CapabilityDocument | null>(
    null
  );
  const [deleting, setDeleting] = useState(false);
  const deleteSheetRef = useRef<BottomSheet>(null);

  const fetchDocuments = useCallback(async () => {
    try {
      const response = await getCapabilityDocuments();
      if (response.success) {
        setDocuments(response.data);
      }
    } catch {
      // Error handled silently
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDocuments();
  }, [fetchDocuments]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchDocuments();
    setRefreshing(false);
  }, [fetchDocuments]);

  const handlePickAndUpload = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: [
          'application/pdf',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        ],
        copyToCacheDirectory: true,
      });

      if (!result.canceled && result.assets[0]) {
        const asset = result.assets[0];
        setUploading(true);

        const response = await uploadCapabilityDocument(
          asset.uri,
          asset.name,
          asset.mimeType || 'application/pdf'
        );

        if (response.success) {
          await fetchDocuments();
        }
      }
    } catch {
      Alert.alert('Upload Failed', 'Could not upload the document. Please try again.');
    } finally {
      setUploading(false);
    }
  };

  const handleDeletePress = (doc: CapabilityDocument) => {
    setDeleteTarget(doc);
    deleteSheetRef.current?.expand();
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;

    setDeleting(true);
    try {
      await deleteCapabilityDocument(deleteTarget.id);
      setDocuments((prev) =>
        prev.filter((d) => d.id !== deleteTarget.id)
      );
      deleteSheetRef.current?.close();
      setDeleteTarget(null);
    } catch {
      Alert.alert('Delete Failed', 'Could not delete the document.');
    } finally {
      setDeleting(false);
    }
  };

  const formatDate = (dateStr: string): string => {
    const date = new Date(dateStr);
    const months = [
      'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
      'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
    ];
    return `${date.getDate()} ${months[date.getMonth()]} ${date.getFullYear()}`;
  };

  if (loading) {
    return <Spinner fullScreen message="Loading library..." />;
  }

  return (
    <View style={{ flex: 1, backgroundColor: Colors.surface }}>
      {/* Header */}
      <View
        style={{
          paddingTop: insets.top + 16,
          paddingHorizontal: 20,
          paddingBottom: 12,
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <View>
          <Text
            style={{
              fontSize: 26,
              fontWeight: '800',
              color: Colors.textPrimary,
            }}
          >
            Capability Library
          </Text>
          <Text
            style={{
              fontSize: 13,
              color: Colors.textSecondary,
              marginTop: 2,
            }}
          >
            {documents.length} document{documents.length !== 1 ? 's' : ''}
          </Text>
        </View>

        <Button
          title="Add"
          onPress={handlePickAndUpload}
          loading={uploading}
          size="sm"
          icon={<Text style={{ fontSize: 14, color: '#FFFFFF' }}>+</Text>}
        />
      </View>

      {/* Document List */}
      {documents.length === 0 ? (
        <EmptyState
          icon="📚"
          title="No Documents Yet"
          message="Add your first capability document — past projects, certifications, case studies."
          actionLabel="Add Document"
          onAction={handlePickAndUpload}
        />
      ) : (
        <FlatList
          data={documents}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{
            paddingHorizontal: 20,
            paddingBottom: 32,
            gap: 10,
          }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={Colors.primary}
            />
          }
          renderItem={({ item }) => (
            <Card>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 12,
                }}
              >
                <View
                  style={{
                    width: 42,
                    height: 42,
                    borderRadius: 12,
                    backgroundColor: `${Colors.primary}10`,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Text style={{ fontSize: 20 }}>📎</Text>
                </View>

                <View style={{ flex: 1, gap: 4 }}>
                  <Text
                    style={{
                      fontSize: 14,
                      fontWeight: '600',
                      color: Colors.textPrimary,
                    }}
                    numberOfLines={1}
                  >
                    {item.filename}
                  </Text>
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 8,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 12,
                        color: Colors.textMuted,
                      }}
                    >
                      {formatDate(item.upload_date)}
                    </Text>
                    {item.domain && (
                      <Badge text={item.domain} variant="info" />
                    )}
                  </View>
                </View>

                <TouchableOpacity
                  onPress={() => handleDeletePress(item)}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 8,
                    backgroundColor: `${Colors.danger}10`,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Text style={{ fontSize: 14 }}>🗑️</Text>
                </TouchableOpacity>
              </View>
            </Card>
          )}
          showsVerticalScrollIndicator={false}
        />
      )}

      {/* Delete Confirmation Bottom Sheet */}
      <BottomSheet
        ref={deleteSheetRef}
        index={-1}
        snapPoints={['30%']}
        enablePanDownToClose
        backgroundStyle={{
          backgroundColor: Colors.card,
          borderRadius: 24,
        }}
        handleIndicatorStyle={{
          backgroundColor: Colors.border,
          width: 40,
        }}
      >
        <BottomSheetView style={{ padding: 24, gap: 16 }}>
          <Text
            style={{
              fontSize: 18,
              fontWeight: '700',
              color: Colors.textPrimary,
            }}
          >
            Delete Document?
          </Text>
          <Text
            style={{
              fontSize: 14,
              color: Colors.textSecondary,
              lineHeight: 20,
            }}
          >
            Are you sure you want to delete &quot;{deleteTarget?.filename}&quot;?
            This action cannot be undone.
          </Text>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Button
                title="Cancel"
                variant="outline"
                onPress={() => {
                  deleteSheetRef.current?.close();
                  setDeleteTarget(null);
                }}
                fullWidth
              />
            </View>
            <View style={{ flex: 1 }}>
              <Button
                title="Delete"
                variant="danger"
                onPress={handleDeleteConfirm}
                loading={deleting}
                fullWidth
              />
            </View>
          </View>
        </BottomSheetView>
      </BottomSheet>
    </View>
  );
}
