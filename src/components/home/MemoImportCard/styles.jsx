import { StyleSheet } from 'react-native';
import { colors as c } from '@/constants/theme';

export const styles = StyleSheet.create({
  card: {
    marginTop: 20, marginBottom: 16, padding: 16,
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: c.surface, borderColor: '#DAD7FF', borderWidth: 1,
    borderRadius: 18,
  },
  iconBox: {
    width: 46, height: 46, borderRadius: 13,
    alignItems: 'center', justifyContent: 'center', backgroundColor: c.primarySoft,
  },
  icon: { color: c.primary, fontSize: 25, fontWeight: '800' },
  copy: { flex: 1 },
  eyebrow: { fontSize: 9, fontWeight: '900', color: c.primary, letterSpacing: 1.4 },
  title: { fontSize: 15, fontWeight: '900', color: c.ink, marginTop: 4 },
  subtitle: { fontSize: 11, color: c.muted, marginTop: 4, lineHeight: 17 },
  chevron: { color: c.primary, fontSize: 26, fontWeight: '600' },
});
