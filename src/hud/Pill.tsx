import { Pressable, StyleSheet, Text } from 'react-native';
import { colors } from '@/theme';

interface Props {
  label: string;
  onPress: () => void;
  /** For toggles. Leave out for plain buttons. */
  selected?: boolean;
}

export function Pill({ label, onPress, selected }: Props) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={({ pressed }) => [styles.pill, selected && styles.selected, pressed && styles.pressed]}
    >
      <Text style={[styles.label, selected && styles.selectedLabel]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    minHeight: 44, justifyContent: 'center', paddingHorizontal: 14,
    borderRadius: 22, backgroundColor: colors.scrim, borderWidth: 1, borderColor: colors.border,
  },
  selected: { backgroundColor: colors.accent, borderColor: colors.accent },
  pressed: { opacity: 0.7 },
  label: { color: colors.text, fontSize: 14, fontWeight: '600' },
  selectedLabel: { color: colors.background },
});
