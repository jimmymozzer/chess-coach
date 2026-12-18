// link-check: POST {"urls": string[]} -> [{url, status, error?}]
// Tries HEAD, then GET if HEAD fails or is refused; 10 s timeout per request; 4 at a time.
// Only checks https://lichess.org URLs so it cannot be used as an open fetcher.

const TIMEOUT_MS = 10_000;
const CONCURRENCY = 4;
const MAX_URLS = 300;

export interface Result {
  url: string;
  status: number; // final HTTP status after redirects; 0 if no response
  error?: string;
}

async function probe(url: string, method: "HEAD" | "GET"): Promise<Result> {
  try {
    const res = await fetch(url, {
      method,
      redirect: "follow",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { "User-Agent": "chess-coach-link-check" },
    });
    await res.body?.cancel();
    return { url, status: res.status };
  } catch (e) {
    return { url, status: 0, error: e instanceof Error ? e.name + ": " + e.message : String(e) };
  }
}

export async function check(url: string): Promise<Result> {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { url, status: 0, error: "not a URL" };
  }
  if (parsed.protocol !== "https:" || parsed.hostname !== "lichess.org") {
    return { url, status: 0, error: "only https://lichess.org URLs are checked" };
  }
  const head = await probe(url, "HEAD");
  if (head.status >= 200 && head.status < 400) return head;
  return probe(url, "GET");
}

export async function checkAll(urls: string[]): Promise<Result[]> {
  const results: Result[] = new Array(urls.length);
  let next = 0;
  const worker = async () => {
    while (next < urls.length) {
      const i = next++;
      results[i] = await check(urls[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, urls.length) }, worker));
  return results;
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

if (import.meta.main) {
  Deno.serve(async (req) => {
    if (req.method !== "POST") return json({ error: "POST {\"urls\": [...]}" }, 405);
    let urls: unknown;
    try {
      urls = (await req.json())?.urls;
    } catch {
      return json({ error: "body must be JSON" }, 400);
    }
    if (!Array.isArray(urls) || !urls.every((u) => typeof u === "string")) {
      return json({ error: "urls must be an array of strings" }, 400);
    }
    if (urls.length > MAX_URLS) return json({ error: `at most ${MAX_URLS} urls` }, 400);
    return json(await checkAll(urls));
  });
}
