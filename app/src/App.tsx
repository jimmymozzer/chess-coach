import { useState } from 'react';
import { useCoachStore } from './store';
import ThisWeek from './ThisWeek';

export default function App() {
  const store = useCoachStore();
  const [code, setCode] = useState('');

  if (store.status === 'needcode') {
    return (
      <main className="mx-auto max-w-sm p-6">
        <h1 className="mb-4 text-2xl font-bold">Chess training</h1>
        <form onSubmit={(e) => { e.preventDefault(); store.submitCode(code); }} className="flex flex-col gap-3">
          <input
            type="password"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="Access code"
            autoComplete="off"
            className="rounded-md border border-stone-300 bg-white px-3 py-2"
          />
          <button type="submit" className="rounded-md bg-stone-900 px-3 py-2 text-white">Open</button>
          {store.codeError && <p role="alert" className="text-sm text-stone-700">{store.codeError}</p>}
        </form>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-sm p-6 pb-16">
      <h1 className="mb-2 text-2xl font-bold">Chess training</h1>
      {store.status === 'offline' && <p className="mb-2 text-sm text-stone-600">Offline. Showing the last version.</p>}
      <ThisWeek menu={store.menu} logs={store.logs} prevWeeks={store.prevWeeks} notice={store.notice} onClearNotice={store.clearNotice}
        onLog={store.log} onUnlog={store.unlog} />
    </main>
  );
}
