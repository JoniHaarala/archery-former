import { useLocalSearchParams, useRouter } from 'expo-router';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { useCameraPermission } from 'react-native-vision-camera';
import { Pill } from '@/hud/Pill';
import { SessionScreen } from '@/session/SessionScreen';
import { findTemplate } from '@/templates';
import { colors } from '@/theme';

export default function SessionRoute() {
  const router = useRouter();
  const { templateId } = useLocalSearchParams<{ templateId: string }>();
  const { hasPermission, canRequestPermission, requestPermission } = useCameraPermission();
  const template = findTemplate(templateId);
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  if (template && hasPermission) return <SessionScreen template={template} onClose={close} />;
  return (
    <View style={styles.screen}>
      <Text style={styles.text}>
        {template
          ? 'The camera is needed to see your posture. Video is analysed on this phone and never leaves it.'
          : 'This drill doesn’t exist.'}
      </Text>
      {template && (
        <Pill
          label={canRequestPermission ? 'Allow camera' : 'Open settings'}
          selected
          onPress={() => void (canRequestPermission ? requestPermission() : Linking.openSettings())}
        />
      )}
      <Pill label="Back" onPress={close} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 32 },
  text: { color: colors.text, fontSize: 17, lineHeight: 24, textAlign: 'center' },
});
