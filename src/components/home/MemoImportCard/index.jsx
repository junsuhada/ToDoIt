import { Pressable, Text, View } from 'react-native';
import { styles } from './styles';

export default function MemoImportCard({ onImport }) {
  return (
    <Pressable
      onPress={onImport}
      accessibilityRole="button"
      accessibilityLabel="종이 메모 사진에서 할 일 가져오기"
      style={styles.card}
    >
      <View style={styles.iconBox}>
        <Text style={styles.icon}>▤</Text>
      </View>
      <View style={styles.copy}>
        <Text style={styles.eyebrow}>ON-DEVICE AI</Text>
        <Text style={styles.title}>종이 메모 가져오기</Text>
        <Text style={styles.subtitle}>사진에서 할 일을 읽고, 확인한 항목만 저장해요.</Text>
      </View>
      <Text style={styles.chevron}>›</Text>
    </Pressable>
  );
}
