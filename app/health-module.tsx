"use client";
import { useEffect, useState } from "react";
import QRCode from "qrcode";

type Day = { date: string; sleep: number; steps: number; hrv: number; glucose: number; weight: number };
type Share = { id: string; recipient: string; fields: string[]; claims: { label: string; result: boolean }[]; permittedRaw: Record<string, number>; hidden: string[]; createdAt: number; expiry: number; revoked: boolean; hash: string };
const FIELDS = [
  { id: "sleep", label: "Sleep (hours)", unit: "h" },
  { id: "steps", label: "Steps", unit: "" },
  { id: "hrv", label: "HRV (ms)", unit: "ms" },
  { id: "glucose", label: "Glucose (mg/dL)", unit: "mg/dL" },
  { id: "weight", label: "Weight (kg)", unit: "kg" },
] as const;
type FieldId = typeof FIELDS[number]["id"];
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
async function deriveKey(pw: string, salt: Uint8Array) {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pw), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt: salt as BufferSource, iterations: 120000, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
async function encrypt(key: CryptoKey, text: string) { const iv = crypto.getRandomValues(new Uint8Array(12)); const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv: iv as BufferSource }, key, new TextEncoder().encode(text)); return { iv: b64(iv), ct: b64(new Uint8Array(ct)) }; }
async function decrypt(key: CryptoKey, iv: string, ct: string) { return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(iv) as BufferSource }, key, unb64(ct) as BufferSource)); }
async function sha(text: string) { const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)); return Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, "0")).join(""); }
const avg = (d: Day[], f: FieldId) => d.reduce((a, x) => a + x[f], 0) / Math.max(1, d.length);
function bucket(f: FieldId, v: number) {
  if (f === "sleep") return v >= 7.5 ? "7.5h+ (great)" : v >= 7 ? "7–7.5h (good)" : v >= 6 ? "6–7h (ok)" : "under 6h (low)";
  if (f === "steps") return v >= 10000 ? "10,000+ (active)" : v >= 8000 ? "8,000–10,000 (good)" : v >= 5000 ? "5,000–8,000 (ok)" : "under 5,000 (low)";
  if (f === "hrv") return v >= 55 ? "55ms+ (healthy)" : v >= 45 ? "45–55ms (ok)" : "under 45ms (low)";
  if (f === "glucose") return v >= 70 && v <= 110 ? "70–110 (in range)" : v <= 140 ? "111–140 (watch)" : "140+ (high)";
  return "weight bucket hidden";
}

