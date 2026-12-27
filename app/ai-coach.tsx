"use client";
import { useState } from "react";

// AI Privacy Coach (home): preset topics only, no free text and no health
// data at all — the browser sends just a topic ID to /api/ai.
const TOPICS = [
  { id: "share-doctor", label: "🩺 What should I share with a doctor?", fallback: "Share the answer your doctor needs, not your whole report. In Sealed you approve fixed Yes/No questions one by one, the link expires, and you can revoke it. Exact sleep, steps, HRV, glucose, weight and dates stay encrypted on your device." },
  { id: "fixed-questions", label: "🚫 Why only fixed questions?", fallback: "Custom questions leak by narrowing: “over 7 hours?” then “over 7.5?” then “over 7.25?” slowly reveals your real sleep. Sealed allows only 4 fixed questions, each approved by you, so repeated questions cannot reconstruct the raw value." },
  { id: "ai-sees", label: "🤖 What does the AI see?", fallback: "The AI sees only the Yes/No answers you approved, for example sleep-7h: YES. It never sees exact sleep, steps, HRV, glucose, weight, dates, your name, or your vault password. The server rejects anything except fixed-question IDs with a Yes/No result." },
] as const;

export default function AiCoach() {
  const [busy, setBusy] = useState("");
  const [text, setText] = useState("");
  const [status, setStatus] = useState("");

  async function ask(topic: typeof TOPICS[number]) {
    setBusy(topic.id); setText(""); setStatus("🤖 Asking AI — sending only the topic, no health data…");
    try {
      const r = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "coach", topic: topic.id }),
      });
      const j = await r.json().catch(() => null);
      if (r.ok && j?.text) {
        setText(String(j.text));
        setStatus("🤖 Real AI reply · model: " + (j.model || "OpenRouter") + " · health data sent: none");
      } else {
        setText(topic.fallback);
        setStatus("⚠️ Fallback rule text used — AI error: " + (j?.error || ("HTTP " + r.status)) + ". Health data sent: none.");
      }
    } catch {
      setText(topic.fallback);
      setStatus("⚠️ Fallback rule text used — AI route unreachable. Health data sent: none.");
    } finally { setBusy(""); }
  }

  return (
    <section className="card ai-card" aria-label="AI Privacy Coach">
      <span className="badge">🤖 AI PRIVACY COACH · SENDS NO HEALTH DATA</span>
      <h2>Ask AI — without giving AI your data</h2>
      <p className="note">Normal health AI wants your full report. Sealed AI works the other way: on <a href="/health">/health</a> it explains only your approved Yes/No answers. Here, tap a topic — your browser sends <b>only the topic</b>, no health data at all.</p>
      <div className="coach-topics">
        {TOPICS.map((t) => (
          <button key={t.id} className="btn ghost" disabled={Boolean(busy)} onClick={() => ask(t)}>
            {busy === t.id ? "🤖 AI thinking…" : t.label}
          </button>
        ))}
      </div>
      {status && <p className="small"><b>{status}</b></p>}
      {text && <div className="ok"><p style={{ margin: 0, lineHeight: 1.6 }}>{text}</p></div>}
      <p className="small">Honest label: real AI via OpenRouter when the key is set in Vercel and free quota remains; otherwise labeled fallback text.</p>
    </section>
  );
}
