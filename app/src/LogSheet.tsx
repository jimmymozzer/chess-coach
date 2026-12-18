import { useState } from 'react';
import clsx from 'clsx';
import type { Feel, Log, MenuItem, NewLog } from './types';

const CHIPS = [15, 20, 30, 45, 60, 90];
const FEELS: { value: Feel; label: string }[] = [
  { value: 'easy', label: 'Easy' },
  { value: 'right', label: 'About right' },
  { value: 'hard', label: 'Hard' },
];

interface Props {
  /** The task being logged, or null for "I did something else". */
  item: MenuItem | null;
  existing: Log[];
  busy: boolean;
  notice: string | null;
  onSave: (entry: NewLog) => void | Promise<void>;
  onRemove: (id: string) => void | Promise<void>;
  onClose: () => void;
}

export default function LogSheet({ item, existing, busy, notice, onSave, onRemove, onClose }: Props) {
  const [minutes, setMinutes] = useState<number | null>(null);
  const [custom, setCustom] = useState('');
  const [feel, setFeel] = useState<Feel | null>(null);
  const [note, setNote] = useState('');

  const chip = (on: boolean) =>
    clsx('rounded-full border px-3 py-2 text-sm', on ? 'border-teal-700 bg-teal-700 text-white' : 'border-stone-300 bg-white text-stone-800');

  return (
    <div className="fixed inset-0 bottom-0 z-10 flex items-end justify-center bg-stone-900/30" onClick={onClose}>
      <div
        role="dialog"
        aria-label={item ? `Log ${item.title}` : 'Log something else'}
        className="max-h-[85vh] w-full max-w-sm overflow-y-auto rounded-t-2xl bg-white p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-lg font-semibold">{item ? item.title : 'Something else'}</h2>

        {!item && (
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="What did you do?"
            className="mt-3 w-full rounded-md border border-stone-300 px-3 py-2"
          />
        )}

        <p className="mt-4 text-sm text-stone-600">How long?</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {CHIPS.map((c) => (
            <button key={c} type="button" className={chip(minutes === c && custom === '')}
              onClick={() => { setMinutes(c); setCustom(''); }}>{c}</button>
          ))}
          <input
            type="number" inputMode="numeric" min={1} placeholder="Minutes" value={custom}
            onChange={(e) => { setCustom(e.target.value); const n = Math.round(Number(e.target.value)); setMinutes(n > 0 ? n : null); }}
            className="w-24 rounded-full border border-stone-300 px-3 py-2 text-sm"
          />
        </div>

        <p className="mt-4 text-sm text-stone-600">How did it feel?</p>
        <div className="mt-2 flex gap-2">
          {FEELS.map((f) => (
            <button key={f.value} type="button" aria-pressed={feel === f.value} className={chip(feel === f.value)}
              onClick={() => setFeel(feel === f.value ? null : f.value)}>{f.label}</button>
          ))}
        </div>

        <button
          type="button"
          disabled={!minutes || busy}
          onClick={() => minutes && onSave({ taskId: item?.taskId ?? null, minutes, feel, note: item ? null : note.trim() || null })}
          className="mt-5 w-full rounded-md bg-teal-700 px-3 py-3 text-white disabled:opacity-40"
        >Save</button>
        {notice && <p role="status" className="mt-3 text-sm text-stone-700">{notice}</p>}

        {existing.length > 0 && (
          <div className="mt-5 border-t border-stone-200 pt-3">
            <p className="text-sm text-stone-600">Already logged</p>
            <ul className="mt-1">
              {existing.map((l) => (
                <li key={l.id} className="flex items-center justify-between py-1 text-sm">
                  <span>{l.minutes} min</span>
                  <button type="button" disabled={busy} onClick={() => { void onRemove(l.id); }} className="text-stone-600 underline">Remove</button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
