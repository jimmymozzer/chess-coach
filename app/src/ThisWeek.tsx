import { useState } from 'react';
import { Check, ExternalLink } from 'lucide-react';
import type { Area, Log, MenuItem, NewLog, PrevWeek } from './types';
import { burnoutGuard, hoursSummary } from './week';
import LogSheet from './LogSheet';

const AREAS: { area: Area; label: string }[] = [
  { area: 'play', label: 'Play and review' },
  { area: 'tactics', label: 'Tactics' },
  { area: 'endgames', label: 'Endgames' },
  { area: 'strategy', label: 'Strategy' },
  { area: 'openings', label: 'Openings' },
];

const hours = (m: number) => (m / 60).toFixed(1);
const byPosition = (a: MenuItem, b: MenuItem) => a.position - b.position;

interface Props {
  menu: MenuItem[];
  logs: Log[];
  prevWeeks: PrevWeek[];
  notice: string | null;
  onClearNotice: () => void;
  onLog: (entry: NewLog) => Promise<boolean>;
  onUnlog: (id: string) => Promise<boolean>;
}

export default function ThisWeek({ menu, logs, prevWeeks, notice, onClearNotice, onLog, onUnlog }: Props) {
  // undefined = closed, null = "something else", MenuItem = that task
  const [sheet, setSheet] = useState<MenuItem | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const sum = hoursSummary(logs);
  const pct = Math.min(100, (sum.minutes / sum.floorMinutes) * 100);
  const other = logs.filter((l) => l.taskId === null);

  const row = (m: MenuItem) => {
    const done = logs.filter((l) => l.taskId === m.taskId);
    const doneMin = done.reduce((n, l) => n + l.minutes, 0);
    return (
      <li key={m.taskId} className="flex items-center gap-2">
        <button type="button" onClick={() => setSheet(m)} className="flex min-w-0 flex-1 items-center gap-3 py-2 text-left">
          <span className={done.length ? 'text-teal-700' : 'text-transparent'} aria-hidden="true"><Check size={18} /></span>
          <span className="min-w-0 flex-1">
            <span className="block">{m.title}</span>
            <span className="flex items-center gap-2 text-sm text-stone-600">
              <span>{m.minutes} min · Level {m.level}</span>
              {done.length > 0 && <span className="text-teal-800">Logged {doneMin} min</span>}
            </span>
          </span>
        </button>
        {m.url && (
          <a href={m.url} target="_blank" rel="noopener noreferrer" aria-label={`Open ${m.title}`} className="p-2 text-stone-600">
            <ExternalLink size={18} />
          </a>
        )}
      </li>
    );
  };

  return (
    <div>
      <h2 className="text-lg font-semibold">This week</h2>

      <div className="mt-2">
        <p className="text-sm">
          <span className="font-medium">{hours(sum.minutes)} h of 4 h</span>
          {sum.onTrack && <span className="ml-2 text-teal-800">On track</span>}
          {sum.bonusMinutes > 0 && <span className="ml-2 text-stone-600">+{hours(sum.bonusMinutes)} h bonus</span>}
        </p>
        <div className="mt-1 h-2 overflow-hidden rounded-full bg-stone-200">
          <div className="h-full rounded-full bg-teal-700" style={{ width: `${pct}%` }} />
        </div>
      </div>

      {burnoutGuard(prevWeeks) && (
        <p className="mt-4 rounded-md bg-stone-200 p-3 text-sm text-stone-800">
          It's been a full or tough couple of weeks. How about a lighter one? Next week's menu will be shorter.
        </p>
      )}

      {notice && sheet === undefined && (
        <p role="status" className="mt-4 rounded-md bg-stone-200 p-3 text-sm text-stone-800">{notice}</p>
      )}

      {AREAS.map(({ area, label }) => {
        const items = menu.filter((m) => m.area === area);
        if (items.length === 0) return null;
        const core = items.filter((m) => m.core).sort(byPosition);
        const extras = items.filter((m) => !m.core).sort(byPosition);
        return (
          <section key={area} className="mt-5">
            <h3 className="text-base font-semibold">{label}</h3>
            <ul className="divide-y divide-stone-200">{core.map(row)}</ul>
            {extras.length > 0 && (
              <>
                <p className="mt-2 text-xs uppercase tracking-wide text-stone-500">Extras</p>
                <ul className="divide-y divide-stone-200">{extras.map(row)}</ul>
              </>
            )}
          </section>
        );
      })}

      {other.length > 0 && (
        <section className="mt-5">
          <h3 className="text-base font-semibold">Something else</h3>
          <ul className="divide-y divide-stone-200">
            {other.map((l) => (
              <li key={l.id} className="flex items-center justify-between py-2 text-sm">
                <span>{l.minutes} min{l.note ? `, ${l.note}` : ''}</span>
                <button type="button" onClick={() => { void onUnlog(l.id); }} className="text-stone-600 underline">Remove</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <button type="button" onClick={() => setSheet(null)} className="mt-6 w-full rounded-md border border-stone-300 bg-white px-3 py-3">
        I did something else
      </button>

      {sheet !== undefined && (
        <LogSheet
          item={sheet}
          existing={sheet ? logs.filter((l) => l.taskId === sheet.taskId) : []}
          busy={busy}
          notice={notice}
          onSave={async (e) => {
            setBusy(true);
            const ok = await onLog(e);
            setBusy(false);
            if (ok) setSheet(undefined);
          }}
          onRemove={async (id) => {
            setBusy(true);
            const ok = await onUnlog(id);
            setBusy(false);
            if (ok) setSheet(undefined);
          }}
          onClose={() => { onClearNotice(); setSheet(undefined); }}
        />
      )}
    </div>
  );
}
