import { Link } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { CameraViewAngle } from '@/core/types';
import { Pill } from '@/hud/Pill';
import { useSettings } from '@/settings/SettingsContext';
import { TEMPLATES } from '@/templates';
import { colors } from '@/theme';

const CAMERA_VIEWS: Record<CameraViewAngle, string> = {
  front: 'Face the camera',
  side: 'Side on to the camera',
  three_quarter: 'Three-quarter view',
  rear: 'Back to the camera',
};

export default function LibraryScreen() {
  const insets = useSafeAreaInsets();
  const { settings, update } = useSettings();
  return (
    <ScrollView
      contentContainerStyle={[
        styles.content, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 },
      ]}
    >
      <Text style={styles.heading}>Archery Former</Text>

      {TEMPLATES.map((t) => (
        <Link key={t.id} href={{ pathname: '/session/[templateId]', params: { templateId: t.id } }} asChild>
          <Pressable style={styles.card} accessibilityRole="button">
            <Text style={styles.sport}>{t.sport}</Text>
            <Text style={styles.name}>{t.name}</Text>
            <Text style={styles.detail}>
              {CAMERA_VIEWS[t.cameraView]} · {t.phases.map((p) => p.label).join(' → ')}
            </Text>
          </Pressable>
        </Link>
      ))}

      <Text style={styles.section}>Dominant side</Text>
      <View style={styles.row}>
        <Pill label="Right" selected={!settings.leftSided} onPress={() => update({ leftSided: false })} />
        <Pill label="Left" selected={settings.leftSided} onPress={() => update({ leftSided: true })} />
      </View>
      <Text style={styles.detail}>
        Left flips one-sided drills: left-handed archery, or your left side to the camera.
      </Text>

      <Text style={styles.section}>Tracking model</Text>
      <View style={styles.row}>
        <Pill label="Fast" selected={settings.model === 'lite'} onPress={() => update({ model: 'lite' })} />
        <Pill label="Accurate" selected={settings.model === 'full'} onPress={() => update({ model: 'full' })} />
      </View>
      <Text style={styles.detail}>Accurate is steadier but lowers the frame rate on older phones.</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, gap: 12 },
  heading: { color: colors.text, fontSize: 32, fontWeight: '800', marginBottom: 8 },
  card: {
    backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1,
    borderRadius: 18, padding: 18, gap: 4,
  },
  sport: { color: colors.accent, fontSize: 13, fontWeight: '700' },
  name: { color: colors.text, fontSize: 19, fontWeight: '700' },
  detail: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  section: { color: colors.text, fontSize: 17, fontWeight: '700', marginTop: 16 },
  row: { flexDirection: 'row', gap: 8 },
});
