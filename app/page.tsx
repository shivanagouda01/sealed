"use client";
import { useEffect, useState } from "react";

type Profile = { name: string; dob: string; state: string; city: string; income: number; student: boolean; medicineTaken: boolean; healthNote: string };
type ProofPayload = { v: number; id: string; claimId: string; claimLabel: string; result: boolean; expiry: number; issuedAt: number; nonce: string; commitment: string; hash: string };
type Issued = ProofPayload & { revoked: boolean };
type Audit = { time: number; action: string; detail: string };

const emptyProfile: Profile = { name: "", dob: "2000-01-01", state: "Karnataka", city: "", income: 60000, student: true, medicineTaken: true, healthNote: "" };
const sampleProfile: Profile = { name: "Demo Person", dob: "2004-05-10", state: "Karnataka", city: "Belagavi", income: 65000, student: true, medicineTaken: true, healthNote: "Private note — never shared in a proof" };

function bytesToB64(bytes: Uint8Array) { let s = ""; bytes.forEach((b) => (s += String.fromCharCode(b))); return btoa(s); }
function b64ToBytes(b64: string) { const s = atob(b64); const out = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i); return out; }
function b64urlEncode(text: string) { return btoa(unescape(encodeURIComponent(text))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
function b64urlDecode(text: string) { const pad = text.length % 4 ? "=".repeat(4 - (text.length % 4)) : ""; return decodeURIComponent(escape(atob(text.replace(/-/g, "+").replace(/_/g, "/") + pad))); }
function hex(bytes: Uint8Array) { return Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join(""); }
async function sha256Hex(text: string) { const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)); return hex(new Uint8Array(buf)); }
async function deriveKey(password: string, salt: Uint8Array) {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt: salt as BufferSource, iterations: 120000, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
async function encryptText(key: CryptoKey, text: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv: iv as BufferSource }, key, new TextEncoder().encode(text));
  return { iv: bytesToB64(iv), ct: bytesToB64(new Uint8Array(ct)) };
}
async function decryptText(key: CryptoKey, ivB64: string, ctB64: string) {
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64ToBytes(ivB64) as BufferSource }, key, b64ToBytes(ctB64) as BufferSource);
  return new TextDecoder().decode(pt);
}
function age(dob: string) { const d = new Date(dob); const now = new Date(); let a = now.getFullYear() - d.getFullYear(); if (now < new Date(now.getFullYear(), d.getMonth(), d.getDate())) a--; return a; }

const CLAIMS = [
  { id: "age18", label: "Age is 18 or above", raw: (p: Profile) => p.dob, check: (p: Profile) => age(p.dob) >= 18, hidden: "Exact date of birth" },
  { id: "income50k", label: "Income above ₹50,000 / month", raw: (p: Profile) => String(p.income), check: (p: Profile) => p.income > 50000, hidden: "Exact income" },
  { id: "karnataka", label: "Lives in Karnataka", raw: (p: Profile) => p.state + "/" + p.city, check: (p: Profile) => p.state.trim().toLowerCase() === "karnataka", hidden: "City and full address" },
  { id: "student", label: "Is a student", raw: (p: Profile) => String(p.student), check: (p: Profile) => p.student, hidden: "College / enrollment details" },
  { id: "medicine", label: "Medicine taken today", raw: (p: Profile) => String(p.medicineTaken) + p.healthNote, check: (p: Profile) => p.medicineTaken, hidden: "Health note and medical details" },
];

