import { Status } from '@/core/types';

export const colors = {
  background: '#0B1016',
  surface: '#151D27',
  border: '#263241',
  text: '#F3F6FA',
  muted: '#9AA8B8',
  accent: '#5CC8FF',
  scrim: 'rgba(11,16,22,0.72)',
};

export const statusColors: Record<Status, string> = {
  [Status.Unknown]: '#C9D4E0',
  [Status.Green]: '#34D399',
  [Status.Amber]: '#FBBF24',
  [Status.Red]: '#F87171',
};
