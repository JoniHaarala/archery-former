import { StyleSheet, Text, View } from 'react-native';
import type { CompiledTemplate } from '@/core/compileTemplate';
import type { FramingHint } from '@/core/session';
import { Status } from '@/core/types';
import type { HudSnapshot } from '@/session/engine';
import { colors, statusColors } from '@/theme';

const HINTS: Record<FramingHint, string> = {
  step_into_view: 'Step into view',
  move_back: 'Take a step back',
  move_closer: 'Come a little closer',
  line_up: 'Move into the outline',
  hold_still: 'Hold still…',
};

/** Phase progress, live angles, alignment and the current correction. */
export function SessionHud({ template, hud }: { template: CompiledTemplate; hud: HudSnapshot | null }) {
  if (!hud || hud.stage === 'framing') {
    return (
      <View style={styles.panel} accessibilityLiveRegion="polite">
        <Text style={styles.title}>Align your body within the outline</Text>
        <Text style={styles.cue}>{hud ? HINTS[hud.hint] : 'Starting camera…'}</Text>
      </View>
    );
  }

  const phase = template.phases[hud.phase];
  const overall =
    hud.alignment < 0 ? Status.Unknown
    : hud.alignment >= 90 ? Status.Green
    : hud.alignment >= 60 ? Status.Amber
    : Status.Red;

  return (
    <View style={styles.panel}>
      <View style={styles.phases}>
        {template.phases.map((p, i) => (
          <View key={p.id} style={styles.phaseTrack}>
            <View
              style={[
                styles.phaseFill,
                { width: `${100 * (i < hud.phase ? 1 : i === hud.phase ? hud.hold : 0)}%` },
              ]}
            />
          </View>
        ))}
      </View>

      <View style={styles.row}>
        <View style={styles.flex}>
          <Text style={styles.title}>{phase.label}</Text>
          <Text
            style={[styles.cue, { color: statusColors[hud.cue?.status ?? Status.Green] }]}
            numberOfLines={2}
            accessibilityLiveRegion="polite"
          >
            {hud.cue
              ? hud.cue.text
              : hud.alignment < 0 ? 'Can’t see you clearly' : 'Good. Hold it.'}
          </Text>
        </View>
        <Text style={[styles.alignment, { color: statusColors[overall] }]}>
          {hud.alignment < 0 ? '–' : `${hud.alignment}%`}
        </Text>
      </View>

      <View style={styles.readouts}>
        {phase.constraints.map((c, i) => {
          const r = hud.readouts[i];
          return (
            <View key={c.id} style={styles.readout}>
              <View style={[styles.dot, { backgroundColor: statusColors[r.status] }]} />
              <Text style={styles.readoutLabel}>{c.label}</Text>
              <Text style={styles.readoutValue}>{r.value === null ? '–' : `${r.value}°`}</Text>
            </View>
          );
        })}
      </View>

      <Text style={styles.stats}>
        {`Reps ${hud.reps}   Faults ${hud.faults}   ${hud.fps} FPS`}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { backgroundColor: colors.scrim, borderRadius: 20, padding: 16, gap: 10 },
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { color: colors.muted, fontSize: 14, fontWeight: '600' },
  cue: { color: colors.text, fontSize: 20, fontWeight: '700', marginTop: 2 },
  alignment: { fontSize: 38, fontWeight: '800', fontVariant: ['tabular-nums'] },
  phases: { flexDirection: 'row', gap: 6 },
  phaseTrack: { flex: 1, height: 5, borderRadius: 3, backgroundColor: colors.border, overflow: 'hidden' },
  phaseFill: { height: '100%', backgroundColor: statusColors[Status.Green] },
  readouts: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 4 },
  readout: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  readoutLabel: { color: colors.muted, fontSize: 12 },
  readoutValue: { color: colors.text, fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },
  stats: { color: colors.muted, fontSize: 11, fontVariant: ['tabular-nums'] },
});
