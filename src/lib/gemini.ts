// Thin wrapper around the Gemini REST API for plain text generation.
// Raw fetch, not an SDK — matches the pattern already used elsewhere in this
// codebase for Gemini image/TTS calls (bridge/media-worker.mjs).

import { costRupees, logUsage, addSpend, type Think } from "@/lib/ai-usage";
import { aiFailed, aiWorked } from "@/lib/ai-health";

const MODEL = "gemini-3.5-flash-lite";
const endpointOf = (model: string) => `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
const ENDPOINT = endpointOf(MODEL);

const BLOCKED_FINISH = new Set(["SAFETY", "PROHIBITED_CONTENT", "RECITATION", "BLOCKLIST", "SPII"]);

export type GeminiPart = { text: string } | { inlineData: { mimeType: string; data: string } };
export type GeminiMessage = { role: "user" | "model"; parts: GeminiPart[] };

// How hard the model thinks before it answers (owner, 26 Dec 2026: "सोचने की पावर डालनी है"). Sent as generationConfig.thinkingConfig.thinkingLevel.
// That field name could NOT be confirmed on Google's pages on 26 Dec 2026 (their thinking guide now shows only the newer Interactions API,
// where it is generation_config.thinking_level; the generateContent reference lists thinkingConfig.thinkingLevel but its request example
// was not readable). So: a model that answers HTTP 400 about the thinking field is asked again ONCE without it, and for the rest of this
// process that model is not sent the field again. The answer always comes; only the extra thinking is lost.
const NO_THINK = new Set<string>();
// The thinking is charged against maxOutputTokens: with more thinking the floor is higher, so the answer itself is not cut off.
const FLOOR: Record<Think, number> = { minimal: 4096, low: 4096, medium: 8192, high: 16384 };
const aboutThinking = (status: number, msg: string) => status === 400 && /think/i.test(msg);
/** For tests only. */
export function _resetThinking() { NO_THINK.clear(); }

/** One page an answer stands on. */
export type WebSource = { title: string; url: string };
type Grounded = { groundingMetadata?: { groundingChunks?: { web?: { uri?: string; title?: string } }[]; webSearchQueries?: unknown }; urlContextMetadata?: { urlMetadata?: { retrievedUrl?: string; urlRetrievalStatus?: string }[] } } | undefined;
/** The pages Google's search and page reader say they used: each site once, a page that could not be opened left out. */
export function webSources(c: Grounded): { sources: WebSource[]; searched: string[] } {
  const out: WebSource[] = [], seen = new Set<string>();
  const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };
  const put = (url: unknown, title: unknown) => {
    if (typeof url !== "string" || !/^https?:\/\//i.test(url)) return;
    const name = (typeof title === "string" && title.trim() ? title.trim() : host(url)).slice(0, 80), key = name.toLowerCase();
    if (!name || seen.has(key)) return;
    seen.add(key); out.push({ title: name, url });
  };
  for (const m of c?.urlContextMetadata?.urlMetadata ?? []) if (!m.urlRetrievalStatus || /SUCCESS/.test(m.urlRetrievalStatus)) put(m.retrievedUrl, "");
  for (const g of c?.groundingMetadata?.groundingChunks ?? []) put(g.web?.uri, g.web?.title);
  const q = c?.groundingMetadata?.webSearchQueries;
  return { sources: out.slice(0, 8), searched: (Array.isArray(q) ? q : []).filter((x): x is string => typeof x === "string" && !!x.trim()).slice(0, 5) };
}

export async function geminiComplete(opts: {
  apiKey: string;
  system?: string;
  contents: GeminiMessage[];
  maxOutputTokens?: number;
  webSearch?: boolean;
  /** The tools by name (url_context, google_search …) instead of webSearch; the answer then also says which pages it stands on. */
  tools?: Record<string, unknown>[];
  temperature?: number;
  /** Shown in the cost log line ("product-lookup", "site-find"). */
  tag?: string;
  /** Ask for a JSON object (responseMimeType) — the caller still parses it. */
  json?: boolean;
  /** Another model than the light default (see pickModel in ai-usage.ts). */
  model?: string;
  /** How hard it thinks first. Left out: nothing is sent and the model's own default holds (for the light model: close to none). */
  think?: Think;
  /** The account this call is for: its cost is added to that account's day (addSpend), for the daily limit. */
  owner?: string;
}): Promise<{ text: string; blocked: boolean; /** only with `tools` */ sources?: WebSource[]; /** what was typed into the search, only with `tools` */ searched?: string[] }> {
  const model = opts.model || MODEL;
  const think = opts.think && !NO_THINK.has(model) ? opts.think : undefined;
  const makeBody = (withThink: Think | undefined) => {
    const body: Record<string, unknown> = {
      contents: opts.contents,
      // The model thinks before it answers and the thinking is charged against this cap: at 500 a website-chat answer often came back EMPTY
      // (finishReason MAX_TOKENS) and the visitor got the canned "will reply personally" (live check, 20 Nov 2026). The length of the answer
      // is set by the prompt, not by this cap; only the tokens used are billed.
      generationConfig: { maxOutputTokens: Math.max(opts.maxOutputTokens ?? 800, withThink ? FLOOR[withThink] : 4096), ...(opts.temperature != null ? { temperature: opts.temperature } : {}), ...(opts.json ? { responseMimeType: "application/json" } : {}), ...(withThink ? { thinkingConfig: { thinkingLevel: withThink } } : {}) },
    };
    if (opts.system) body.systemInstruction = { parts: [{ text: opts.system }] };
    if (opts.tools?.length) body.tools = opts.tools;
    else if (opts.webSearch) body.tools = [{ google_search: {} }];
    return body;
  };
  const call = (withThink: Think | undefined) => fetch(opts.model ? endpointOf(model) : ENDPOINT, {
    method: "POST",
    headers: { "x-goog-api-key": opts.apiKey, "Content-Type": "application/json" },
    body: JSON.stringify(makeBody(withThink)),
    // A hung connection used to hold the caller (the WhatsApp webhook, a chat request) open forever.
    signal: AbortSignal.timeout(90_000),
  });

  let r = await call(think);
  let d = await r.json();
  if (!r.ok && think && aboutThinking(r.status, String(d?.error?.message ?? ""))) {
    NO_THINK.add(model);
    console.warn(`[ai] ${model} refused the thinking setting (${String(d?.error?.message ?? "").slice(0, 160)}): sent without it from now on`);
    r = await call(undefined);
    d = await r.json();
  }
  if (!r.ok) { aiFailed(r.status, String(d?.error?.message ?? "")); throw new Error(d?.error?.message || `gemini ${r.status}`); }
  aiWorked();
  logUsage(opts.tag ?? "gemini", model, d?.usageMetadata);
  if (opts.owner) void addSpend(opts.owner, costRupees(model, d?.usageMetadata) * 1_000_000).catch(() => 0);
  const cand = d?.candidates?.[0];
  const blocked = BLOCKED_FINISH.has(cand?.finishReason);
  const text = (cand?.content?.parts ?? [])
    .filter((p: { text?: string; thought?: boolean }) => typeof p.text === "string" && !p.thought)
    .map((p: { text?: string }) => p.text)
    .join("")
    .trim();
  return opts.tools?.length ? { text, blocked, ...webSources(cand) } : { text, blocked };
}
