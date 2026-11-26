import { useRef, useState } from 'react';
import {
  ActivityIndicator, KeyboardAvoidingView, Linking, Modal, Platform,
  Pressable, ScrollView, Text, TextInput, View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { colors as c } from '@/constants/theme';
import { OCR_LIMITS } from '@/utils/ocrCandidates.mjs';
import { recognizeMemo } from '@/services/ocr/recognizeMemo';
import { styles } from './styles';

async function removeTemporaryImage(uri) {
  if (!uri?.startsWith('file://') || !FileSystem.cacheDirectory) return;
  if (!uri.startsWith(FileSystem.cacheDirectory)) return;
  await FileSystem.deleteAsync(uri, { idempotent: true });
}

export default function MemoImportModal({ onClose, onSave }) {
  const [step, setStep] = useState('select');
  const [detector, setDetector] = useState('korean');
  const [rows, setRows] = useState([]);
  const [elapsedMs, setElapsedMs] = useState(null);
  const [error, setError] = useState('');
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);

  const selectedRows = rows.filter((row) => row.selected && row.title.trim());
  const lockUI = busy || step === 'processing';
  const close = () => { if (!lockUI) onClose(); };

  const scan = async (source) => {
    if (inFlight.current) return;

    let stage = '사진 선택';

    inFlight.current = true;
    setBusy(true);
    setError('');
    setPermissionDenied(false);

    let imageUri;
    try {
      if (source === 'camera') {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) {
          setPermissionDenied(true);
          setError('카메라 권한이 거부되었습니다. 설정에서 카메라 접근을 허용하거나 사진을 선택해 주세요.');
          return;
        }
      }
      const options = { mediaTypes: ['images'], allowsEditing: false, quality: 1, base64: false, exif: false };
      const result = source === 'camera'
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);
      if (result.canceled || !result.assets?.[0]?.uri) return;
      imageUri = result.assets[0].uri;
      setStep('processing');
      stage = 'OCR 실행';
      const recognition = await recognizeMemo(imageUri, detector);
      setElapsedMs(recognition.elapsedMs);
      if (recognition.candidates.length === 0) {
        setStep('select');
        setError('할 일 문장을 찾지 못했습니다. 글씨가 선명한 사진으로 다시 촬영해 주세요.');
        return;
      }
      setRows(recognition.candidates.map((title, index) => ({
        id: `candidate-${index}`, title, selected: true,
      })));
      setStep('review');
    } catch (err) {
      setStep('select');
      setError(`[${stage}] ${err?.message || '알 수 없는 오류'}`);
    } finally {
      if (imageUri) {
        try {
          await removeTemporaryImage(imageUri);
        } catch (_) {
          setError((previous) => [previous, '임시 이미지 캐시 삭제에 실패했습니다. 앱 캐시를 확인해 주세요.'].filter(Boolean).join('\n'));
        }
      }
      setBusy(false);
      inFlight.current = false;
    }
  };

  const updateRow = (id, change) => {
    setRows((current) => current.map((row) => row.id === id ? { ...row, ...change } : row));
    if (error) setError('');
  };

  const save = async () => {
    if (inFlight.current) return;
    if (selectedRows.length === 0) { setError('저장할 항목을 한 개 이상 선택해 주세요.'); return; }
    inFlight.current = true;
    setBusy(true);
    setError('');
    try {
      await onSave(selectedRows.map((row) => row.title.trim()));
      onClose();
    } catch (err) {
      setError(err?.message || '선택한 항목을 저장하지 못했습니다.');
    } finally {
      setBusy(false);
      inFlight.current = false;
    }
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={close}>
      <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <Pressable style={styles.backdrop} onPress={close} accessibilityLabel="가져오기 창 닫기" />
        <View style={styles.card}>
          <View style={styles.header}>
            <View style={styles.headerCopy}>
              <Text style={styles.eyebrow}>ON-DEVICE OCR</Text>
              <Text style={styles.heading}>종이 메모 가져오기</Text>
              <Text style={styles.description}>인식된 내용을 검토한 뒤 필요한 항목만 추가하세요.</Text>
            </View>
            <Pressable disabled={lockUI} onPress={close} accessibilityRole="button" accessibilityLabel="닫기">
              <Text style={styles.closeText}>✕</Text>
            </Pressable>
          </View>

          {step === 'select' && (
            <View>
              <View style={styles.privacyBox}>
                <Text style={styles.privacyTitle}>사진은 서버로 전송하거나 보관하지 않아요.</Text>
                <Text style={styles.privacyText}>기기에서 텍스트를 인식한 뒤 임시 사진을 삭제합니다. 저장 시에는 선택한 할 일 텍스트만 SQLite에 기록됩니다.</Text>
              </View>
              <Text style={styles.label}>메모 언어</Text>
              <View style={styles.languageRow}>
                <Pressable style={[styles.languageButton, detector === 'korean' && styles.languageSelected]} onPress={() => setDetector('korean')}>
                  <Text style={[styles.languageText, detector === 'korean' && styles.languageSelectedText]}>한국어</Text>
                </Pressable>
                <Pressable style={[styles.languageButton, detector === 'latin' && styles.languageSelected]} onPress={() => setDetector('latin')}>
                  <Text style={[styles.languageText, detector === 'latin' && styles.languageSelectedText]}>영어</Text>
                </Pressable>
              </View>
              <Pressable style={[styles.actionButton, styles.primary]} disabled={busy} onPress={() => { void scan('camera'); }}>
                <Text style={styles.primaryText}>카메라로 촬영하기</Text>
              </Pressable>
              <Pressable style={[styles.actionButton, styles.secondary]} disabled={busy} onPress={() => { void scan('library'); }}>
                <Text style={styles.secondaryText}>앨범에서 사진 선택</Text>
              </Pressable>
              {permissionDenied && (
                <Pressable onPress={() => { void Linking.openSettings(); }} style={styles.permissionAction}>
                  <Text style={styles.permissionActionText}>기기 설정에서 권한 변경</Text>
                </Pressable>
              )}
              <Text style={styles.hint}>예: □ 교재 1장 읽기 / □ 보고서 작성 / □ 책상 정리</Text>
            </View>
          )}

          {step === 'processing' && (
            <View style={styles.processing}>
              <ActivityIndicator size="large" color={c.primary} />
              <Text style={styles.processingTitle}>사진 속 글자를 읽는 중...</Text>
              <Text style={styles.hint}>기기에 포함된 ML Kit 모델로 인식합니다.</Text>
            </View>
          )}

          {step === 'review' && (
            <>
              <View style={styles.reviewTop}>
                <Text style={styles.reviewTitle}>검토할 항목 {rows.length}개</Text>
                <Text style={styles.time}>인식 시간 {elapsedMs} ms</Text>
              </View>
              <View style={styles.reviewActions}>
                <Pressable onPress={() => setRows((prev) => prev.map((row) => ({ ...row, selected: true })))}>
                  <Text style={styles.actionLink}>전체 선택</Text>
                </Pressable>
                <Pressable onPress={() => setRows((prev) => prev.map((row) => ({ ...row, selected: false })))}>
                  <Text style={styles.actionLink}>전체 해제</Text>
                </Pressable>
                <Pressable onPress={() => { setStep('select'); setRows([]); setError(''); }}>
                  <Text style={styles.actionLink}>다시 촬영</Text>
                </Pressable>
              </View>
              <ScrollView keyboardShouldPersistTaps="handled" style={styles.list} contentContainerStyle={styles.listContent}>
                {rows.map((row, index) => (
                  <View key={row.id} style={styles.row}>
                    <Pressable
                      accessibilityRole="checkbox" accessibilityState={{ checked: row.selected }}
                      accessibilityLabel={`${index + 1}번 항목 선택`}
                      style={[styles.checkbox, row.selected && styles.checkboxSelected]}
                      onPress={() => updateRow(row.id, { selected: !row.selected })}
                    >
                      {row.selected && <Text style={styles.checkMark}>✓</Text>}
                    </Pressable>
                    <TextInput
                      style={styles.input}
                      value={row.title}
                      onChangeText={(title) => updateRow(row.id, { title })}
                      maxLength={OCR_LIMITS.maxTitleLength}
                      placeholder="항목을 수정해 주세요"
                      placeholderTextColor={c.muted}
                      accessibilityLabel={`${index + 1}번 할 일 제목 수정`}
                    />
                  </View>
                ))}
              </ScrollView>
              <View style={styles.footer}>
                <Pressable style={[styles.actionButton, styles.secondary, styles.footerCancel]} onPress={close} disabled={busy}>
                  <Text style={styles.secondaryText}>취소</Text>
                </Pressable>
                <Pressable style={[styles.actionButton, styles.primary, styles.footerSave]} onPress={() => { void save(); }} disabled={busy || selectedRows.length === 0}>
                  <Text style={styles.primaryText}>{busy ? '저장 중...' : `선택한 ${selectedRows.length}개 저장`}</Text>
                </Pressable>
              </View>
            </>
          )}
          {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