export default function Page() {
  const [lang, setLang] = useState<"en" | "th">("en");
  const [tab, setTab] = useState("demo");
  const [form, setForm] = useState<Profile>(emptyProfile);
  const [password, setPassword] = useState("");
  const [profile, setProfile] = useState<Profile | null>(null);
  const [vaultKey, setVaultKey] = useState<CryptoKey | null>(null);
  const [vaultSalt, setVaultSalt] = useState("");
  const [cipherPreview, setCipherPreview] = useState("");
  const [vaultExists, setVaultExists] = useState(false);
  const [msg, setMsg] = useState("");
  const [claimId, setClaimId] = useState("age18");
  const [expiryMin, setExpiryMin] = useState(60);
  const [proofText, setProofText] = useState("");
  const [verifyInput, setVerifyInput] = useState("");
  const [verifyResult, setVerifyResult] = useState<any>(null);
  const [issued, setIssued] = useState<Issued[]>([]);
  const [audit, setAudit] = useState<Audit[]>([]);
  const [anonText, setAnonText] = useState("");
  const [anonCipher, setAnonCipher] = useState("");
  const [anonDecrypted, setAnonDecrypted] = useState("");
  const [demoStep, setDemoStep] = useState(0);

  const t = lang === "th"
    ? { badge: "แทร็ก Privacy & Data Sovereignty", title: "พิสูจน์ โดยไม่เปิดเผย", sub: "เก็บข้อมูลส่วนตัวแบบเข้ารหัสในเครื่องของคุณ แชร์เฉพาะข้อพิสูจน์เดียว เช่น อายุ 18+ โดยไม่เปิดเผยวันเกิดจริง", demo: "โหมดสาธิตสำหรับกรรมการ", vault: "ตู้นิรภัยของฉัน", create: "สร้างข้อพิสูจน์", verify: "ตรวจสอบข้อพิสูจน์" }
    : { badge: "Privacy & Data Sovereignty Track", title: "Prove Without Revealing", sub: "Store personal data encrypted on your own device. Share only a proof of one fact — age 18+, income, student status — never the raw document.", demo: "Judge Demo Mode", vault: "My Vault", create: "Create Proof", verify: "Verify Proof" };

  useEffect(() => {
    try {
      const v = localStorage.getItem("sealed_vault");
      if (v) { setVaultExists(true); setCipherPreview(JSON.parse(v).ct || ""); }
      setIssued(JSON.parse(localStorage.getItem("sealed_issued") || "[]"));
      setAudit(JSON.parse(localStorage.getItem("sealed_audit") || "[]"));
    } catch {}
  }, []);

  function addAudit(action: string, detail: string, base?: Audit[]) {
    const next = [{ time: Date.now(), action, detail }, ...(base || audit)].slice(0, 100);
    setAudit(next); localStorage.setItem("sealed_audit", JSON.stringify(next)); return next;
  }
  function saveIssued(next: Issued[]) { setIssued(next); localStorage.setItem("sealed_issued", JSON.stringify(next)); }

  async function createVaultWith(p: Profile, pw: string) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const key = await deriveKey(pw, salt);
    const enc = await encryptText(key, JSON.stringify(p));
    const stored = { salt: bytesToB64(salt), iv: enc.iv, ct: enc.ct, created: Date.now() };
    localStorage.setItem("sealed_vault", JSON.stringify(stored));
    setVaultExists(true); setCipherPreview(enc.ct); setVaultSalt(stored.salt); setVaultKey(key); setProfile(p); setForm(p);
    return key;
  }
  async function createVault() {
    if (!password || password.length < 4) { setMsg("Set a vault password (at least 4 characters)."); return; }
    if (!form.name.trim()) { setMsg("Enter your name first."); return; }
    await createVaultWith(form, password);
    addAudit("Vault created", "Profile encrypted with AES-GCM on this device");
    setMsg("✅ Vault created and unlocked. Only ciphertext is stored — see preview below.");
  }
  async function unlock() {
    try {
      const stored = JSON.parse(localStorage.getItem("sealed_vault") || "null");
      if (!stored) { setMsg("No vault found. Create one first."); return; }
      const key = await deriveKey(password, b64ToBytes(stored.salt));
      const plain = await decryptText(key, stored.iv, stored.ct);
      const p = JSON.parse(plain) as Profile;
      setVaultKey(key); setVaultSalt(stored.salt); setProfile(p); setForm(p); setCipherPreview(stored.ct);
      addAudit("Vault unlocked", "Correct password on this device");
      setMsg("✅ Vault unlocked.");
    } catch { setMsg("❌ Wrong password. AES-GCM decryption failed — data stays sealed."); addAudit("Unlock failed", "Wrong password attempt"); }
  }
  function lock() { setProfile(null); setVaultKey(null); setMsg("🔒 Vault locked. Raw data removed from screen."); addAudit("Vault locked", ""); }
  async function saveProfile() {
    if (!vaultKey || !vaultSalt) return;
    const enc = await encryptText(vaultKey, JSON.stringify(form));
    localStorage.setItem("sealed_vault", JSON.stringify({ salt: vaultSalt, iv: enc.iv, ct: enc.ct, created: Date.now() }));
    setProfile(form); setCipherPreview(enc.ct); setMsg("✅ Profile re-encrypted and saved as ciphertext only.");
  }

  async function issueProofFor(p: Profile, cid: string, minutes: number, baseIssued?: Issued[]) {
    const claim = CLAIMS.find((c) => c.id === cid)!;
    const nonce = hex(crypto.getRandomValues(new Uint8Array(12)));
    const commitment = await sha256Hex(claim.id + "|" + claim.raw(p) + "|" + nonce);
    const payload: Omit<ProofPayload, "hash"> = { v: 1, id: hex(crypto.getRandomValues(new Uint8Array(8))), claimId: claim.id, claimLabel: claim.label, result: claim.check(p), expiry: Date.now() + minutes * 60000, issuedAt: Date.now(), nonce, commitment };
    const hash = await sha256Hex(JSON.stringify(payload));
    const full: ProofPayload = { ...payload, hash };
    const text = "SEALED1." + b64urlEncode(JSON.stringify(full));
    saveIssued([{ ...full, revoked: false }, ...(baseIssued || issued)]);
    return { text, full };
  }
  async function createProof() {
    if (!profile) { setMsg("Unlock your vault first, then create a proof."); setTab("vault"); return; }
    const { text } = await issueProofFor(profile, claimId, expiryMin);
    setProofText(text); setVerifyInput(text);
    addAudit("Proof created", CLAIMS.find((c) => c.id === claimId)?.label || claimId);
    setMsg("✅ Proof created. It contains only Yes/No, expiry, nonce and hash commitment — no raw data.");
  }

  async function verifyProofText(text: string, baseIssued?: Issued[]) {
    try {
      const clean = text.trim().replace(/^SEALED1\./, "");
      const payload = JSON.parse(b64urlDecode(clean)) as ProofPayload;
      const { hash, ...rest } = payload as any;
      const recomputed = await sha256Hex(JSON.stringify(rest));
      const registry = baseIssued || issued;
      const record = registry.find((i) => i.id === payload.id);
      let status = "VALID";
      if (recomputed !== hash) status = "INVALID — TAMPERED";
      else if (record?.revoked) status = "REVOKED";
      else if (Date.now() > payload.expiry) status = "EXPIRED";
      else if (!payload.result) status = "VALID PROOF, CLAIM IS NO";
      return { status, payload };
    } catch { return { status: "INVALID — NOT A SEALED PROOF", payload: null }; }
  }
  async function verify() {
    const r = await verifyProofText(verifyInput);
    setVerifyResult(r);
    addAudit("Proof verified", r.status + (r.payload ? " · " + r.payload.claimLabel : ""));
  }
  function revoke(id: string) {
    const next = issued.map((i) => (i.id === id ? { ...i, revoked: true } : i));
    saveIssued(next); addAudit("Proof revoked", id.slice(0, 8));
    setMsg("🚫 Proof revoked. Verifying it now will show REVOKED on this device registry.");
  }
  async function copyText(text: string) { try { await navigator.clipboard.writeText(text); setMsg("📋 Copied."); } catch { setMsg("Select and copy manually."); } }

  async function encryptAnon() {
    if (!vaultKey) { setMsg("Unlock vault first to encrypt anonymous report."); return; }
    const enc = await encryptText(vaultKey, anonText);
    setAnonCipher("SEALED-REPORT." + b64urlEncode(JSON.stringify(enc)));
    addAudit("Anonymous report encrypted", "Ciphertext exported, plaintext not stored");
  }
  async function decryptAnon() {
    if (!vaultKey) { setMsg("Unlock vault first."); return; }
    try { const enc = JSON.parse(b64urlDecode(anonCipher.trim().replace(/^SEALED-REPORT\./, ""))); setAnonDecrypted(await decryptText(vaultKey, enc.iv, enc.ct)); }
    catch { setAnonDecrypted("❌ Cannot decrypt — wrong vault key or tampered ciphertext."); }
  }

  async function runDemo() {
    setDemoStep(1); setMsg("Demo Step 1/4: Creating encrypted vault for sample person…");
    await createVaultWith(sampleProfile, "demo1234");
    setPassword("demo1234");
    let a = addAudit("Demo vault created", "Sample person, clearly labeled demo data");
    setDemoStep(2); setMsg("Demo Step 2/4: Issuing Age 18+ proof — date of birth stays sealed…");
    const { text } = await issueProofFor(sampleProfile, "age18", 60, []);
    setProofText(text); setVerifyInput(text);
    setDemoStep(3); setMsg("Demo Step 3/4: Verifier checks proof…");
    const freshIssued: Issued[] = JSON.parse(localStorage.getItem("sealed_issued") || "[]");
    const r = await verifyProofText(text, freshIssued);
    setVerifyResult(r);
    setDemoStep(4);
    addAudit("Demo proof verified", r.status, a);
    setMsg("✅ Demo complete: Verifier saw Age 18+ = YES. Exact date of birth was never shared.");
    setTab("demo");
  }

  const claim = CLAIMS.find((c) => c.id === claimId)!;

  return (
    <main className="wrap">
      <div className="lang">
        <button className={lang === "en" ? "on" : ""} onClick={() => setLang("en")}>English</button>
        <button className={lang === "th" ? "on" : ""} onClick={() => setLang("th")}>ไทย</button>
      </div>
      <section className="hero">
        <span className="badge">🔐 SEALED · {t.badge}</span>
        <h1>{t.title}</h1>
        <p className="sub">{t.sub}</p>
        <div className="stats">
          <div className="stat"><b>AES-GCM</b><span>real encryption in browser</span></div>
          <div className="stat"><b>0 raw data</b><span>shared in a proof</span></div>
          <div className="stat"><b>Yes / No</b><span>only what verifier sees</span></div>
          <div className="stat"><b>Revoke</b><span>consent you control</span></div>
        </div>
        <button className="btn green" onClick={runDemo}>▶ {t.demo} — one tap</button>
        <p className="small">Honest prototype: hash-commitment selective disclosure with real Web Crypto. Not a full ZK-SNARK yet — roadmap below. No fake claims.</p>
      </section>

      {msg && <div className="card"><b>{msg}</b></div>}

      <nav className="tabs">
        {[["demo", "▶ " + t.demo], ["vault", "🔐 " + t.vault], ["create", "🧾 " + t.create], ["verify", "✅ " + t.verify], ["consent", "🛡️ Consent & Audit"], ["anon", "🕵️ Anonymous Report"], ["threat", "🎯 Threat Model"]].map(([id, label]) => (
          <button key={id} className={"tab" + (tab === id ? " on" : "")} onClick={() => setTab(id)}>{label}</button>
        ))}
      </nav>

      {tab === "demo" && (
        <section className="card">
          <h2>Judge Demo — 60 seconds</h2>
          <p className="note">Problem: Every KYC / age / income check forces people to share full documents. Companies store copies, leaks happen, data is over-shared forever.</p>
          <ol className="note">
            <li><b>Step 1:</b> Sample person data is encrypted into a vault (AES-GCM). {demoStep >= 1 ? "✅" : ""}</li>
            <li><b>Step 2:</b> Issue “Age 18+” proof. Date of birth is NOT in the proof. {demoStep >= 2 ? "✅" : ""}</li>
            <li><b>Step 3:</b> Verifier checks proof → VALID, Yes, expiry. {demoStep >= 3 ? "✅" : ""}</li>
            <li><b>Step 4:</b> Raw DOB, name, income, health note — never revealed. {demoStep >= 4 ? "✅" : ""}</li>
          </ol>
          <button className="btn green" onClick={runDemo}>▶ Run full demo now</button>
          {proofText && <><h3>Proof created in demo (share this, not the document)</h3><div className="mono">{proofText}</div><button className="btn ghost" onClick={() => copyText(proofText)}>Copy proof</button></>}
          {verifyResult?.payload && <div className={verifyResult.status.startsWith("VALID") ? "ok" : "bad"} style={{ marginTop: 14 }}><div className="big">{verifyResult.status}</div><p>{verifyResult.payload.claimLabel}: <b>{verifyResult.payload.result ? "YES" : "NO"}</b> · Expires {new Date(verifyResult.payload.expiry).toLocaleString()}</p><p>Not revealed: exact date of birth, name, income, city, health note.</p></div>}
          {cipherPreview && <><h3>What a server / company would see (ciphertext only)</h3><div className="mono">{cipherPreview.slice(0, 420)}…</div></>}
        </section>
      )}

      {tab === "vault" && (
        <section className="card">
          <h2>🔐 My Vault</h2>
          <p className="note">Password → PBKDF2 key derivation → AES-GCM encryption. Only ciphertext is stored in localStorage on this device. No backend, no server copy.</p>
          <div className="grid">
            <div><label>Full name</label><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Your name" /></div>
            <div><label>Date of birth</label><input type="date" value={form.dob} onChange={(e) => setForm({ ...form, dob: e.target.value })} /></div>
            <div><label>State</label><input value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} /></div>
            <div><label>City</label><input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} /></div>
            <div><label>Monthly income (₹)</label><input type="number" value={form.income} onChange={(e) => setForm({ ...form, income: Number(e.target.value) })} /></div>
            <div><label>Student?</label><select value={form.student ? "yes" : "no"} onChange={(e) => setForm({ ...form, student: e.target.value === "yes" })}><option value="yes">Yes, student</option><option value="no">No</option></select></div>
            <div><label>Medicine taken today?</label><select value={form.medicineTaken ? "yes" : "no"} onChange={(e) => setForm({ ...form, medicineTaken: e.target.value === "yes" })}><option value="yes">Yes</option><option value="no">No</option></select></div>
            <div><label>Private health note</label><input value={form.healthNote} onChange={(e) => setForm({ ...form, healthNote: e.target.value })} placeholder="Never shared in proofs" /></div>
          </div>
          <label>Vault password</label>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Demo password: demo1234" />
          <div>
            <button className="btn" onClick={createVault}>Create encrypted vault</button>
            <button className="btn ghost" onClick={unlock} disabled={!vaultExists}>Unlock vault</button>
            {profile && <button className="btn ghost" onClick={saveProfile}>Save changes (re-encrypt)</button>}
            {profile && <button className="btn red" onClick={lock}>Lock vault</button>}
          </div>
          <p className="note">Status: <b>{profile ? "🔓 Unlocked as " + profile.name + " · Age " + age(profile.dob) : vaultExists ? "🔒 Vault exists, locked" : "No vault yet"}</b></p>
          {cipherPreview && <><h3>Stored ciphertext preview — company/server sees only this</h3><div className="mono">{cipherPreview.slice(0, 520)}…</div></>}
        </section>
      )}

      {tab === "create" && (
        <section className="card">
          <h2>🧾 Create Proof</h2>
          <p className="note">Pick one fact. Proof contains only claim result (Yes/No), expiry, random nonce, and SHA-256 hash commitment. Raw value stays in your vault.</p>
          <label>Claim</label>
          <select value={claimId} onChange={(e) => setClaimId(e.target.value)}>{CLAIMS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select>
          <label>Expiry</label>
          <select value={expiryMin} onChange={(e) => setExpiryMin(Number(e.target.value))}><option value={10}>10 minutes</option><option value={60}>1 hour</option><option value={1440}>24 hours</option><option value={10080}>7 days</option></select>
          <p className="note">Will NOT reveal: <b>{claim.hidden}</b>. {profile ? "Your result: " + (claim.check(profile) ? "YES ✅" : "NO ❌") : "Unlock vault to create."}</p>
          <button className="btn green" onClick={createProof}>Create proof</button>
          {proofText && <><h3>Share this proof code / link text</h3><div className="mono">{proofText}</div><button className="btn ghost" onClick={() => copyText(proofText)}>Copy proof</button><button className="btn ghost" onClick={() => setTab("verify")}>Go to Verify →</button></>}
        </section>
      )}

      {tab === "verify" && (
        <section className="card">
          <h2>✅ Verify Proof</h2>
          <p className="note">Verifier pastes proof. They see only claim, Yes/No, expiry and hash. Try tamper test: change one character in the proof, verify again → INVALID.</p>
          <label>Proof code</label>
          <textarea value={verifyInput} onChange={(e) => setVerifyInput(e.target.value)} placeholder="SEALED1...." />
          <button className="btn green" onClick={verify}>Verify proof</button>
          {verifyResult && (verifyResult.payload ? (
            <div className={verifyResult.status.startsWith("VALID") ? "ok" : verifyResult.status === "EXPIRED" || verifyResult.status === "REVOKED" ? "warn" : "bad"} style={{ marginTop: 16 }}>
              <div className="big">{verifyResult.status}</div>
              <p><b>{verifyResult.payload.claimLabel}: {verifyResult.payload.result ? "YES" : "NO"}</b></p>
              <p>Expires: {new Date(verifyResult.payload.expiry).toLocaleString()}<br />Proof ID: {verifyResult.payload.id}<br />Hash commitment: <span className="mono" style={{ display: "block" }}>{verifyResult.payload.commitment}</span></p>
              <p><b>Raw data NOT revealed:</b> exact date of birth, exact income, full address/city, college details, health note, password, vault contents.</p>
            </div>
          ) : <div className="bad" style={{ marginTop: 16 }}><div className="big">{verifyResult.status}</div></div>)}
        </section>
      )}

      {tab === "consent" && (
        <section className="card">
          <h2>🛡️ Consent, Revoke & Audit</h2>
          <p className="note">You control every proof: expiry at creation, revoke anytime. Revocation is checked against this device registry in this prototype; production version publishes revocation list / on-chain registry.</p>
          <h3>Issued proofs ({issued.length})</h3>
          {issued.length === 0 && <p className="note">No proofs yet. Create one or run demo.</p>}
          {issued.map((i) => (
            <div className="row" key={i.id}>
              <div><span className="pill">{i.revoked ? "REVOKED" : Date.now() > i.expiry ? "EXPIRED" : "ACTIVE"}</span><b>{i.claimLabel}: {i.result ? "YES" : "NO"}</b><div className="small">ID {i.id.slice(0, 10)} · Expires {new Date(i.expiry).toLocaleString()}</div></div>
              {!i.revoked && <button className="btn red" onClick={() => revoke(i.id)}>Revoke</button>}
            </div>
          ))}
          <h3>Audit log</h3>
          {audit.length === 0 && <p className="note">No activity yet.</p>}
          {audit.map((a, idx) => <div className="row" key={idx}><div><b>{a.action}</b><div className="small">{a.detail}</div></div><span className="small">{new Date(a.time).toLocaleTimeString()}</span></div>)}
        </section>
      )}

      {tab === "anon" && (
        <section className="card">
          <h2>🕵️ Anonymous Report</h2>
          <p className="note">Whistleblowing / sensitive report: encrypt message with your vault key, export only ciphertext. Plaintext is not stored.</p>
          <label>Secret message</label>
          <textarea value={anonText} onChange={(e) => setAnonText(e.target.value)} placeholder="Write report here…" />
          <button className="btn" onClick={encryptAnon}>Encrypt report</button>
          {anonCipher && <><h3>Encrypted report (safe to share)</h3><div className="mono">{anonCipher}</div><button className="btn ghost" onClick={() => copyText(anonCipher)}>Copy ciphertext</button><button className="btn ghost" onClick={decryptAnon}>Decrypt with my vault key</button></>}
          {anonDecrypted && <div className="ok" style={{ marginTop: 14 }}>{anonDecrypted}</div>}
        </section>
      )}

      {tab === "threat" && (
        <section className="card">
          <h2>🎯 Threat Model — honest scope</h2>
          <div className="grid">
            <div><h3>We protect from</h3><ul><li>Companies over-collecting KYC documents</li><li>Data leaks of stored document copies</li><li>Over-sharing: age check revealing full DOB + address</li><li>Proofs living forever — expiry + revoke</li></ul></div>
            <div><h3>How it works</h3><ul><li>PBKDF2 password → AES-GCM vault on device</li><li>SHA-256 hash commitment + nonce per proof</li><li>Verifier sees Yes/No, expiry, hash only</li><li>Tampering breaks proof hash → INVALID</li></ul></div>
            <div><h3>What we do NOT claim</h3><ul><li>Not a full ZK-SNARK yet</li><li>Issuer trust / government ID verification is roadmap</li><li>Revocation registry is local in prototype</li><li>Roadmap: ZK proofs, DID credentials, on-chain revocation</li></ul></div>
          </div>
          <p className="note"><b>Why now:</b> AI + digital KYC means more copies of identity data everywhere. Sealed flips it: data stays with the person, only proofs travel.</p>
        </section>
      )}

      <p className="small" style={{ textAlign: "center" }}>Sealed · ETHChiangmai & Longevity Hackathon 2026 · Privacy & Data Sovereignty · Demo data is clearly labeled · No backend, no keys, data stays on device</p>
    </main>
  );
}
