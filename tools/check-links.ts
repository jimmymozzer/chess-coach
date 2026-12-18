// Sends every distinct library URL to the deployed link-check edge function and lists failures.
// Usage: LINK_CHECK_URL=https://<ref>.supabase.co/functions/v1/link-check LINK_CHECK_KEY=<key> \
//   deno run --allow-env --allow-net tools/check-links.ts
// Without LINK_CHECK_URL it prints the request body instead, e.g. to paste into a manual call.
import { tasks } from "../supabase/library.ts";

const urls = [...new Set(tasks.map((t) => t.url))];
const endpoint = Deno.env.get("LINK_CHECK_URL");
if (!endpoint) {
  console.log(JSON.stringify({ urls }));
  Deno.exit(0);
}
const key = Deno.env.get("LINK_CHECK_KEY") ?? "";
const res = await fetch(endpoint, {
  method: "POST",
  headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}`, apikey: key },
  body: JSON.stringify({ urls }),
});
if (!res.ok) throw new Error(`link-check returned ${res.status}: ${await res.text()}`);
const results: { url: string; status: number; error?: string }[] = await res.json();
const bad = results.filter((r) => r.status !== 200);
for (const r of bad) console.log(`${r.status} ${r.url}${r.error ? "  " + r.error : ""}`);
console.log(`${results.length - bad.length}/${results.length} returned 200`);
if (bad.length) Deno.exit(1);
