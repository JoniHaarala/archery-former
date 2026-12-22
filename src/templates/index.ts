import type { TechniqueTemplate } from '@/core/types';
import archeryRecurve from './archery-recurve-full-draw.json';
import standingPosture from './posture-standing-front.json';
import squatSide from './squat-side.json';

/** To add a discipline: drop a JSON file in this folder and list it here. */
export const TEMPLATES = [archeryRecurve, standingPosture, squatSide] as TechniqueTemplate[];

export function findTemplate(id: string): TechniqueTemplate | undefined {
  return TEMPLATES.find((t) => t.id === id);
}