export default function HealthModule() {
  const [password, setPassword] = useState("");
  const [daysState, setDays] = useState<Day[] | null>(null);
  const [key, setKey] = useState<CryptoKey | null>(null);
  const [salt, setSalt] = useState("");
  const [cipher, setCipher] = useState("");
  const [exists, setExists] = useState(false);
  const [msg, setMsg] = useState("");
  const [form, setForm] = useState<Day>({ date: "2026-12-26", sleep: 7.3, steps: 8600, hrv: 55, glucose: 99, weight: 67.7 });
  const [recipientState, setRecipient] = useState("Doctor");
  const [fieldsState, setFields] = useState<FieldId[]>(["sleep", "steps"]);
  const [expiryH, setExpiryH] = useState(24);
  const [shares, setShares] = useState<Share[]>([]);
  const [qr, setQr] = useState("");
  const [lastShare, setLastShare] = useState<Share | null>(null);
  const [audit, setAudit] = useState<{ at: number; event: string }[]>([]);
  function logAudit(event: string) {
    try {
      const next = [{ at: Date.now(), event }, ...JSON.parse(localStorage.getItem("sealed_health_audit") || "[]")].slice(0, 50);
      localStorage.setItem("sealed_health_audit", JSON.stringify(next)); setAudit(next);
    } catch {}
  }
  useEffect(() => {
    try {
      const v = localStorage.getItem("sealed_health_vault");
      if (v) { setExists(true); setCipher(JSON.parse(v).ct || ""); }
      setShares(JSON.parse(localStorage.getItem("sealed_health_shares") || "[]"));
      setAudit(JSON.parse(localStorage.getItem("sealed_health_audit") || "[]"));
    } catch {}
  }, []);
  async function store(data: Day[], pw: string, existingSalt?: string) {
    const s = existingSalt ? unb64(existingSalt) : crypto.getRandomValues(new Uint8Array(16));
    const k = await deriveKey(pw, s);
    const enc = await encrypt(k, JSON.stringify(data));
    localStorage.setItem("sealed_health_vault", JSON.stringify({ salt: b64(s), iv: enc.iv, ct: enc.ct }));
    setKey(k); setSalt(b64(s)); setCipher(enc.ct); setExists(true); setDays(data);
  }
  async function createSample() {
    if (password.length < 4) { setMsg("Set a health vault password (at least 4 characters). Demo: demo1234"); return; }
    await store(SAMPLE, password);
    logAudit("Health vault created with labeled sample data, encrypted on device"); setMsg("✅ Sample Longevity Month health data encrypted with AES-GCM on this device. Only ciphertext is stored.");
  }
  async function unlock() {
    try {
      const v = JSON.parse(localStorage.getItem("sealed_health_vault") || "null");
      if (!v) { setMsg("No health vault yet — create one with sample data first."); return; }
      const k = await deriveKey(password, unb64(v.salt));
      const data = JSON.parse(await decrypt(k, v.iv, v.ct)) as Day[];
      setKey(k); setSalt(v.salt); setCipher(v.ct); setDays(data);
      logAudit("Health vault unlocked on device"); setMsg("✅ Health vault unlocked. Raw data is shown only to you, on this device.");
    } catch { setMsg("❌ Wrong password. AES-GCM decryption failed — health data stays sealed."); }
  }
  function lock() { logAudit("Health vault locked"); setDays(null); setKey(null); setPassword(""); setLastShare(null); setQr(""); setMsg("🔒 Health vault locked. Sleep, steps, HRV, glucose and weight removed from screen."); }
  async function saveDay() {
    if (!daysState || !key) return;
    const next = [...daysState.filter((d) => d.date !== form.date), form].sort((a, b) => a.date.localeCompare(b.date));
    const enc = await encrypt(key, JSON.stringify(next));
    localStorage.setItem("sealed_health_vault", JSON.stringify({ salt, iv: enc.iv, ct: enc.ct }));
    setCipher(enc.ct); setDays(next); setMsg("✅ Day saved and re-encrypted. No server copy.");
  }
  function toggleField(f: FieldId) { setFields((p) => p.includes(f) ? p.filter((x) => x !== f) : [...p, f]); }
  async function createShare(daysOverride?: Day[], recipientOverride?: string, fieldsOverride?: FieldId[]) {
    const days = daysOverride || daysState;
    const recipient = recipientOverride || recipientState;
    const fields = fieldsOverride !== undefined ? fieldsOverride : fieldsState;
    if (!days?.length) { setMsg("Unlock health vault first."); return; }
    const latest = days[days.length - 1];
    const claims = [
      { label: "Slept 7h+ (7-day average)", result: avg(days, "sleep") >= 7 },
      { label: "Steps 8,000+ (7-day average)", result: avg(days, "steps") >= 8000 },
      { label: "HRV healthy (45ms+ average)", result: avg(days, "hrv") >= 45 },
      { label: "Glucose in range (70–110 average)", result: avg(days, "glucose") >= 70 && avg(days, "glucose") <= 110 },
    ];
    const permittedRaw: Record<string, number> = {};
    fields.forEach((f) => { permittedRaw[f + "_latest"] = latest[f]; permittedRaw[f + "_7day_avg"] = Math.round(avg(days, f) * 10) / 10; });
    const hidden = FIELDS.filter((f) => !fieldsState.includes(f.id)).map((f) => f.label);
    const base = { id: Array.from(crypto.getRandomValues(new Uint8Array(6))).map((x) => x.toString(16).padStart(2, "0")).join(""), recipient, fields, claims, permittedRaw, hidden, createdAt: Date.now(), expiry: Date.now() + expiryH * 3600000, revoked: false };
    const share: Share = { ...base, hash: await sha(JSON.stringify(base)) };
    const next = [share, ...shares];
    setShares(next); localStorage.setItem("sealed_health_shares", JSON.stringify(next)); setLastShare(share);
    const card = "SEALED HEALTH SHARE\nFor: " + recipient + "\nExpires: " + new Date(share.expiry).toLocaleString() + "\nClaims: " + claims.map((c) => c.label + " = " + (c.result ? "YES" : "NO")).join("; ") + "\nPermitted raw fields only: " + (fields.join(", ") || "none") + " " + JSON.stringify(permittedRaw) + "\nHidden: " + (hidden.join(", ") || "none") + "\nHash: " + share.hash;
    try { setQr(await QRCode.toDataURL(card, { width: 260, margin: 2 })); } catch { setQr(""); }
    logAudit("Permission share created for " + recipient + " (claims" + (fields.length ? " + permitted: " + fields.join(", ") : " only") + ", expires " + new Date(share.expiry).toLocaleString() + ")"); setMsg("✅ Permission share created for " + recipient + ". They see Yes/No claims" + (fields.length ? " + only permitted fields: " + fields.join(", ") : " only — no raw fields") + ". Hidden: " + (hidden.join(", ") || "none") + ".");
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
  async function judgeDemo() {
    setPassword("demo1234");
    await store(SAMPLE, "demo1234");
    setRecipient("Doctor"); setFields([]);
    await createShare(SAMPLE, "Doctor", []);
    setMsg("▶ Judge Demo done: 1) Sample Longevity Month vault encrypted on this device (password demo1234). 2) Doctor share created with Yes/No claims only — no raw fields. 3) Scroll to Research comparison: bucket only, raw never leaves. Lock the vault to hide everything.");
    document.getElementById("share")?.scrollIntoView({ behavior: "smooth" });
  }
  function revoke(id: string) { const next = shares.map((s) => s.id === id ? { ...s, revoked: true } : s); setShares(next); localStorage.setItem("sealed_health_shares", JSON.stringify(next)); if (lastShare?.id === id) setLastShare({ ...lastShare, revoked: true }); logAudit("Health share revoked"); setMsg("🚫 Health share revoked. Recipient permission is cancelled on this device registry."); }
  const shareStatus = (s: Share) => s.revoked ? "REVOKED" : Date.now() > s.expiry ? "EXPIRED" : "ACTIVE";
  return (
    <>
      <section className="card" id="vault">
        <span className="pill" style={{ background: "#d1fae5", color: "#065f46" }}>❤️ Health Data Sovereignty</span>
        <h2>Your health data. Your permission.</h2>
        <p className="note">Longevity Month data — movement, sleep, HRV, glucose, weight — encrypted on <b>your device</b> (PBKDF2 + AES-GCM, same as Sealed vault). Share only Yes/No claims or fields you permit, for a limited time, revoke anytime. <b>Sample data is clearly labeled demo data.</b></p>
        <button className="btn green demo-cta" onClick={judgeDemo}>▶ Judge Demo — 60 seconds, one tap</button><p className="small">One tap: sample vault → Doctor share (claims only) → research bucket. Demo password: demo1234. Sample data is labeled demo data.</p>{msg && <div className="ok" style={{ marginBottom: 14 }}><b>{msg}</b></div>}
        {!daysState ? (
          <>
            <div className="warn"><b>🔒 Health vault {exists ? "exists and is locked" : "not created yet"}.</b><p className="note" style={{ margin: "8px 0 0" }}>Raw sleep / steps / HRV / glucose / weight are hidden. {exists ? "Enter password to unlock." : "Create it with labeled sample Longevity Month data to demo."}</p></div>
            <label>Health vault password</label>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Demo password: demo1234" />
            {exists ? <button className="btn green" onClick={unlock}>Unlock health vault</button> : <button className="btn green" onClick={createSample}>Create health vault with sample data</button>}
            {exists && <button className="btn ghost" onClick={createSample}>Reset with sample data</button>}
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
        {cipher && <><h3>Stored ciphertext only — server/company sees this</h3><div className="mono">{cipher.slice(0, 420)}…</div></>}
      </section>

      {daysState && (
        <section className="card" id="share">
          <h2>🛡️ Permission sharing — Doctor / Research / Family / Insurer</h2>
          <p className="note">Recipient always gets <b>Yes/No claims only</b>: Slept 7h+, Steps 8,000+, HRV healthy, Glucose in range. Raw fields are included <b>only if you tick them</b>. Set expiry, revoke anytime.</p>
          <label>Share with</label>
          <select value={recipientState} onChange={(e) => setRecipient(e.target.value)}><option>Doctor</option><option>Research</option><option>Family</option><option>Insurer</option></select>
          <label>Permit raw fields (unticked = hidden)</label>
          <div className="grid">
            {FIELDS.map((f) => <button type="button" key={f.id} className="scenario" style={{ textAlign: "left", border: fieldsState.includes(f.id) ? "3px solid #12805c" : undefined }} onClick={() => toggleField(f.id)}><b>{fieldsState.includes(f.id) ? "✅ Permit " : "🔒 Hide "}{f.label}</b><p className="small">{fieldsState.includes(f.id) ? "Latest + 7-day average will be in share card." : "Raw value stays on your device."}</p></button>)}
          </div>
          <label>Permission expiry</label>
          <select value={expiryH} onChange={(e) => setExpiryH(Number(e.target.value))}><option value={1}>1 hour</option><option value={24}>24 hours</option><option value={168}>7 days</option><option value={720}>30 days</option></select>
          <button className="btn green" onClick={() => createShare()}>Create permission share + QR</button>
          {lastShare && (
            <div className="qrbox">
              <h3>❤️ Health share card — for {lastShare.recipient} · {shareStatus(lastShare)}</h3>
              {qr && /* eslint-disable-next-line @next/next/no-img-element */ <img src={qr} alt="QR code for Sealed health share card" width={240} height={240} />}
              <p>{lastShare.claims.map((c) => <span key={c.label} className="pill" style={{ background: c.result ? "#d1fae5" : "#fee2e2", color: c.result ? "#065f46" : "#7a271a" }}>{c.label}: {c.result ? "YES" : "NO"}</span>)}</p>
              <p className="note">Permitted raw: <b>{Object.keys(lastShare.permittedRaw).length ? JSON.stringify(lastShare.permittedRaw) : "none — claims only"}</b><br />Hidden raw: <b>{lastShare.hidden.join(", ") || "none"}</b><br />Expires: {new Date(lastShare.expiry).toLocaleString()} · Hash: {lastShare.hash.slice(0, 16)}…</p>
              {!lastShare.revoked && <button className="btn red" onClick={() => revoke(lastShare.id)}>Revoke this share</button>}
            </div>
          )}
          <h3>Your health shares ({shares.length})</h3>
          {shares.length === 0 && <p className="note">No shares yet.</p>}
          {shares.map((s) => <div className="row" key={s.id}><div><span className="pill">{shareStatus(s)}</span><b>{s.recipient}</b><div className="small">Permitted: {s.fields.join(", ") || "claims only"} · Hidden: {s.hidden.join(", ") || "none"} · Expires {new Date(s.expiry).toLocaleString()}</div></div>{!s.revoked && <button className="btn red" onClick={() => revoke(s.id)}>Revoke</button>}</div>)}
        </section>
      )}

      <section className="card" id="audit">
        <h2>🧾 Audit log — every share, on your device</h2>
        <p className="note">You can see who got permission, when it expires, and revoke it. Audit stays on this device; no company tracking.</p>
        {audit.length === 0 && <p className="note">No events yet. Run Judge Demo or create a share.</p>}
        {audit.map((a, i) => <div className="row" key={i}><div><b>{a.event}</b><div className="small">{new Date(a.at).toLocaleString()}</div></div></div>)}
      </section>

      {daysState && (
        <section className="card" id="research">
          <h2>🔬 Research comparison — bucket only, raw never leaves</h2>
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
