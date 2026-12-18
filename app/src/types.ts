export type Area = 'play' | 'tactics' | 'endgames' | 'strategy' | 'openings';
export type Feel = 'easy' | 'right' | 'hard';

export interface MenuItem {
  taskId: string;
  core: boolean;
  position: number;
  area: Area;
  title: string;
  detail: string | null;
  url: string | null;
  minutes: number;
  level: number;
}

export interface Log {
  id: string;
  at: string;
  taskId: string | null;
  minutes: number;
  feel: Feel | null;
  note: string | null;
  source: 'app' | 'checkin';
}

export interface NewLog {
  taskId: string | null;
  minutes: number;
  feel: Feel | null;
  note: string | null;
}

export interface PrevWeek {
  week: string;
  hours: number;
  /** null when the week has no logs at all. */
  hardOrMissingShare: number | null;
}
