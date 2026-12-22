import { Canvas, DashPathEffect, Group, Path, usePathValue } from '@shopify/react-native-skia';
import { StyleSheet } from 'react-native';
import { useDerivedValue, type SharedValue } from 'react-native-reanimated';
import { addBody, addBones, addJoints } from '@/core/silhouette';
import { Status } from '@/core/types';
import type { Scene } from '@/session/engine';
import { colors, statusColors } from '@/theme';

interface Props {
  scene: SharedValue<Scene | null>;
  minVisibility: number;
}

/** Drawn in this order, so problems end up on top. */
const STATUSES = [Status.Unknown, Status.Green, Status.Amber, Status.Red];

/** The AR layer. It only reads the scene, and never re-renders React while tracking. */
export function PoseOverlay({ scene, minVisibility }: Props) {
  return (
    <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
      <LiveSilhouette scene={scene} minVisibility={minVisibility} />
      <Ghost scene={scene} />
      {STATUSES.map((status) => (
        <Skeleton key={status} scene={scene} minVisibility={minVisibility} status={status} />
      ))}
      <Correction scene={scene} />
    </Canvas>
  );
}

function LiveSilhouette({ scene, minVisibility }: Props) {
  const path = usePathValue((p) => {
    'worklet';
    const s = scene.get();
    if (s?.body) addBody(p, s.body, s.torso, minVisibility);
  });
  return <Path path={path} color={colors.accent} opacity={0.16} />;
}

function Ghost({ scene }: Pick<Props, 'scene'>) {
  const path = usePathValue((p) => {
    'worklet';
    const s = scene.get();
    if (s?.ghost) addBody(p, s.ghost, s.torso, 0.5);
  });
  const color = useDerivedValue(() =>
    scene.get()?.aligned ? statusColors[Status.Green] : '#FFFFFF',
  );
  const fillOpacity = useDerivedValue(() => (scene.get()?.framing ? 0.14 : 0.07));
  return (
    <>
      <Path path={path} color={color} opacity={fillOpacity} />
      {/* Stroke every limb, then erase the inside: what is left is one clean outline. */}
      <Group layer opacity={0.85}>
        <Path path={path} color={color} style="stroke" strokeWidth={5} strokeJoin="round" />
        <Path path={path} color="black" blendMode="clear" />
      </Group>
    </>
  );
}

function Skeleton({ scene, minVisibility, status }: Props & { status: Status }) {
  const bones = usePathValue((p) => {
    'worklet';
    const s = scene.get();
    if (s?.body) addBones(p, s.body, s.bones, status, minVisibility);
  });
  const joints = usePathValue((p) => {
    'worklet';
    const s = scene.get();
    if (s?.body) addJoints(p, s.body, s.joints, status, minVisibility, 6);
  });
  const judged = status !== Status.Unknown;
  return (
    <>
      <Path
        path={bones}
        color={statusColors[status]}
        opacity={judged ? 0.95 : 0.45}
        style="stroke"
        strokeWidth={judged ? 6 : 3}
        strokeCap="round"
      />
      <Path path={joints} color={statusColors[status]} opacity={judged ? 1 : 0.6} />
      <Path path={joints} color={colors.background} opacity={0.6} style="stroke" strokeWidth={1.5} />
    </>
  );
}

/** A dashed line and target dot from the joint to where the ghost has it. */
function Correction({ scene }: Pick<Props, 'scene'>) {
  const line = usePathValue((p) => {
    'worklet';
    const c = scene.get()?.correction;
    if (!c) return;
    p.moveTo(c.from.x, c.from.y);
    p.lineTo(c.to.x, c.to.y);
  });
  const target = usePathValue((p) => {
    'worklet';
    const c = scene.get()?.correction;
    if (c) p.addCircle(c.to.x, c.to.y, 7);
  });
  return (
    <Group color="#FFFFFF" opacity={0.9}>
      <Path path={line} style="stroke" strokeWidth={2.5} strokeCap="round">
        <DashPathEffect intervals={[8, 7]} />
      </Path>
      <Path path={target} style="stroke" strokeWidth={2.5} />
    </Group>
  );
}
