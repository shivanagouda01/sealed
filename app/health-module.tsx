"use client";
import { useEffect, useState } from "react";
import QRCode from "qrcode";

type Day = { date: string; sleep: number; steps: number; hrv: number; glucose: number; weight: number };
type Answer = { id: string; label: string; result: boolean };
type Share = {
  id: string; recipient: string; claims: Answer[]; createdAt: number; expiry: number;
  revoked: boolean; hash: string; link?: string; deviceFingerprint?: string; rawFieldsNotShared?: number;
};
type SharePayload = {
  v: 1; id: string; recipient: string; answers: Answer[]; createdAt: number; expiry: number;
  dataHash: string; devicePublicKey: string; deviceFingerprint: string; signature: string;
  rawFieldsNotShared?: number; rawDatesNotShared?: number;
};
type ShareView = { payload: SharePayload; signatureValid: boolean; expired: boolean; revoked: boolean } | { error: string };

const DEMO_PASSWORD = "DemoHealth2026!";
const FIELDS = [
  { id: "sleep", label: "Sleep (hours)", unit: "h" },
  { id: "steps", label: "Steps", unit: "" },
  { id: "hrv", label: "HRV (ms)", unit: "ms" },
  { id: "glucose", label: "Glucose (mg/dL)", unit: "mg/dL" },
  { id: "weight", label: "Weight (kg)", unit: "kg" },
] as const;
type FieldId = typeof FIELDS[number]["id"];

// Fixed questions only. No custom thresholds: repeated questions such as
// "over 7 hours?" then "over 7.5 hours?" would narrow down the real value.
const FIXED_QUESTIONS = [
  { id: "sleep-7h", label: "Slept 7h+ (7-day average)", test: (d: Day[]) => avg(d, "sleep") >= 7 },
  { id: "steps-8000", label: "Steps 8,000+ (7-day average)", test: (d: Day[]) => avg(d, "steps") >= 8000 },
  { id: "hrv-healthy", label: "HRV healthy (45ms+ average)", test: (d: Day[]) => avg(d, "hrv") >= 45 },
  { id: "glucose-range", label: "Glucose in range (70–110 average)", test: (d: Day[]) => avg(d, "glucose") >= 70 && avg(d, "glucose") <= 110 },
] as const;
type QuestionId = typeof FIXED_QUESTIONS[number]["id"];

const SAMPLE: Day[] = [
  { date: "2026-12-20", sleep: 6.8, steps: 7200, hrv: 48, glucose: 104, weight: 68.4 },
  { date: "2026-12-21", sleep: 7.4, steps: 9100, hrv: 54, glucose: 98, weight: 68.2 },
  { date: "2026-12-22", sleep: 7.1, steps: 8400, hrv: 52, glucose: 101, weight: 68.1 },
  { date: "2026-12-23", sleep: 6.5, steps: 6100, hrv: 45, glucose: 112, weight: 68.3 },
  { date: "2026-12-24", sleep: 7.8, steps: 10200, hrv: 58, glucose: 95, weight: 67.9 },
  { date: "2026-12-25", sleep: 7.6, steps: 9800, hrv: 57, glucose: 97, weight: 67.8 },
  { date: "2026-12-26", sleep: 7.3, steps: 8600, hrv: 55, glucose: 99, weight: 67.7 },
];
const GROUP = { sleep: 6.9, steps: 7600, hrv: 49, glucose: 106, weight: 70.2 };

function b64(bytes: Uint8Array) { let s = ""; bytes.forEach((b) => (s += String.fromCharCode(b))); return btoa(s); }
function unb64(v: string) { const s = atob(v); const o = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) o[i] = s.charCodeAt(i); return o; }
function b64url(bytes: Uint8Array) { return b64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
function unb64url(v: string) { const s = v.replace(/-/g, "+").replace(/_/g, "/"); return unb64(s + "=".repeat((4 - (s.length % 4)) % 4)); }
const avg = (d: Day[], f: FieldId) => d.reduce((a, x) => a + x[f], 0) / Math.max(1, d.length);

async function deriveKey(pw: string, salt: Uint8Array) {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pw), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt: salt as BufferSource, iterations: 120000, hash: "SHA-256" },
    base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"],
  );
}
async function encrypt(key: CryptoKey, text: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv: iv as BufferSource }, key, new TextEncoder().encode(text));
  return { iv: b64(iv), ct: b64(new Uint8Array(ct)) };
}
async function decrypt(key: CryptoKey, iv: string, ct: string) {
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(iv) as BufferSource }, key, unb64(ct) as BufferSource));
}
async function sha(text: string) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, "0")).join("");
}
function passwordStrength(pw: string) {
  let score = 0;
  if (pw.length >= 12) score++;
  if (pw.length >= 16) score++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score++;
  if (/\d/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  const label = pw.length < 12 ? "Too short — minimum 12 characters" : score <= 2 ? "Weak" : score === 3 ? "Fair" : score === 4 ? "Strong" : "Very strong";
  return { score, label, pct: Math.min(100, (score / 5) * 100) };
}
function bucket(f: FieldId, v: number) {
  if (f === "sleep") return v >= 7.5 ? "7.5h+ (great)" : v >= 7 ? "7–7.5h (good)" : v >= 6 ? "6–7h (ok)" : "under 6h (low)";
  if (f === "steps") return v >= 10000 ? "10,000+ (active)" : v >= 8000 ? "8,000–10,000 (good)" : v >= 5000 ? "5,000–8,000 (ok)" : "under 5,000 (low)";
  if (f === "hrv") return v >= 55 ? "55ms+ (healthy)" : v >= 45 ? "45–55ms (ok)" : "under 45ms (low)";
  if (f === "glucose") return v >= 70 && v <= 110 ? "70–110 (in range)" : v <= 140 ? "111–140 (watch)" : "140+ (high)";
  return "weight bucket hidden";
}

// Mock device identity (demo only). In production the wearable / issuer
// holds the private key and signs measurements at the source.
async function mockDevice() {
  try {
    const saved = JSON.parse(localStorage.getItem("sealed_health_mock_device") || "null");
    if (saved?.privateJwk && saved?.publicRaw) {
      const privateKey = await crypto.subtle.importKey("jwk", saved.privateJwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
      return { privateKey, publicRaw: saved.publicRaw as string, fingerprint: saved.fingerprint as string };
    }
  } catch {}
  const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const publicRaw = b64url(new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey)));
  const privateJwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
  const fingerprint = (await sha(publicRaw)).slice(0, 16);
  localStorage.setItem("sealed_health_mock_device", JSON.stringify({ privateJwk, publicRaw, fingerprint }));
  return { privateKey: pair.privateKey, publicRaw, fingerprint };
}
const signedText = (p: Omit<SharePayload, "signature" | "devicePublicKey" | "deviceFingerprint">) =>
  JSON.stringify({ v: p.v, id: p.id, recipient: p.recipient, answers: p.answers, createdAt: p.createdAt, expiry: p.expiry, dataHash: p.dataHash, rawFieldsNotShared: p.rawFieldsNotShared, rawDatesNotShared: p.rawDatesNotShared });

