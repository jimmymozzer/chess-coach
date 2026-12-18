import { useState } from 'react';
import { useCoachStore } from './store';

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
    <main className="mx-auto max-w-sm p-6">
      <h1 className="text-2xl font-bold">Chess training</h1>
      <h2 className="mt-4 text-lg">This week</h2>
    </main>
  );
}
