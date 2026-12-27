import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Privacy-safe by design: this route does NOT accept a free-text prompt or
// any raw health value. The client may send only (a) approved fixed-question
// IDs with a boolean Yes/No result, or (b) a preset privacy-coach topic ID.
// The server builds the prompt itself from that allowlist, so exact sleep /
// steps / HRV / glucose / weight / dates can never reach the AI provider.
const QUESTIONS: Record<string, string> = {
  "sleep-7h": "Slept 7h+ (7-day average)",
  "steps-8000": "Steps 8,000+ (7-day average)",
  "hrv-healthy": "HRV healthy (45ms+ average)",
  "glucose-range": "Glucose in range (70-110 average)",
};
const COACH_TOPICS: Record<string, string> = {
  "share-doctor": "What should a person share with a doctor, and what should they keep private?",
  "fixed-questions": "Why does Sealed allow only fixed Yes/No questions instead of custom thresholds?",
  "ai-sees": "What exactly does the AI see in Sealed, and what does it never see?",
};
const RECIPIENTS = ["Doctor", "Research", "Family", "Insurer"];

// Free models, tried with a race of the 2 fastest first (racing all of them
// burns OpenRouter's free per-minute quota — observed live in Jeevan).
const MODELS = [
  "liquid/lfm-3-1.7b:free",
  "openrouter/free",
  "google/gemma-4-26b-a4b-it:free",
  "nvidia/nemotron-3.5-lightning:free",
  "google/gemma-4-31b-it:free",
  "z-ai/glm-5.3:free",
];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function textOf(j: any): string {
  const m = j?.choices?.[0]?.message;
  const c = m?.content;
  if (typeof c === "string" && c.trim()) return c.trim();
  if (Array.isArray(c)) {
    const t = c.map((p: any) => p?.text || p?.content || "").join("").trim();
    if (t) return t;
  }
  const r = typeof m?.reasoning_content === "string" ? m.reasoning_content.trim()
    : typeof m?.reasoning === "string" ? m.reasoning.trim() : "";
  if (r && r.length <= 600 && !/^(we need|the user|i need|let'?s think|first,)/i.test(r)) return r;
  return "";
}

async function attempt(key: string, model: string, prompt: string, withReasoningParam = true): Promise<{ text: string; model: string }> {
  const body: any = {
    model,
    messages: [{ role: "user", content: prompt }],
    max_tokens: 700,
    temperature: 0.5,
  };
  if (withReasoningParam) body.reasoning = { effort: "low", exclude: true };
  const r = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${key}`,
      "HTTP-Referer": "https://sealed-mu.vercel.app",
      "X-Title": "Sealed",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  });
  const raw = await r.text().catch(() => "");
  let j: any = null;
  try { j = JSON.parse(raw); } catch {}
  const text = textOf(j);
  if (r.ok && text) return { text, model: j?.model || model };
  if (withReasoningParam && (r.status === 400 || r.status === 422)) {
    return attempt(key, model, prompt, false);
  }
  const detail = j?.error?.message || (typeof j?.error === "string" ? j.error : "")
    || (r.ok ? "HTTP 200 empty content" : `HTTP ${r.status} ${raw.slice(0, 120)}`);
  throw new Error(`${model}: ${String(detail).replace(/\s+/g, " ").slice(0, 180)}`);
}

export async function POST(req: Request) {
  let body: any = null;
  try { body = await req.json(); } catch {}
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "JSON body required" }, { status: 400 });
  }

  // Build the prompt ONLY from allowlisted IDs. Any extra fields the client
  // sends (raw values, dates, free text) are ignored and never forwarded.
  let prompt = "";
  let sent: string[] = [];
  if (body.mode === "coach") {
    const topic = typeof body.topic === "string" ? COACH_TOPICS[body.topic] : undefined;
    if (!topic) return NextResponse.json({ error: "Unknown coach topic" }, { status: 400 });
    sent = [`topic:${body.topic}`];
    prompt = `You are the Sealed privacy coach. Sealed encrypts health data on the user's device and shares only user-approved fixed Yes/No answers, never raw values. Answer in simple English, maximum 90 words, no medical diagnosis. Question: ${topic}`;
  } else {
    const rawAnswers = Array.isArray(body.answers) ? body.answers.slice(0, 4) : [];
    const seen = new Set<string>();
    const answers: { id: string; label: string; result: boolean }[] = [];
    for (const a of rawAnswers) {
      if (a && typeof a.id === "string" && a.id in QUESTIONS && typeof a.result === "boolean" && !seen.has(a.id)) {
        seen.add(a.id);
        answers.push({ id: a.id, label: QUESTIONS[a.id], result: a.result });
      }
    }
    if (!answers.length) {
      return NextResponse.json({ error: "Approve at least one fixed Yes/No question first" }, { status: 400 });
    }
    const recipient = RECIPIENTS.includes(body.recipient) ? body.recipient : "Doctor";
    sent = answers.map((a) => `${a.id}:${a.result ? "YES" : "NO"}`);
    prompt = [
      "You are the Private AI Health Explainer inside Sealed, a health-data-sovereignty app.",
      `The user approved sharing only these fixed Yes/No answers with their ${recipient}. You were NOT given any raw health values, dates, name, or password, and you must not ask for them or guess exact numbers.`,
      ...answers.map((a) => `- ${a.label}: ${a.result ? "YES" : "NO"}`),
      "Explain in simple English, maximum 110 words: what this Yes/No picture means in general, one gentle next step, and one sentence reminding the user that the AI only saw Yes/No answers. No medical diagnosis, no treatment advice; suggest talking to a doctor for personal advice.",
    ].join("\n");
  }

  const key = process.env.OPENROUTER_API_KEY || process.env.NEXT_PUBLIC_OPENROUTER_API_KEY;
  if (!key) {
    return NextResponse.json(
      { error: "OPENROUTER_API_KEY is not set in Vercel yet", sent },
      { status: 501 },
    );
  }
  const configured = process.env.OPENROUTER_MODEL || process.env.NEXT_PUBLIC_OPENROUTER_MODEL || "";
  const models = [...new Set([configured, ...MODELS].filter(Boolean))] as string[];
  const reasons: string[] = [];
  const deadline = Date.now() + 40000;

  try {
    const won = await Promise.any(models.slice(0, 2).map((m) => attempt(key, m, prompt)));
    return NextResponse.json({ ...won, sent });
  } catch (e: any) {
    for (const x of e?.errors || []) reasons.push(String(x?.message || x));
    if (reasons.some((r) => /rate limit|429/i.test(r))) await sleep(1600);
  }
  for (const m of models.slice(2)) {
    if (Date.now() > deadline) break;
    try {
      const won = await attempt(key, m, prompt);
      return NextResponse.json({ ...won, sent });
    } catch (e: any) {
      const msg = String(e?.message || e);
      reasons.push(msg);
      if (/free-models-per-day/i.test(msg)) break;
      if (/rate limit|429/i.test(msg)) await sleep(1600);
    }
  }
  const daily = reasons.some((r) => /free-models-per-day/i.test(r));
  return NextResponse.json(
    {
      error: daily
        ? "OpenRouter free daily limit finished for today (resets midnight UTC)"
        : "All free OpenRouter models failed",
      reasons: reasons.slice(0, 5),
      sent,
    },
    { status: 502 },
  );
}