export default function HealthModule() {
  const [password, setPassword] = useState("");
  const [ackLost, setAckLost] = useState(false);
  const [daysState, setDays] = useState<Day[] | null>(null);
  const [key, setKey] = useState<CryptoKey | null>(null);
  const [salt, setSalt] = useState("");
  const [cipher, setCipher] = useState("");
  const [exists, setExists] = useState(false);
  const [msg, setMsg] = useState("");
  const [form, setForm] = useState<Day>({ date: "2026-12-26", sleep: 7.3, steps: 8600, hrv: 55, glucose: 99, weight: 67.7 });
  const [recipientState, setRecipient] = useState("Doctor");
  const [approved, setApproved] = useState<QuestionId[]>([]);
  const [expiryH, setExpiryH] = useState(24);
  const [shares, setShares] = useState<Share[]>([]);
  const [qr, setQr] = useState("");
  const [lastShare, setLastShare] = useState<Share | null>(null);
  const [audit, setAudit] = useState<{ at: number; event: string }[]>([]);
  const [shareView, setShareView] = useState<ShareView | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiText, setAiText] = useState("");
  const [aiStatus, setAiStatus] = useState("");
  const strength = passwordStrength(password);

  function logAudit(event: string) {
    try {
      const next = [{ at: Date.now(), event }, ...JSON.parse(localStorage.getItem("sealed_health_audit") || "[]")].slice(0, 50);
      localStorage.setItem("sealed_health_audit", JSON.stringify(next)); setAudit(next);
    } catch {}
  }

  // Doctor / recipient view: the one-time key is in the link fragment, which
  // browsers do not send to servers. It decrypts the Yes/No answer only —
  // the recipient never needs (and never gets) the vault password.
  async function openShareLink() {
    const hash = window.location.hash.replace(/^#/, "");
    const params = new URLSearchParams(hash);
    const share = params.get("share"); const keyParam = params.get("key");
    if (!share || !keyParam) return;
    try {
      const [ivPart, ctPart] = share.split(".");
      const oneTimeKey = await crypto.subtle.importKey("raw", unb64url(keyParam) as BufferSource, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
      const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64url(ivPart) as BufferSource }, oneTimeKey, unb64url(ctPart) as BufferSource);
      const payload = JSON.parse(new TextDecoder().decode(plain)) as SharePayload;
      const publicKey = await crypto.subtle.importKey("raw", unb64url(payload.devicePublicKey) as BufferSource, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
      const signatureValid = await crypto.subtle.verify(
        { name: "ECDSA", hash: "SHA-256" }, publicKey,
        unb64url(payload.signature) as BufferSource,
        new TextEncoder().encode(signedText(payload)),
      );
      let revoked = false;
      try { revoked = (JSON.parse(localStorage.getItem("sealed_health_shares") || "[]") as Share[]).some((s) => s.id === payload.id && s.revoked); } catch {}
      setShareView({ payload, signatureValid, expired: Date.now() > payload.expiry, revoked });
      logAudit("Share link opened and answer decrypted with one-time key (signature " + (signatureValid ? "valid" : "INVALID") + ")");
    } catch {
      setShareView({ error: "❌ This share link could not be decrypted or was tampered with. AES-GCM decryption failed — no answer is shown." });
    }
  }

  useEffect(() => {
    try {
      const v = localStorage.getItem("sealed_health_vault");
      if (v) { setExists(true); setCipher(JSON.parse(v).ct || ""); }
      setShares(JSON.parse(localStorage.getItem("sealed_health_shares") || "[]"));
      setAudit(JSON.parse(localStorage.getItem("sealed_health_audit") || "[]"));
    } catch {}
    openShareLink();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function store(data: Day[], pw: string) {
    const s = crypto.getRandomValues(new Uint8Array(16));
    const k = await deriveKey(pw, s);
    const enc = await encrypt(k, JSON.stringify(data));
    localStorage.setItem("sealed_health_vault", JSON.stringify({ salt: b64(s), iv: enc.iv, ct: enc.ct }));
    setKey(k); setSalt(b64(s)); setCipher(enc.ct); setExists(true); setDays(data);
  }
  async function createSample() {
    if (password.length < 12) { setMsg("❌ Use a long password — minimum 12 characters. A short password can be guessed. Demo password: " + DEMO_PASSWORD); return; }
    if (!ackLost) { setMsg("❌ Tick the warning first: if you forget this password, your data is lost — it can't be read without your password, and we cannot reset it."); return; }
    await store(SAMPLE, password);
    logAudit("Health vault created with labeled sample data, encrypted on device");
    setMsg("✅ Sample Longevity Month health data encrypted with Web Crypto PBKDF2 + AES-GCM on this device. It can't be read without your password. Export an encrypted backup below.");
  }
  async function unlock() {
    try {
      const v = JSON.parse(localStorage.getItem("sealed_health_vault") || "null");
      if (!v) { setMsg("No health vault yet — create one with sample data first, or import an encrypted backup."); return; }
      const k = await deriveKey(password, unb64(v.salt));
      const data = JSON.parse(await decrypt(k, v.iv, v.ct)) as Day[];
      setKey(k); setSalt(v.salt); setCipher(v.ct); setDays(data);
      logAudit("Health vault unlocked on device"); setMsg("✅ Health vault unlocked. Raw data is shown only to you, on this device.");
    } catch { setMsg("❌ Wrong password. AES-GCM decryption failed — the data can't be read without your password."); }
  }
  function lock() { logAudit("Health vault locked"); setDays(null); setKey(null); setPassword(""); setApproved([]); setLastShare(null); setQr(""); setMsg("🔒 Health vault locked. Sleep, steps, HRV, glucose and weight removed from screen."); }
  async function saveDay() {
    if (!daysState || !key) return;
    const next = [...daysState.filter((d) => d.date !== form.date), form].sort((a, b) => a.date.localeCompare(b.date));
    const enc = await encrypt(key, JSON.stringify(next));
    localStorage.setItem("sealed_health_vault", JSON.stringify({ salt, iv: enc.iv, ct: enc.ct }));
    setCipher(enc.ct); setDays(next); setMsg("✅ Day saved and re-encrypted. No server copy.");
  }
  function toggleQuestion(id: QuestionId) { setApproved((p) => p.includes(id) ? p.filter((x) => x !== id) : [...p, id]); }

  async function createShare(daysOverride?: Day[], recipientOverride?: string, approvedOverride?: QuestionId[]) {
    const days = daysOverride || daysState;
    const recipient = recipientOverride || recipientState;
    const approvedIds = approvedOverride !== undefined ? approvedOverride : approved;
    if (!days?.length) { setMsg("Unlock health vault first."); return; }
    if (!approvedIds.length) { setMsg("❌ Approve at least one fixed question. Only questions you tick are answered — nothing else is shared."); return; }
    const answers: Answer[] = FIXED_QUESTIONS.filter((q) => approvedIds.includes(q.id)).map((q) => ({ id: q.id, label: q.label, result: q.test(days) }));
    const base = {
      v: 1 as const,
      id: Array.from(crypto.getRandomValues(new Uint8Array(6))).map((x) => x.toString(16).padStart(2, "0")).join(""),
      recipient, answers, createdAt: Date.now(), expiry: Date.now() + expiryH * 3600000,
      dataHash: await sha(JSON.stringify(days)), rawFieldsNotShared: days.length * FIELDS.length, rawDatesNotShared: days.length,
    };
    // Mock device signs the data hash + answer, so the recipient can check
    // the answer was not typed or changed after signing (demo only).
    const device = await mockDevice();
    const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, device.privateKey, new TextEncoder().encode(signedText(base)));
    const payload: SharePayload = { ...base, devicePublicKey: device.publicRaw, deviceFingerprint: device.fingerprint, signature: b64url(new Uint8Array(sig)) };
    // Encrypt the answer separately with a fresh one-time key. The key goes
    // in the share-link fragment; the vault password is never shared.
    const oneTimeKey = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv: iv as BufferSource }, oneTimeKey, new TextEncoder().encode(JSON.stringify(payload)));
    const rawKey = new Uint8Array(await crypto.subtle.exportKey("raw", oneTimeKey));
    const link = window.location.origin + window.location.pathname + "#share=" + b64url(iv) + "." + b64url(new Uint8Array(ct)) + "&key=" + b64url(rawKey);
    const share: Share = { id: base.id, recipient, claims: answers, createdAt: base.createdAt, expiry: base.expiry, revoked: false, hash: await sha(JSON.stringify(base)), link, deviceFingerprint: device.fingerprint, rawFieldsNotShared: base.rawFieldsNotShared };
    const stored = [{ ...share, link: undefined }, ...shares];
    setShares(stored); localStorage.setItem("sealed_health_shares", JSON.stringify(stored)); setLastShare(share);
    try { setQr(await QRCode.toDataURL(link, { width: 300, margin: 2 })); } catch { setQr(""); }
    logAudit("Encrypted answer share created for " + recipient + " (" + answers.length + " approved fixed question(s), expires " + new Date(share.expiry).toLocaleString() + ")");
    setMsg("✅ Encrypted answer link created for " + recipient + ". They open the link and see only the " + answers.length + " approved Yes/No answer(s) — no vault password needed, no raw data. Anyone with the full link can open it until expiry, so send it privately.");
  }

  function downloadSampleCsv() {
    const csv = "date,sleep,steps,hrv,glucose,weight\n" + SAMPLE.map((d) => [d.date, d.sleep, d.steps, d.hrv, d.glucose, d.weight].join(",")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = "sealed-health-sample.csv"; a.click(); URL.revokeObjectURL(a.href);
  }
  async function importCsv(file: File) {
    if (!key) { setMsg("Unlock health vault first, then import CSV."); return; }
    try {
      const text = await file.text();
      const lines = text.trim().split(/\r?\n/);
      const header = lines[0].toLowerCase().split(",").map((x) => x.trim());
      const need = ["date", "sleep", "steps", "hrv", "glucose", "weight"];
      if (!need.every((n) => header.includes(n))) { setMsg("❌ CSV must have header: date,sleep,steps,hrv,glucose,weight"); return; }
      const idx = Object.fromEntries(need.map((n) => [n, header.indexOf(n)]));
      const imported: Day[] = [];
      for (const line of lines.slice(1)) {
        if (!line.trim()) continue;
        const c = line.split(",").map((x) => x.trim());
        const day = { date: c[idx.date], sleep: Number(c[idx.sleep]), steps: Number(c[idx.steps]), hrv: Number(c[idx.hrv]), glucose: Number(c[idx.glucose]), weight: Number(c[idx.weight]) };
        if (!/^\d{4}-\d{2}-\d{2}$/.test(day.date) || [day.sleep, day.steps, day.hrv, day.glucose, day.weight].some((n) => !Number.isFinite(n))) { setMsg("❌ Bad CSV row: " + line); return; }
        imported.push(day);
      }
      if (!imported.length) { setMsg("❌ CSV has no data rows."); return; }
      const merged = [...(daysState || []).filter((d) => !imported.some((i) => i.date === d.date)), ...imported].sort((a, b) => a.date.localeCompare(b.date));
      const enc = await encrypt(key, JSON.stringify(merged));
      localStorage.setItem("sealed_health_vault", JSON.stringify({ salt, iv: enc.iv, ct: enc.ct }));
      setCipher(enc.ct); setDays(merged);
      logAudit("Imported " + imported.length + " health days from CSV, re-encrypted on device");
      setMsg("✅ Imported " + imported.length + " days from CSV and re-encrypted on this device. No upload to any server.");
    } catch { setMsg("❌ Could not read that CSV file."); }
  }

  // Encrypted backup: the file holds only AES-GCM ciphertext. It still
  // can't be read without your password — there is no recovery backdoor.
  function exportBackup() {
    const v = localStorage.getItem("sealed_health_vault");
    if (!v) { setMsg("No health vault to back up yet — create one first."); return; }
    const backup = { type: "sealed-health-encrypted-backup", version: 1, exportedAt: new Date().toISOString(), crypto: "Web Crypto PBKDF2 (120000 rounds, SHA-256) + AES-GCM-256", note: "This backup can't be read without your vault password. Forgotten password = lost data.", vault: JSON.parse(v) };
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" }));
    a.download = "sealed-health-backup.json"; a.click(); URL.revokeObjectURL(a.href);
    logAudit("Encrypted backup exported");
    setMsg("✅ Encrypted backup downloaded. Keep it safe — it can't be read without your password, and if you forget the password the data is lost.");
  }
  async function importBackup(file: File) {
    try {
      const parsed = JSON.parse(await file.text());
      const v = parsed?.vault;
      if (parsed?.type !== "sealed-health-encrypted-backup" || !v?.salt || !v?.iv || !v?.ct) { setMsg("❌ That is not a Sealed Health encrypted backup file."); return; }
      localStorage.setItem("sealed_health_vault", JSON.stringify({ salt: v.salt, iv: v.iv, ct: v.ct }));
      setExists(true); setCipher(v.ct); setDays(null); setKey(null); setLastShare(null); setQr("");
      logAudit("Encrypted backup imported (vault locked)");
      setMsg("✅ Encrypted backup imported. Enter your vault password above and tap Unlock to restore your data.");
      document.getElementById("vault")?.scrollIntoView({ behavior: "smooth" });
    } catch { setMsg("❌ Could not read that backup file."); }
  }


  function downloadReceipt(r: { recipient: string; claims: Answer[]; createdAt: number; expiry: number; hash?: string; deviceFingerprint?: string; rawFieldsNotShared?: number }) {
    const score = 100 - r.claims.length - 4;
    const lines = [
      "SEALED — PROOF RECEIPT", "Share the answer, not the data.", "",
      "Recipient: " + r.recipient,
      "Created: " + new Date(r.createdAt).toLocaleString(),
      "Expires: " + new Date(r.expiry).toLocaleString(),
      "Disclosure Privacy Score (demo formula): " + score + "/100 (100 - approved answers - 4 mock-signature gap)",
      "Raw health fields shared: 0",
      "Raw health values NOT shared: " + (r.rawFieldsNotShared ?? "not recorded in this link"),
      "", "Approved fixed Yes/No answers:",
      ...r.claims.map((c) => "- " + c.label + ": " + (c.result ? "YES" : "NO")),
      "", "Not shared: exact sleep, steps, HRV, glucose, weight, dates, vault password.",
      "Anti-oracle: only fixed questions; no custom thresholds to narrow the real value.",
      "Mock device signature — demo only, real device/issuer signing is roadmap. No ZK claim.",
      r.hash ? "Proof hash (SHA-256): " + r.hash : "",
      r.deviceFingerprint ? "Device fingerprint: " + r.deviceFingerprint : "",
      "Live: https://sealed-mu.vercel.app/",
    ].filter(Boolean).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([lines], { type: "text/plain" }));
    a.download = "sealed-proof-receipt.txt"; a.click(); URL.revokeObjectURL(a.href);
    logAudit("Proof receipt downloaded for " + r.recipient);
  }

  // Private AI Health Explainer: sends ONLY the approved fixed-question
  // Yes/No answers to /api/ai. Raw sleep/steps/HRV/glucose/weight, dates and
  // the vault password never leave this device for the AI. If the AI key is
  // missing or free quota is finished, a labeled rule-based fallback answers.
  function aiFallback(answers: Answer[]) {
    const lines: Record<string, [string, string]> = {
      "sleep-7h": ["Sleep answer is YES: your 7-day average sleep met the 7-hour fixed question.", "Sleep answer is NO: your 7-day average sleep was under the 7-hour fixed question. A regular sleep time can help."],
      "steps-8000": ["Steps answer is YES: your 7-day average met the 8,000-step fixed question. Keep moving.", "Steps answer is NO: your 7-day average was under 8,000 steps. Short walks after meals can help."],
      "hrv-healthy": ["HRV answer is YES: your average met the healthy-HRV fixed question.", "HRV answer is NO: your average was under the healthy-HRV fixed question. Rest and sleep can help recovery."],
      "glucose-range": ["Glucose answer is YES: your average was inside the fixed in-range question.", "Glucose answer is NO: your average was outside the fixed in-range question. Please discuss personal advice with your doctor."],
    };
    return answers.map((a) => lines[a.id]?.[a.result ? 0 : 1] || "").filter(Boolean).join(" ")
      + " This explanation used only your approved Yes/No answers — the AI never saw your raw health values. This is general information, not medical diagnosis.";
  }
  async function explainWithAi() {
    if (!daysState) return;
    const answers: Answer[] = FIXED_QUESTIONS.filter((q) => approved.includes(q.id))
      .map((q) => ({ id: q.id, label: q.label, result: q.test(daysState) }));
    if (!answers.length) { setAiStatus("⚠️ Approve at least one fixed question above first — only approved Yes/No answers are sent to the AI."); setAiText(""); return; }
    setAiBusy(true); setAiText(""); setAiStatus("🤖 Asking AI with only " + answers.length + " approved Yes/No answer(s) — 0 raw values sent…");
    try {
      const r = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers: answers.map((a) => ({ id: a.id, result: a.result })), recipient: recipientState }),
      });
      const j = await r.json().catch(() => null);
      if (r.ok && j?.text) {
        setAiText(String(j.text));
        setAiStatus("🤖 Real AI reply · model: " + (j.model || "OpenRouter") + " · sent: " + (Array.isArray(j.sent) ? j.sent.join(", ") : "Yes/No only") + " · 0 raw values");
        logAudit("Private AI explainer used (" + answers.length + " approved Yes/No answers only, 0 raw values)");
      } else {
        setAiText(aiFallback(answers));
        setAiStatus("⚠️ Fallback rule text used — AI error: " + (j?.error || ("HTTP " + r.status)) + ". Still 0 raw values sent.");
        logAudit("Private AI explainer fallback used (" + answers.length + " approved Yes/No answers only)");
      }
    } catch {
      setAiText(aiFallback(answers));
      setAiStatus("⚠️ Fallback rule text used — AI route unreachable. Still 0 raw values sent.");
    } finally { setAiBusy(false); }
  }

  async function judgeDemo() {
    setPassword(DEMO_PASSWORD); setAckLost(true);
    await store(SAMPLE, DEMO_PASSWORD);
    const all = FIXED_QUESTIONS.map((q) => q.id);
    setRecipient("Doctor"); setApproved(all);
    await createShare(SAMPLE, "Doctor", all);
    setMsg("▶ Judge Demo done: 1) Sample vault encrypted with long demo password " + DEMO_PASSWORD + ". 2) All 4 fixed questions approved by user. 3) Answer encrypted with a one-time key in the share link — open the link: Doctor sees Yes/No only, no password. 4) Mock device signature shown. Lock the vault to hide everything.");
    document.getElementById("share")?.scrollIntoView({ behavior: "smooth" });
  }
  function revoke(id: string) {
    const next = shares.map((s) => s.id === id ? { ...s, revoked: true } : s);
    setShares(next); localStorage.setItem("sealed_health_shares", JSON.stringify(next));
    if (lastShare?.id === id) setLastShare({ ...lastShare, revoked: true });
    logAudit("Health share revoked");
    setMsg("🚫 Share marked revoked on this device. Note: a link already sent can still be opened until expiry — short expiry limits this; production needs a revocation registry checked by the recipient view.");
  }
  const shareStatus = (s: Share) => s.revoked ? "REVOKED" : Date.now() > s.expiry ? "EXPIRED" : "ACTIVE";

  return (
    <>
      {shareView && (
        <section className="card" id="share-view">
          <span className="pill" style={{ background: "#dbeafe", color: "#1e40af" }}>📩 Shared answer — recipient view</span>
          <h2>Yes/No answer shared with you</h2>
          {"error" in shareView ? <div className="bad"><b>{shareView.error}</b></div> : (
            <>
              <p className="note">This answer was encrypted separately with a one-time key in the link. You did <b>not</b> need the owner&apos;s vault password, and no raw health data is in this link.</p>
              {(shareView.expired || shareView.revoked || !shareView.signatureValid) && (
                <div className="bad"><b>{!shareView.signatureValid ? "❌ Signature INVALID — answer may have been changed. Do not trust it." : shareView.revoked ? "🚫 This share was revoked by the owner." : "⌛ This share has expired."}</b></div>
              )}
              <div className="answer-grid">{shareView.payload.answers.map((a) => <div key={a.id} className={"answer-card " + (a.result ? "yes" : "no")}><span>{a.label}</span><b>{a.result ? "YES ✓" : "NO ✕"}</b></div>)}</div>
              <div className="wow-grid recipient-wow">
                <div className="score-ring small-ring"><b>{100 - shareView.payload.answers.length - 4}</b><span>/100 Privacy Score*</span></div>
                <div className="wow-stat"><b>{shareView.payload.rawFieldsNotShared ?? "—"}</b><span>raw values NOT in this link</span></div>
                <div className="wow-stat"><b>0</b><span>exact sleep / steps / HRV / glucose / weight shared</span></div>
              </div>
              <p className="note"><b>Recipient sees:</b> approved Yes/No only. <b>Recipient never sees:</b> exact values, dates, vault password. *Demo score formula; −4 = mock device signature gap, honestly labeled.</p>
              <button className="btn ghost" onClick={() => downloadReceipt({ recipient: shareView.payload.recipient, claims: shareView.payload.answers, createdAt: shareView.payload.createdAt, expiry: shareView.payload.expiry, deviceFingerprint: shareView.payload.deviceFingerprint, rawFieldsNotShared: shareView.payload.rawFieldsNotShared })}>⬇ Download proof receipt</button>
              <p className="note">
                For: <b>{shareView.payload.recipient}</b> · Expires: {new Date(shareView.payload.expiry).toLocaleString()}<br />
                Mock device signature: <b>{shareView.signatureValid ? "✅ VALID" : "❌ INVALID"}</b> · Device fingerprint: {shareView.payload.deviceFingerprint}<br />
                <b>Mock device signature — demo only, real device/issuer signing is roadmap.</b> In production the wearable or issuer signs measurements at the source, so typed-in numbers cannot be passed off as device data.
              </p>
            </>
          )}
          <button className="btn ghost" onClick={() => { history.replaceState(null, "", window.location.pathname); setShareView(null); }}>Close shared answer</button>
        </section>
      )}

      <section className="card" id="vault">
        <span className="pill" style={{ background: "#d1fae5", color: "#065f46" }}>❤️ Health Data Sovereignty</span>
        <h2>Steps 1–2 · Import and encrypt</h2>
        <p className="note">Import sleep, steps, HRV, glucose and weight. Data is encrypted on <b>this device</b> and can&apos;t be read without your password. <b>Sample data is labeled.</b></p>
        <button className="btn green demo-cta" onClick={judgeDemo}>▶ Judge Demo — 60 seconds, one tap</button>
        <p className="small">One tap: sample vault → approve 4 fixed questions → encrypted answer link for Doctor. Demo password: <b>{DEMO_PASSWORD}</b>. Sample data is labeled demo data.</p>
        {msg && <div className="ok" style={{ marginBottom: 14 }}><b>{msg}</b></div>}
        {!daysState ? (
          <>
            <div className="warn"><b>🔒 Health vault {exists ? "exists and is locked" : "not created yet"}.</b><p className="note" style={{ margin: "8px 0 0" }}>Raw sleep / steps / HRV / glucose / weight are hidden. {exists ? "Enter your password to unlock." : "Create it with labeled sample Longevity Month data to demo."}</p></div>
            <label>Health vault password (minimum 12 characters for a new vault)</label>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={"Demo password: " + DEMO_PASSWORD} autoComplete="new-password" />
            <div style={{ background: "#e2e0f0", borderRadius: 999, height: 12, overflow: "hidden", marginTop: 10 }} aria-label="Password strength">
              <div style={{ width: strength.pct + "%", height: "100%", background: password.length < 12 ? "#d92d20" : strength.score >= 4 ? "#12805c" : "#f59e0b", transition: "width .2s" }} />
            </div>
            <p className="small">Password strength: <b>{strength.label}</b>. A short password like a name or date can be guessed — use a long passphrase. The password is never stored or sent anywhere.</p>
            <div className="warn">
              <b>⚠️ Forgotten password = lost data.</b>
              <p className="note" style={{ margin: "8px 0" }}>Your data can&apos;t be read without your password. There is no reset and no backdoor — if you forget it, the vault and any backup cannot be opened. Export an encrypted backup and keep your password safe.</p>
              <label style={{ display: "flex", gap: 10, alignItems: "flex-start", fontSize: 16, color: "#7a3a00" }}>
                <input type="checkbox" style={{ width: 22, height: 22, marginTop: 2 }} checked={ackLost} onChange={(e) => setAckLost(e.target.checked)} />
                <span>I understand: forgotten password means lost data.</span>
              </label>
            </div>
            {exists ? <button className="btn green" onClick={unlock}>Unlock health vault</button> : <button className="btn green" onClick={createSample}>Create health vault with sample data</button>}
            {exists && <button className="btn ghost" onClick={createSample}>Reset with sample data (new long password)</button>}
          </>
        ) : (
          <>
            <p className="note">Status: <b>🔓 Unlocked · {daysState.length} days · sample/demo data unless you edit it</b> <button className="btn red" onClick={lock}>Lock health vault</button></p>
            <div className="stats">
              {FIELDS.map((f) => <div className="stat" key={f.id}><b>{Math.round(avg(daysState, f.id) * 10) / 10}{f.unit}</b><span>7-day avg {f.label}</span></div>)}
            </div>
            <div className="tablewrap" style={{ marginTop: 16 }}><table>
              <thead><tr><th>Date</th>{FIELDS.map((f) => <th key={f.id}>{f.label}</th>)}<th></th></tr></thead>
              <tbody>{daysState.map((d) => <tr key={d.date}><td>{d.date}</td><td>{d.sleep}h</td><td>{d.steps}</td><td>{d.hrv}ms</td><td>{d.glucose}</td><td>{d.weight}kg</td><td><button className="btn ghost" style={{ margin: 0, padding: "8px 12px" }} onClick={() => setForm(d)}>Edit</button></td></tr>)}</tbody>
            </table></div>
            <h3>Add / edit a day</h3>
            <div className="grid">
              <div><label>Date</label><input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></div>
              {FIELDS.map((f) => <div key={f.id}><label>{f.label}</label><input type="number" step="any" value={form[f.id]} onChange={(e) => setForm({ ...form, [f.id]: Number(e.target.value) })} /></div>)}
            </div>
            <button className="btn" onClick={saveDay}>Save day (re-encrypt)</button>
            <h3>📥 Import health data (CSV)</h3>
            <p className="note">Real import, no upload: file is read and encrypted <b>on this device only</b>. Format: <b>date,sleep,steps,hrv,glucose,weight</b> — export from wearable/health app or spreadsheet.</p>
            <input type="file" accept=".csv,text/csv" onChange={(e) => { const f = e.target.files?.[0]; if (f) importCsv(f); e.target.value = ""; }} />
            <button className="btn ghost" onClick={downloadSampleCsv}>Download sample CSV</button>
          </>
        )}
        <h3>💾 Encrypted backup — make it back</h3>
        <p className="note">Download an encrypted backup file, then import it on this or another device and unlock with your password to restore. The backup file can&apos;t be read without your password — forgotten password still means lost data.</p>
        <button className="btn ghost" onClick={exportBackup}>Export encrypted backup</button>
        <label>Import encrypted backup</label>
        <input type="file" accept=".json,application/json" onChange={(e) => { const f = e.target.files?.[0]; if (f) importBackup(f); e.target.value = ""; }} />
        {cipher && <><h3>Stored AES-GCM ciphertext only</h3><p className="small">Web Crypto PBKDF2 (120,000 rounds) + AES-GCM-256. This is what is stored — it can&apos;t be read without your password.</p><div className="mono">{cipher.slice(0, 420)}…</div></>}
      </section>

      {daysState && (
        <section className="card" id="share">
          <h2>Steps 3–4 · Approve questions, share with doctor</h2>
          <p className="note">Only <b>fixed questions</b> can be answered, and you must <b>approve each question yourself</b>. There are no custom thresholds: asking “over 7 hours?” then “over 7.5 hours?” would narrow down your real sleep value, so repeated custom questions are not offered. The answer is encrypted with a <b>new one-time key in the share link</b> — the recipient never needs your vault password, and no raw fields are included.</p>
          <div className="wow-grid share-wow">
            <div className="score-ring small-ring"><b>{100 - approved.length - (approved.length ? 4 : 0)}</b><span>/100 Privacy Score*</span></div>
            <div className="wow-stat"><b>{daysState.length * FIELDS.length}</b><span>raw values NOT shared ({daysState.length} days × 5 fields)</span></div>
            <div className="wow-stat"><b>0</b><span>raw fields in link</span></div>
            <div className="wow-stat"><b>{approved.length}/4</b><span>fixed questions approved by you</span></div>
          </div>
          <label>Share with</label>
          <select value={recipientState} onChange={(e) => setRecipient(e.target.value)}><option>Doctor</option><option>Research</option><option>Family</option><option>Insurer</option></select>
          <label>Approve fixed questions (tick each one you allow)</label>
          <div className="grid">
            {FIXED_QUESTIONS.map((q) => (
              <button type="button" key={q.id} className="scenario" style={{ textAlign: "left", border: approved.includes(q.id) ? "3px solid #12805c" : undefined }} onClick={() => toggleQuestion(q.id)}>
                <b>{approved.includes(q.id) ? "✅ Approved: " : "⬜ Approve: "}{q.label}</b>
                <p className="small">Answer will be: <b>{q.test(daysState) ? "YES" : "NO"}</b>. {approved.includes(q.id) ? "This answer will be in the encrypted link." : "Not shared unless you tick it."}</p>
              </button>
            ))}
          </div>
          <div className="ai-card" id="ai-explainer">
            <span className="pill" style={{ background: "#ede9fe", color: "#5b21b6" }}>🤖 Private AI Health Explainer</span>
            <h3>AI explains — but AI never sees your raw data</h3>
            <p className="note">Tap explain and Sealed sends <b>only your approved Yes/No answers</b> to the AI. Exact sleep, steps, HRV, glucose, weight, dates and your password <b>never leave this device</b> for the AI. The server accepts only fixed-question IDs + Yes/No and builds the prompt itself.</p>
            <div className="mono">{approved.length ? JSON.stringify({ answers: FIXED_QUESTIONS.filter((q) => approved.includes(q.id)).map((q) => ({ id: q.id, result: q.test(daysState) })) }, null, 1) : "Approve a fixed question above — the exact Yes/No payload sent to AI will show here. Raw values sent: 0."}</div>
            <button className="btn" disabled={aiBusy || !approved.length} onClick={explainWithAi}>{aiBusy ? "🤖 AI thinking…" : "🤖 Explain my Yes/No answers with AI"}</button>
            {aiStatus && <p className="small"><b>{aiStatus}</b></p>}
            {aiText && <div className="ok"><b>AI explanation:</b><p style={{ margin: "8px 0 0", lineHeight: 1.6 }}>{aiText}</p></div>}
            <p className="small">Honest label: real AI reply via OpenRouter when <b>OPENROUTER_API_KEY</b> is set in Vercel and free quota remains; otherwise labeled fallback rule text. General information only, not medical diagnosis.</p>
          </div>
          <label>Permission expiry</label>
          <select value={expiryH} onChange={(e) => setExpiryH(Number(e.target.value))}><option value={1}>1 hour</option><option value={24}>24 hours</option><option value={168}>7 days</option><option value={720}>30 days</option></select>
          <button className="btn green" onClick={() => createShare()}>Create encrypted answer link + QR</button>
          {lastShare && (
            <div className="qrbox">
              <h3>❤️ Encrypted answer — for {lastShare.recipient} · {shareStatus(lastShare)}</h3>
              {qr && /* eslint-disable-next-line @next/next/no-img-element */ <img src={qr} alt="QR code for encrypted Sealed Health answer link" width={260} height={260} />}
              <p>{lastShare.claims.map((c) => <span key={c.id} className="pill" style={{ background: c.result ? "#d1fae5" : "#fee2e2", color: c.result ? "#065f46" : "#7a271a" }}>{c.label}: {c.result ? "YES" : "NO"}</span>)}</p>
              <p className="note">Mock device signature included · Device fingerprint: {lastShare.deviceFingerprint}<br /><b>Mock device signature — demo only, real device/issuer signing is roadmap.</b><br />Expires: {new Date(lastShare.expiry).toLocaleString()} · Anyone with the full link can open the answer until expiry — send it privately. Your vault password is not in the link.</p>
              {lastShare.link && <>
                <div className="mono">{lastShare.link}</div>
                <button className="btn" onClick={() => { navigator.clipboard?.writeText(lastShare.link || ""); setMsg("✅ Share link copied. Send it privately to " + lastShare.recipient + "."); }}>Copy share link</button>
                <a className="btn ghost" href={lastShare.link} target="_blank" rel="noreferrer">Open as recipient</a>
              </>}
              <button className="btn ghost" onClick={() => downloadReceipt(lastShare)}>⬇ Download proof receipt</button>
              {!lastShare.revoked && <button className="btn red" onClick={() => revoke(lastShare.id)}>Revoke this share</button>}
            </div>
          )}
          <h3>Your health shares ({shares.length})</h3>
          {shares.length === 0 && <p className="note">No shares yet.</p>}
          {shares.map((s) => <div className="row" key={s.id}><div><span className="pill">{shareStatus(s)}</span><b>{s.recipient}</b><div className="small">Approved questions: {s.claims.map((c) => c.label).join("; ") || "none"} · Expires {new Date(s.expiry).toLocaleString()}</div></div>{!s.revoked && <button className="btn red" onClick={() => revoke(s.id)}>Revoke</button>}</div>)}
        </section>
      )}

      <section className="card" id="audit">
        <h2>🧾 Audit log</h2>
        <p className="note">You can see who got permission, when it expires, and revoke it. Audit stays on this device; no company tracking.</p>
        {audit.length === 0 && <p className="note">No events yet. Run Judge Demo or create a share.</p>}
        {audit.map((a, i) => <div className="row" key={i}><div><b>{a.event}</b><div className="small">{new Date(a.at).toLocaleString()}</div></div></div>)}
      </section>

      {daysState && (
        <section className="card" id="research">
          <h2>Step 5 · Research bucket</h2>
          <p className="note">Join Longevity Month comparison/research without exposing raw data: only your <b>bucket</b> (range label) is compared with demo group average bucket, computed on your device.</p>
          <div className="grid">
            {(["sleep", "steps", "hrv", "glucose"] as FieldId[]).map((f) => {
              const mine = avg(daysState, f); const group = GROUP[f];
              const pct = Math.min(100, Math.max(8, (mine / (group * 1.4)) * 100));
              return <div className="scenario" key={f}><b>{FIELDS.find((x) => x.id === f)?.label}</b><p className="small">Your bucket: <b>{bucket(f, mine)}</b><br />Demo group bucket: <b>{bucket(f, group)}</b><br />Raw values sent to research: <b>none</b></p><div style={{ background: "#e2e0f0", borderRadius: 999, height: 14, overflow: "hidden" }}><div style={{ width: pct + "%", height: "100%", background: "#12805c" }} /></div><p className="small">Bar shows bucket position only, not a raw export.</p></div>;
            })}
          </div>
          <p className="small"><b>Honest prototype:</b> bucket comparison is computed locally against labeled demo group averages; production research would use secure aggregation / ZK so even buckets are protected. No medical diagnosis is made.</p>
        </section>
      )}
    </>
  );
}
