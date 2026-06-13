/**
 * Tenders List Tab
 *
 * - SearchBar at top (client-side filter)
 * - FlatList of TenderCard components
 * - FAB bottom-right: opens upload bottom sheet
 * - Pull-to-refresh
 * - Upload sheet with file picker + progress bar
 */

import React, { useState, useCallback, useMemo, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  Animated,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import BottomSheet, { BottomSheetView } from '@gorhom/bottom-sheet';
import { useTenders } from '../../hooks/useTender';
import { uploadTenderDocument } from '../../lib/api';
import { TenderCard } from '../../components/tender/TenderCard';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/layout/EmptyState';
import { Spinner } from '../../components/ui/Spinner';
import { Colors } from '../../constants/colors';

export default function TendersScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { tenders, loading, refetch } = useTenders();
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Upload state
  const [selectedFile, setSelectedFile] = useState<{
    uri: string;
    name: string;
    mimeType: string;
  } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress] = useState(new Animated.Value(0));
  const bottomSheetRef = useRef<BottomSheet>(null);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  }, [refetch]);

  // Client-side search filter (AC-MOB-09)
  const filteredTenders = useMemo(() => {
    if (!searchQuery.trim()) return tenders;
    const query = searchQuery.toLowerCase();
    return tenders.filter(
      (t) =>
        t.title.toLowerCase().includes(query) ||
        t.domain.toLowerCase().includes(query) ||
        t.issuing_org.toLowerCase().includes(query)
    );
  }, [tenders, searchQuery]);

  const handlePickDocument = async () => {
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
        setSelectedFile({
          uri: asset.uri,
          name: asset.name,
          mimeType: asset.mimeType || 'application/pdf',
        });
      }
    } catch {
      // User cancelled
    }
  };

  const handleUpload = async () => {
    if (!selectedFile) return;

    setUploading(true);

    // Simulate progress animation
    Animated.timing(uploadProgress, {
      toValue: 0.9,
      duration: 8000,
      useNativeDriver: false,
    }).start();

    try {
      const response = await uploadTenderDocument(
        selectedFile.uri,
        selectedFile.name,
        selectedFile.mimeType
      );

      // Complete progress bar
      Animated.timing(uploadProgress, {
        toValue: 1,
        duration: 300,
        useNativeDriver: false,
      }).start();

      if (response.success) {
        bottomSheetRef.current?.close();
        setSelectedFile(null);
        uploadProgress.setValue(0);
        // Navigate to new tender detail (AC-MOB-07)
        router.push(`/tender/${response.data.tender_id}`);
      }
    } catch {
      uploadProgress.setValue(0);
    } finally {
      setUploading(false);
    }
  };

  const progressWidth = uploadProgress.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
  });

  if (loading && !refreshing) {
    return <Spinner fullScreen message="Loading tenders..." />;
  }

  return (
    <View style={{ flex: 1, backgroundColor: Colors.surface }}>
      {/* Header + Search */}
      <View
        style={{
          paddingTop: insets.top + 16,
          paddingHorizontal: 20,
          paddingBottom: 12,
          backgroundColor: Colors.surface,
        }}
      >
        <Text
          style={{
            fontSize: 26,
            fontWeight: '800',
            color: Colors.textPrimary,
            marginBottom: 14,
          }}
        >
          Tenders
        </Text>
        <TextInput
          style={{
            backgroundColor: Colors.card,
            borderWidth: 1,
            borderColor: Colors.border,
            borderRadius: 12,
            padding: 12,
            paddingLeft: 40,
            fontSize: 14,
            color: Colors.textPrimary,
          }}
          placeholder="Search tenders..."
          placeholderTextColor={Colors.textMuted}
          value={searchQuery}
          onChangeText={setSearchQuery}
        />
        <Text
          style={{
            position: 'absolute',
            bottom: 24,
            left: 34,
            fontSize: 16,
          }}
        >
          🔍
        </Text>
      </View>

      {/* Tender List */}
      {filteredTenders.length === 0 ? (
        <EmptyState
          icon="📄"
          title="No Tenders Found"
          message={
            searchQuery
              ? 'No tenders match your search. Try a different query.'
              : 'Upload your first tender document to get started.'
          }
          actionLabel={searchQuery ? undefined : 'Upload Tender'}
          onAction={
            searchQuery
              ? undefined
              : () => bottomSheetRef.current?.expand()
          }
        />
      ) : (
        <FlatList
          data={filteredTenders}
          keyExtractor={(item) => item.tender_id}
          renderItem={({ item }) => <TenderCard tender={item} />}
          contentContainerStyle={{
            paddingHorizontal: 20,
            paddingBottom: 100,
            gap: 10,
          }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={Colors.primary}
            />
          }
          showsVerticalScrollIndicator={false}
        />
      )}

      {/* FAB */}
      <TouchableOpacity
        activeOpacity={0.8}
        onPress={() => bottomSheetRef.current?.expand()}
        style={{
          position: 'absolute',
          right: 20,
          bottom: 20,
          width: 56,
          height: 56,
          borderRadius: 16,
          backgroundColor: Colors.primary,
          alignItems: 'center',
          justifyContent: 'center',
          shadowColor: Colors.primary,
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: 0.3,
          shadowRadius: 12,
          elevation: 8,
        }}
      >
        <Text style={{ fontSize: 28, color: '#FFFFFF' }}>+</Text>
      </TouchableOpacity>

      {/* Upload Bottom Sheet */}
      <BottomSheet
        ref={bottomSheetRef}
        index={-1}
        snapPoints={['45%']}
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
        <BottomSheetView
          style={{
            padding: 24,
            gap: 20,
          }}
        >
          <Text
            style={{
              fontSize: 20,
              fontWeight: '700',
              color: Colors.textPrimary,
            }}
          >
            Upload Tender Document
          </Text>

          {/* File picker button */}
          <TouchableOpacity
            onPress={handlePickDocument}
            activeOpacity={0.7}
            style={{
              borderWidth: 2,
              borderColor: Colors.border,
              borderStyle: 'dashed',
              borderRadius: 14,
              padding: 24,
              alignItems: 'center',
              gap: 8,
            }}
          >
            <Text style={{ fontSize: 32 }}>📎</Text>
            <Text
              style={{
                fontSize: 14,
                fontWeight: '600',
                color: Colors.textPrimary,
              }}
            >
              Select PDF or DOCX file
            </Text>
            <Text
              style={{
                fontSize: 12,
                color: Colors.textMuted,
              }}
            >
              Tap to browse
            </Text>
          </TouchableOpacity>

          {/* Selected file preview */}
          {selectedFile && (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                backgroundColor: `${Colors.primary}10`,
                borderRadius: 10,
                padding: 12,
                gap: 10,
              }}
            >
              <Text style={{ fontSize: 16 }}>📄</Text>
              <Text
                style={{
                  fontSize: 13,
                  color: Colors.textPrimary,
                  fontWeight: '500',
                  flex: 1,
                }}
                numberOfLines={1}
              >
                {selectedFile.name}
              </Text>
              <TouchableOpacity onPress={() => setSelectedFile(null)}>
                <Text style={{ fontSize: 14, color: Colors.textMuted }}>✕</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Progress bar */}
          {uploading && (
            <View style={{ gap: 8 }}>
              <View
                style={{
                  height: 6,
                  backgroundColor: `${Colors.primary}20`,
                  borderRadius: 3,
                  overflow: 'hidden',
                }}
              >
                <Animated.View
                  style={{
                    height: '100%',
                    width: progressWidth,
                    backgroundColor: Colors.primary,
                    borderRadius: 3,
                  }}
                />
              </View>
              <Text
                style={{
                  fontSize: 12,
                  color: Colors.textSecondary,
                  fontWeight: '500',
                  textAlign: 'center',
                }}
              >
                Extracting requirements…
              </Text>
            </View>
          )}

          {/* Upload button */}
          <Button
            title="Upload & Extract"
            onPress={handleUpload}
            loading={uploading}
            disabled={!selectedFile}
            fullWidth
            size="lg"
          />
        </BottomSheetView>
      </BottomSheet>
    </View>
  );
}
