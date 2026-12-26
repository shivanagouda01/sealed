"use client";
import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import HealthModule from "./health-module";

type Profile = { name: string; dob: string; state: string; city: string; income: number; student: boolean; medicineTaken: boolean; healthNote: string };
type IssuerId = "bank" | "college" | "govt";
type Credential = { issuer: IssuerId; issuerLabel: string; claimId: string; claimLabel: string; result: boolean; holderHint: string; issuedAt: number; credExpiry: number; credHash: string; signature: string; pubJwk: JsonWebKey; keyFingerprint: string };
type ProofPayload = { v: number; id: string; claimId: string; claimLabel: string; result: boolean; expiry: number; issuedAt: number; nonce: string; commitment: string; hash: string; challenge?: string; holderHint?: string; oneTime?: boolean; trust?: "self" | "issuer"; credential?: Credential };
const ISSUERS: { id: IssuerId; icon: string; label: string; checks: string; claims: string[] }[] = [
  { id: "bank", icon: "🏦", label: "Bank", checks: "Bank checks salary slip / bank statement / Aadhaar once at account opening or loan time, then signs.", claims: ["income50k", "bank"] },
  { id: "college", icon: "🎓", label: "College", checks: "College checks student ID / enrollment once, then signs.", claims: ["student"] },
  { id: "govt", icon: "🪪", label: "Government ID issuer", checks: "Government issuer checks Aadhaar / passport once, then signs. Real life: DigiLocker / government DID issuer.", claims: ["age18", "karnataka"] },
];
function issuerForClaim(cid: string): IssuerId | null { const f = ISSUERS.find((i) => i.claims.includes(cid)); return f ? f.id : null; }
function issuerLabel(id: string) { return ISSUERS.find((i) => i.id === id)?.label || id; }
type Issued = ProofPayload & { revoked: boolean; used?: boolean };
type Audit = { time: number; action: string; detail: string };
type Verification = { time: number; status: string; claimLabel: string; proofId: string };
const SCENARIOS = [
  { id: "age18", icon: "🍺", title: "Age check — bar / shop", who: "Shop asks: 18+? Government ID issuer checked DOB once and signed — shop sees only Yes.", hides: "Exact date of birth, name, address" },
  { id: "student", icon: "🎓", title: "Student discount", who: "Store asks: student? College checked student ID once and signed.", hides: "College, enrollment no., marks" },
  { id: "income50k", icon: "🏠", title: "Income check — loan / rent", who: "Landlord asks: income above ₹50k? Bank checked income once and signed.", hides: "Exact salary, employer, bank details" },
  { id: "medicine", icon: "💊", title: "Medicine taken — family", who: "Family asks: medicine taken today?", hides: "Health note, diagnosis, full record" },
  { id: "bank", icon: "🏦", title: "Bank account opening / loan check", who: "Bank asks: income above limit + age 18+ + city? Normal way: salary slip, bank statement and Aadhaar copies stored by the bank. Sealed way: proof shows only Income above limit YES + Age 18+ YES.", hides: "Salary slip, bank statement, account number, exact income, exact date of birth" },
];

const emptyProfile: Profile = { name: "", dob: "2000-01-01", state: "Karnataka", city: "", income: 60000, student: true, medicineTaken: true, healthNote: "" };
const sampleProfile: Profile = { name: "Demo Person", dob: "2004-05-10", state: "Karnataka", city: "Belagavi", income: 65000, student: true, medicineTaken: true, healthNote: "Private note — never shared in a proof" };

function bytesToB64(bytes: Uint8Array) { let s = ""; bytes.forEach((b) => (s += String.fromCharCode(b))); return btoa(s); }
function b64ToBytes(b64: string) { const s = atob(b64); const out = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i); return out; }
function b64urlEncode(text: string) { return btoa(unescape(encodeURIComponent(text))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
function b64urlDecode(text: string) { const pad = text.length % 4 ? "=".repeat(4 - (text.length % 4)) : ""; return decodeURIComponent(escape(atob(text.replace(/-/g, "+").replace(/_/g, "/") + pad))); }
function hex(bytes: Uint8Array) { return Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join(""); }
async function sha256Hex(text: string) { const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)); return hex(new Uint8Array(buf)); }
async function holderHintFor(p: Profile) { const deviceHash = (await sha256Hex(navigator.userAgent + "|" + navigator.language + "|" + screen.width + "x" + screen.height)).slice(0, 6); return (p.name.trim()[0] || "?").toUpperCase() + "••• · device " + deviceHash; }
function credentialMessage(c: Omit<Credential, "credHash" | "signature" | "pubJwk" | "keyFingerprint">) { return JSON.stringify({ issuer: c.issuer, claimId: c.claimId, claimLabel: c.claimLabel, result: c.result, holderHint: c.holderHint, issuedAt: c.issuedAt, credExpiry: c.credExpiry }); }
// Demo issuer keys: ECDSA P-256 keypair generated in browser. Private key stays on the
// (simulated) issuer side in this demo and is NEVER put in a proof. Only the public key
// + signature travel with the credential, so any verifier can check the signature.
async function demoIssuerKeypair(issuer: IssuerId) {
  const storeKey = "sealed_demo_issuer_keys";
  let all: any = {};
  try { all = JSON.parse(localStorage.getItem(storeKey) || "{}"); } catch {}
  if (all[issuer]?.privJwk && all[issuer]?.pubJwk) {
    const priv = await crypto.subtle.importKey("jwk", all[issuer].privJwk, { name: "ECDSA", namedCurve: "P-256" }, true, ["sign"]);
    return { priv, pubJwk: all[issuer].pubJwk as JsonWebKey };
  }
  const kp = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const pubJwk = await crypto.subtle.exportKey("jwk", kp.publicKey);
  const privJwk = await crypto.subtle.exportKey("jwk", kp.privateKey);
  all[issuer] = { pubJwk, privJwk };
  try { localStorage.setItem(storeKey, JSON.stringify(all)); } catch {}
  return { priv: kp.privateKey, pubJwk };
}
async function signCredential(p: Profile, cid: string, issuer: IssuerId): Promise<Credential> {
  const claim = CLAIMS.find((c) => c.id === cid)!;
  const base = { issuer, issuerLabel: issuerLabel(issuer), claimId: claim.id, claimLabel: claim.label, result: claim.check(p), holderHint: await holderHintFor(p), issuedAt: Date.now(), credExpiry: Date.now() + 365 * 24 * 3600 * 1000 };
  const credHash = await sha256Hex(credentialMessage(base));
  const { priv, pubJwk } = await demoIssuerKeypair(issuer);
  const sigBuf = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, priv, new TextEncoder().encode(credHash));
  const keyFingerprint = (await sha256Hex((pubJwk.x || "") + "|" + (pubJwk.y || ""))).slice(0, 12);
  return { ...base, credHash, signature: bytesToB64(new Uint8Array(sigBuf)), pubJwk, keyFingerprint };
}
async function verifyCredentialSignature(cred: Credential): Promise<boolean> {
  try {
    if (!cred || !ISSUERS.some((i) => i.id === cred.issuer)) return false;
    const expectedHash = await sha256Hex(credentialMessage(cred));
    if (expectedHash !== cred.credHash) return false;
    const pub = await crypto.subtle.importKey("jwk", cred.pubJwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    return await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, pub, b64ToBytes(cred.signature) as BufferSource, new TextEncoder().encode(cred.credHash));
  } catch { return false; }
}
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
  { id: "bank", label: "Bank check: Income above ₹50,000/month AND Age 18+", raw: (p: Profile) => String(p.income) + "|" + p.dob, check: (p: Profile) => p.income > 50000 && age(p.dob) >= 18, hidden: "Salary slip, bank statement, account number, exact income, exact date of birth" },
];

export type Portal = "home" | "user" | "verifier" | "issuer" | "demo" | "health";
export default function SealedApp({ initialTab = "demo", portal = "home" }: { initialTab?: string; portal?: Portal }) {
  const [lang, setLang] = useState<"en" | "th">("en");
  const [tab, setTab] = useState(initialTab);
  const [form, setForm] = useState<Profile>(emptyProfile);
  const [password, setPassword] = useState("");
  const [profile, setProfile] = useState<Profile | null>(null);
  const [vaultKey, setVaultKey] = useState<CryptoKey | null>(null);
  const [vaultSalt, setVaultSalt] = useState("");
  const [cipherPreview, setCipherPreview] = useState("");
  const [vaultExists, setVaultExists] = useState(false);
  const [msg, setMsg] = useState("");
  const [claimId, setClaimId] = useState("age18");
  const [expiryMin, setExpiryMin] = useState(2);
  const [verifierChallenge, setVerifierChallenge] = useState("");
  const [challengeInput, setChallengeInput] = useState("");
  const [codeError, setCodeError] = useState("");
  const [nowTick, setNowTick] = useState(Date.now());
  const [secondCheck, setSecondCheck] = useState<any>(null);
  const [proofText, setProofText] = useState("");
  const [verifyInput, setVerifyInput] = useState("");
  const [verifyResult, setVerifyResult] = useState<any>(null);
  const [issued, setIssued] = useState<Issued[]>([]);
  const [audit, setAudit] = useState<Audit[]>([]);
  const [anonText, setAnonText] = useState("");
  const [anonCipher, setAnonCipher] = useState("");
  const [anonDecrypted, setAnonDecrypted] = useState("");
  const [demoStep, setDemoStep] = useState(0);
  const [qrUrl, setQrUrl] = useState("");
  const [shareLink, setShareLink] = useState("");
  const [lastProof, setLastProof] = useState<ProofPayload | null>(null);
  const [verifications, setVerifications] = useState<Verification[]>([]);
  const [scenarioTitle, setScenarioTitle] = useState("");
  const [replacingVault, setReplacingVault] = useState(false);
  const [credentials, setCredentials] = useState<Credential[]>([]);
  const [trustMode, setTrustMode] = useState<"issuer" | "self">("issuer");
  const [issuerPick, setIssuerPick] = useState<IssuerId>("govt");
  const [issuerClaim, setIssuerClaim] = useState("age18");
  const [proofPin, setProofPin] = useState("");
  const [proofPinError, setProofPinError] = useState("");
  const [lockoutUntil, setLockoutUntil] = useState(0);
  const [wrongAttempts, setWrongAttempts] = useState(0);
  const [lastActivity, setLastActivity] = useState(Date.now());
  const lastActivityRef = useRef(Date.now());
  const profileRef = useRef<Profile | null>(null);

  const t = lang === "th"
    ? { badge: "แทร็ก Privacy & Data Sovereignty", title: "พิสูจน์ โดยไม่เปิดเผย", sub: "เก็บข้อมูลส่วนตัวแบบเข้ารหัสในเครื่องของคุณ แชร์เฉพาะข้อพิสูจน์เดียว เช่น อายุ 18+ โดยไม่เปิดเผยวันเกิดจริง", demo: "โหมดสาธิตสำหรับกรรมการ", vault: "ตู้นิรภัยของฉัน", create: "สร้างข้อพิสูจน์", verify: "ตรวจสอบข้อพิสูจน์" }
    : { badge: "Privacy & Data Sovereignty Track", title: "Prove Without Revealing", sub: "Store personal data encrypted on your own device. Share only a proof of one fact — age 18+, income, student status — never the raw document.", demo: "Judge Demo Mode", vault: "My Vault", create: "Create Proof", verify: "Verify Proof" };

  useEffect(() => {
    const tick = setInterval(() => setNowTick(Date.now()), 1000);
    try {
      let ch = localStorage.getItem("sealed_verifier_challenge") || "";
      if (!/^\d{4}$/.test(ch)) { ch = String(Math.floor(1000 + Math.random() * 9000)); localStorage.setItem("sealed_verifier_challenge", ch); }
      setVerifierChallenge(ch);
      const v = localStorage.getItem("sealed_vault");
      if (v) { setVaultExists(true); setCipherPreview(JSON.parse(v).ct || ""); }
      const usedIds: string[] = JSON.parse(localStorage.getItem("sealed_used_proofs") || "[]"); setIssued((JSON.parse(localStorage.getItem("sealed_issued") || "[]") as Issued[]).map((i) => ({ ...i, used: i.used || usedIds.includes(i.id) })));
      setAudit(JSON.parse(localStorage.getItem("sealed_audit") || "[]"));
      setVerifications(JSON.parse(localStorage.getItem("sealed_verifications") || "[]"));
      setCredentials(JSON.parse(localStorage.getItem("sealed_credentials") || "[]"));
      setLockoutUntil(Number(localStorage.getItem("sealed_lockout_until") || 0));
      setWrongAttempts(Number(localStorage.getItem("sealed_wrong_attempts") || 0));
      const tabHash = window.location.hash.replace("#", "");
      if (["vault", "create", "consent", "anon", "verify", "issuer", "demo", "why", "threat", "business"].includes(tabHash)) setTab(tabHash);
      const m = window.location.hash.match(/proof=([^&]+)/);
      if (m && portal !== "verifier") { window.location.replace("/verifier" + window.location.hash); return; }
      if (m) {
        const text = decodeURIComponent(m[1]);
        setVerifyInput(text); setProofText(text); setTab("verify");
        setTimeout(async () => {
          const r = await verifyProofText(text, JSON.parse(localStorage.getItem("sealed_issued") || "[]"));
          setVerifyResult(r); recordVerification(r);
          setMsg("🔗 Proof link opened — auto-verified below. Raw data was not in the link.");
        }, 300);
      }
    } catch {}
    return () => clearInterval(tick);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function addAudit(action: string, detail: string, base?: Audit[]) {
    const next = [{ time: Date.now(), action, detail }, ...(base || audit)].slice(0, 100);
    setAudit(next); localStorage.setItem("sealed_audit", JSON.stringify(next)); return next;
  }
  function saveIssued(next: Issued[]) { setIssued(next); localStorage.setItem("sealed_issued", JSON.stringify(next)); }
  const lockoutRemainingSec = Math.max(0, Math.ceil((lockoutUntil - nowTick) / 1000));
  const autoLockRemainingSec = profile ? Math.max(0, Math.ceil((lastActivity + 120000 - nowTick) / 1000)) : 0;
  const autoLockCountdown = Math.floor(autoLockRemainingSec / 60) + ":" + String(autoLockRemainingSec % 60).padStart(2, "0");
  function touchActivity() {
    const t = Date.now();
    if (t - lastActivityRef.current > 4000) { lastActivityRef.current = t; setLastActivity(t); }
  }
  function resetWrongAttempts() {
    setWrongAttempts(0); setLockoutUntil(0);
    try { localStorage.removeItem("sealed_wrong_attempts"); localStorage.removeItem("sealed_lockout_until"); } catch {}
  }
  // 3 wrong vault passwords/PINs (unlock or proof PIN) -> 60-second lockout.
  // Persisted in localStorage so reloading the page does not reset it.
  function registerWrongAttempt(): number {
    let n = 0;
    try { n = Number(localStorage.getItem("sealed_wrong_attempts") || 0) + 1; } catch { n = wrongAttempts + 1; }
    if (n >= 3) {
      const until = Date.now() + 60000;
      setLockoutUntil(until); setWrongAttempts(0);
      try { localStorage.setItem("sealed_lockout_until", String(until)); localStorage.setItem("sealed_wrong_attempts", "0"); } catch {}
      addAudit("Vault lockout", "3 wrong password/PIN attempts — locked for 60 seconds");
      return 60;
    }
    setWrongAttempts(n);
    try { localStorage.setItem("sealed_wrong_attempts", String(n)); } catch {}
    return 0;
  }
  function lockoutMessage() {
    return "🔒 Too many wrong passwords. Vault is locked for " + lockoutRemainingSec + " more second" + (lockoutRemainingSec === 1 ? "" : "s") + " — wait, then try again. This stops someone with your phone guessing your PIN.";
  }
  // Auto-lock: vault locks itself after 2 minutes with no activity.
  useEffect(() => { profileRef.current = profile; }, [profile]);
  useEffect(() => {
    if (!profile) return;
    lastActivityRef.current = Date.now(); setLastActivity(Date.now());
    const onActivity = () => touchActivity();
    window.addEventListener("pointerdown", onActivity);
    window.addEventListener("keydown", onActivity);
    window.addEventListener("touchstart", onActivity);
    const check = setInterval(() => {
      if (profileRef.current && Date.now() - lastActivityRef.current >= 120000) {
        lockVault("⏰ Vault auto-locked after 2 minutes of no activity. If someone takes your phone, they cannot use your vault — unlock with your password to continue.");
      }
    }, 1000);
    return () => { window.removeEventListener("pointerdown", onActivity); window.removeEventListener("keydown", onActivity); window.removeEventListener("touchstart", onActivity); clearInterval(check); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!profile]);
  function saveCredentials(next: Credential[]) { setCredentials(next); localStorage.setItem("sealed_credentials", JSON.stringify(next)); }
  function credentialFor(cid: string, list?: Credential[]) { return (list || credentials).find((c) => c.claimId === cid && c.credExpiry > Date.now()); }
  async function obtainCredential(p: Profile, cid: string, issuer?: IssuerId) {
    const iss = issuer || issuerForClaim(cid);
    if (!iss) return null;
    const cred = await signCredential(p, cid, iss);
    const existing: Credential[] = JSON.parse(localStorage.getItem("sealed_credentials") || "[]");
    saveCredentials([cred, ...existing.filter((c) => c.claimId !== cid)]);
    addAudit("Issuer signed credential", cred.issuerLabel + " signed: " + cred.claimLabel + " = " + (cred.result ? "YES" : "NO"));
    return cred;
  }
  async function issuerSignNow() {
    if (!profile) { setMsg("Unlock your vault first. Then the issuer checks your document once and signs — in this demo the document check is simulated, the ECDSA signature is real."); setTab("vault"); return; }
    if (!ISSUERS.find((i) => i.id === issuerPick)?.claims.includes(issuerClaim)) { setMsg("⚠️ " + issuerLabel(issuerPick) + " does not issue that claim. Bank signs income, College signs student, Government ID issuer signs age / Karnataka."); return; }
    const cred = await obtainCredential(profile, issuerClaim, issuerPick);
    if (cred) setMsg("✅ Issuer-verified credential signed by " + cred.issuerLabel + ": " + cred.claimLabel + " = " + (cred.result ? "YES" : "NO") + ". Now create a proof — verifier will see Issuer-verified ✓, not self-claimed.");
  }
  function recordVerification(r: any) {
    if (!r) return;
    setVerifications((prev) => {
      const next = [{ time: Date.now(), status: r.status, claimLabel: r.payload?.claimLabel || "Unknown proof", proofId: r.payload?.id || "" }, ...prev].slice(0, 100);
      localStorage.setItem("sealed_verifications", JSON.stringify(next)); return next;
    });
  }
  function rotateChallenge() {
    const ch = String(Math.floor(1000 + Math.random() * 9000));
    localStorage.setItem("sealed_verifier_challenge", ch); setVerifierChallenge(ch); return ch;
  }
  function usedProofIds(): string[] { try { return JSON.parse(localStorage.getItem("sealed_used_proofs") || "[]"); } catch { return []; } }
  const remainingMs = lastProof ? lastProof.expiry - nowTick : 0;
  const countdown = lastProof ? (remainingMs <= 0 ? "EXPIRED" : Math.floor(remainingMs / 60000) + ":" + String(Math.floor((remainingMs % 60000) / 1000)).padStart(2, "0")) : "";
  async function makeQrAndLink(text: string) {
    const link = window.location.origin + "/verifier#proof=" + encodeURIComponent(text);
    setShareLink(link);
    try { setQrUrl(await QRCode.toDataURL(link, { width: 280, margin: 2, color: { dark: "#17142b", light: "#ffffff" } })); } catch { setQrUrl(""); }
    return link;
  }
  function downloadFile(name: string, content: string, type = "text/plain") {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const a = document.createElement("a"); a.href = url; a.download = name; a.click(); URL.revokeObjectURL(url);
  }
  function proofCardText() {
    if (!lastProof) return proofText;
    return ["SEALED — PROOF CARD", "Prove Without Revealing", "", "Claim: " + lastProof.claimLabel, "Result: " + (lastProof.result ? "YES" : "NO"), "Expires: " + new Date(lastProof.expiry).toLocaleString(), "Proof ID: " + lastProof.id, "Trust: " + (lastProof.trust === "issuer" && lastProof.credential ? "Issuer-verified ✓ signed by " + lastProof.credential.issuerLabel + " (ECDSA P-256, key " + lastProof.credential.keyFingerprint + ")" : "Self-claimed (not verified) — typed by the person, verifier can reject"), "One-time use: YES — second verification shows ALREADY USED", "Verifier challenge: " + (lastProof.challenge || "-"), "Holder hint: " + (lastProof.holderHint || "-") + " — verifier: ask person to unlock vault live on their own phone; if they cannot, do not accept (borrowed/stolen phone check)", "Holder protection: PIN required for every proof, vault auto-locks after proof, 3 wrong PINs = 60s lockout", "SHA-256 commitment: " + lastProof.commitment, "Nonce: " + lastProof.nonce, "", "Share link: " + shareLink, "", "Proof code:", proofText, "", "Raw data NOT in this proof: name, exact DOB, exact income, address, health note.", "Honest prototype: hash-commitment selective disclosure, not a full ZK-SNARK yet."].join("\n");
  }

  async function createVaultWith(p: Profile, pw: string) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const key = await deriveKey(pw, salt);
    const enc = await encryptText(key, JSON.stringify(p));
    const stored = { salt: bytesToB64(salt), iv: enc.iv, ct: enc.ct, created: Date.now() };
    localStorage.setItem("sealed_vault", JSON.stringify(stored));
    setVaultExists(true); setCipherPreview(enc.ct); setVaultSalt(stored.salt); setVaultKey(key); setProfile(p); setForm(p);
    lastActivityRef.current = Date.now(); setLastActivity(Date.now());
    return key;
  }
  async function createVault() {
    if (!password || password.length < 4) { setMsg("Set a vault password (at least 4 characters)."); return; }
    if (!form.name.trim()) { setMsg("Enter your name first."); return; }
    await createVaultWith(form, password); setReplacingVault(false);
    addAudit("Vault created", "Profile encrypted with AES-GCM on this device");
    setMsg("✅ Vault created and unlocked. Only ciphertext is stored — see preview below.");
  }
  async function unlock() {
    if (lockoutRemainingSec > 0) { setMsg(lockoutMessage()); return; }
    try {
      const stored = JSON.parse(localStorage.getItem("sealed_vault") || "null");
      if (!stored) { setMsg("No vault found. Create one first."); return; }
      const key = await deriveKey(password, b64ToBytes(stored.salt));
      const plain = await decryptText(key, stored.iv, stored.ct);
      const p = JSON.parse(plain) as Profile;
      setVaultKey(key); setVaultSalt(stored.salt); setProfile(p); setForm(p); setCipherPreview(stored.ct); setReplacingVault(false);
      resetWrongAttempts();
      lastActivityRef.current = Date.now(); setLastActivity(Date.now());
      addAudit("Vault unlocked", "Correct password on this device");
      setMsg("✅ Vault unlocked. It auto-locks after 2 minutes of no activity, and after every proof.");
    } catch {
      const lockedFor = registerWrongAttempt();
      setMsg(lockedFor ? "❌ Wrong password 3 times. 🔒 Vault locked for 60 seconds — guessing is blocked." : "❌ Wrong password. AES-GCM decryption failed — data stays sealed. " + (2 - wrongAttempts) + " more wrong attempt(s) before a 60-second lockout.");
      addAudit("Unlock failed", "Wrong password attempt");
    }
  }
  function lockVault(reason?: string, keepProofPin = false) {
    setProfile(null); profileRef.current = null; setVaultKey(null); setVaultSalt(""); setForm(emptyProfile); setPassword("");
    if (!keepProofPin) setProofPin("");
    setAnonText(""); setAnonDecrypted(""); setReplacingVault(false);
    setMsg(reason || "🔒 Vault locked. Raw data removed from screen. Someone with your phone still needs your password to prove anything.");
    try {
      const prev: Audit[] = JSON.parse(localStorage.getItem("sealed_audit") || "[]");
      const next = [{ time: Date.now(), action: "Vault locked", detail: reason ? reason.slice(0, 90) : "Manual lock" }, ...prev].slice(0, 100);
      setAudit(next); localStorage.setItem("sealed_audit", JSON.stringify(next));
    } catch {}
  }
  function lock() { lockVault(); }
  // Real PIN check: re-derive the key from the entered PIN and try to decrypt the
  // stored vault. No password is stored anywhere to compare against — if AES-GCM
  // decryption works, the PIN is correct. Wrong PIN = no proof.
  async function verifyProofPin(pin: string): Promise<boolean> {
    try {
      const stored = JSON.parse(localStorage.getItem("sealed_vault") || "null");
      if (!stored || !profile) return false;
      const key = await deriveKey(pin, b64ToBytes(stored.salt));
      const plain = await decryptText(key, stored.iv, stored.ct);
      const p = JSON.parse(plain) as Profile;
      return p.name === profile.name && p.dob === profile.dob;
    } catch { return false; }
  }
  async function saveProfile() {
    if (!vaultKey || !vaultSalt) return;
    const enc = await encryptText(vaultKey, JSON.stringify(form));
    localStorage.setItem("sealed_vault", JSON.stringify({ salt: vaultSalt, iv: enc.iv, ct: enc.ct, created: Date.now() }));
    setProfile(form); setCipherPreview(enc.ct); setMsg("✅ Profile re-encrypted and saved as ciphertext only.");
  }

  async function issueProofFor(p: Profile, cid: string, minutes: number, baseIssued?: Issued[], challenge?: string, credential?: Credential | null) {
    const claim = CLAIMS.find((c) => c.id === cid)!;
    const nonce = hex(crypto.getRandomValues(new Uint8Array(12)));
    const commitment = await sha256Hex(claim.id + "|" + claim.raw(p) + "|" + nonce);
    const holderHint = await holderHintFor(p);
    const cred = credential && credential.claimId === cid && credential.result === claim.check(p) && credential.holderHint === holderHint ? credential : null;
    const payload: Omit<ProofPayload, "hash"> = { v: 3, id: hex(crypto.getRandomValues(new Uint8Array(8))), claimId: claim.id, claimLabel: claim.label, result: claim.check(p), expiry: Date.now() + minutes * 60000, issuedAt: Date.now(), nonce, commitment, challenge: challenge || verifierChallenge || localStorage.getItem("sealed_verifier_challenge") || "", holderHint, oneTime: true, trust: cred ? "issuer" : "self", ...(cred ? { credential: cred } : {}) };
    const hash = await sha256Hex(JSON.stringify(payload));
    const full: ProofPayload = { ...payload, hash };
    const text = "SEALED1." + b64urlEncode(JSON.stringify(full));
    saveIssued([{ ...full, revoked: false }, ...(baseIssued || issued)]);
    setLastProof(full); await makeQrAndLink(text);
    return { text, full };
  }
  async function createProof() {
    if (!profile) { setMsg("Unlock your vault first, then create a proof."); setTab("vault"); return; }
    if (!/^\d{4}$/.test(challengeInput.trim())) {
      const err = "⚠️ Enter the verifier's 4-digit code first — in the big box at the top of this Create Proof tab. Ask the shop / bank verifier screen for this code. Without the code, no proof is created. This stops sharing an old Yes proof with a friend.";
      setCodeError(err); setMsg(err);
      document.getElementById("verifier-code-input")?.focus();
      document.getElementById("verifier-code-box")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setCodeError("");
    if (lockoutRemainingSec > 0) { setProofPinError(lockoutMessage()); setMsg(lockoutMessage()); return; }
    if (!proofPin) {
      const err = "🔑 Enter your vault PIN / password in STEP 3 below first. Unlocking once is not enough — every proof needs your PIN, so a friend who takes your unlocked phone still cannot prove as you.";
      setProofPinError(err); setMsg(err);
      document.getElementById("proof-pin-input")?.focus();
      document.getElementById("proof-pin-box")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    const pinOk = await verifyProofPin(proofPin);
    if (!pinOk) {
      const lockedFor = registerWrongAttempt();
      const err = lockedFor ? "❌ Wrong PIN 3 times. 🔒 Locked for 60 seconds — no proof created." : "❌ Wrong vault PIN — no proof created. Only the real owner who knows the PIN can create a proof on this phone. " + (2 - wrongAttempts) + " more wrong attempt(s) before a 60-second lockout.";
      setProofPinError(err); setMsg(err); addAudit("Proof PIN failed", "Wrong PIN entered in Create Proof — no proof created");
      if (lockedFor) lockVault("🔒 Vault locked: 3 wrong PIN attempts. Wait 60 seconds, then unlock with your password.");
      return;
    }
    setProofPinError(""); resetWrongAttempts();
    const usedChallenge = challengeInput.trim();
    let cred: Credential | null = null;
    if (trustMode === "issuer") {
      cred = credentialFor(claimId) || null;
      if (!cred) {
        const iss = issuerForClaim(claimId);
        if (!iss) { setMsg("⚠️ No issuer signs this claim in the demo (medicine is self-claimed / family). Switch to Self-claimed, or pick Age / Income / Student / Bank / Karnataka for issuer-verified."); return; }
        setMsg("🏛️ No " + issuerLabel(iss) + " signature yet for this claim. Go to the Issuer tab: issuer checks your document once and signs. Anyone typing age 18 themselves is only self-claimed — that is why this step exists.");
        setIssuerPick(iss); setIssuerClaim(claimId); setTab("issuer"); return;
      }
    }
    const { text } = await issueProofFor(profile, claimId, expiryMin, undefined, usedChallenge, cred);
    setProofText(text); setVerifyInput(text); setVerifyResult(null); setChallengeInput("");
    addAudit("Proof created", CLAIMS.find((c) => c.id === claimId)?.label || claimId);
    // Auto-lock immediately after a proof: the QR stays on screen to show the
    // verifier, but the vault seals itself so the next proof needs unlock + PIN again.
    lockVault("✅ One-time " + (cred ? "Issuer-verified ✓ proof (signed by " + cred.issuerLabel + ")" : "Self-claimed (not verified) proof") + " created for verifier challenge " + usedChallenge + ". 🔒 Vault auto-locked now — show the QR below to the verifier. Next proof needs unlock + PIN again, so someone taking your phone cannot keep proving as you.");
  }

  async function verifyProofText(text: string, baseIssued?: Issued[]) {
    try {
      const clean = text.trim().replace(/^SEALED1\./, "");
      const payload = JSON.parse(b64urlDecode(clean)) as ProofPayload;
      const { hash, ...rest } = payload as any;
      const recomputed = await sha256Hex(JSON.stringify(rest));
      const registry = baseIssued || issued;
      const record = registry.find((i) => i.id === payload.id);
      const currentChallenge = localStorage.getItem("sealed_verifier_challenge") || verifierChallenge;
      let status = "VALID";
      let sigValid: boolean | null = null;
      if (payload.trust === "issuer") {
        sigValid = payload.credential ? await verifyCredentialSignature(payload.credential) : false;
        const c = payload.credential;
        if (!c || !sigValid || c.claimId !== payload.claimId || c.result !== payload.result || c.holderHint !== payload.holderHint || c.credExpiry <= Date.now()) sigValid = false;
      }
      if (recomputed !== hash) status = "INVALID — TAMPERED";
      else if (payload.trust === "issuer" && !sigValid) status = "INVALID — ISSUER SIGNATURE FAILED";
      else if (record?.revoked) status = "REVOKED";
      else if (Date.now() > payload.expiry) status = "EXPIRED";
      else if (payload.oneTime && usedProofIds().includes(payload.id)) status = "ALREADY USED";
      else if (!payload.challenge || payload.challenge !== currentChallenge) status = "INVALID — WRONG CHALLENGE";
      else if (!payload.result) status = "VALID PROOF, CLAIM IS NO";
      if (status.startsWith("VALID") && payload.oneTime) {
        localStorage.setItem("sealed_used_proofs", JSON.stringify([payload.id, ...usedProofIds()].slice(0, 200)));
        const reg: Issued[] = JSON.parse(localStorage.getItem("sealed_issued") || "[]");
        saveIssued(reg.map((i) => (i.id === payload.id ? { ...i, used: true } : i)));
        rotateChallenge();
      }
      return { status, payload, sigValid, trust: payload.trust || "self" };
    } catch { return { status: "INVALID — NOT A SEALED PROOF", payload: null, sigValid: null, trust: "self" }; }
  }
  async function verify() {
    const r = await verifyProofText(verifyInput);
    setVerifyResult(r); recordVerification(r); if (r.payload) setLastProof(r.payload);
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
    setPassword("demo1234"); setProofPin("demo1234"); setProofPinError("");
    let a = addAudit("Demo vault created", "Sample person, clearly labeled demo data");
    setDemoStep(2); setMsg("Demo Step 2/4: Government ID issuer checked DOB once and signs credential (real ECDSA signature), then Age 18+ proof — date of birth stays sealed…");
    const demoCred = await obtainCredential(sampleProfile, "age18", "govt");
    const demoChallenge = rotateChallenge(); setChallengeInput(demoChallenge);
    const { text } = await issueProofFor(sampleProfile, "age18", 2, [], demoChallenge, demoCred);
    setProofText(text); setVerifyInput(text);
    setDemoStep(3); setMsg("Demo Step 3/4: Verifier checks proof…");
    const freshIssued: Issued[] = JSON.parse(localStorage.getItem("sealed_issued") || "[]");
    const r = await verifyProofText(text, freshIssued);
    setVerifyResult(r); recordVerification(r);
    const again = await verifyProofText(text, freshIssued);
    setSecondCheck(again); recordVerification(again);
    setDemoStep(4);
    addAudit("Demo proof verified", r.status, a);
    setChallengeInput("");
    setTab("demo");
    // Demo PIN stays visible in the demo PIN field below (demo1234, sample data only),
    // but the vault auto-locks exactly like a real proof.
    lockVault("✅ Demo complete: Issuer-verified ✓ (signed by Government ID issuer, signature VALID). Verifier saw Age 18+ = YES, DOB never shared. Sharing test: same proof again → " + again.status + ". 🔒 Vault auto-locked after the proof — and in real use every proof needs your PIN, so a friend who takes your phone cannot prove as you.", true);
  }

  async function runScenario(sc: typeof SCENARIOS[number]) {
    setScenarioTitle(sc.title); setClaimId(sc.id); setTab("demo");
    await createVaultWith(sampleProfile, "demo1234"); setPassword("demo1234"); setProofPin("demo1234"); setProofPinError("");
    const scIss = issuerForClaim(sc.id);
    const scCred = scIss ? await obtainCredential(sampleProfile, sc.id, scIss) : null;
    const scChallenge = rotateChallenge(); setChallengeInput(scChallenge);
    const { text } = await issueProofFor(sampleProfile, sc.id, (sc.id === "age18" || sc.id === "student" || sc.id === "bank") ? 2 : 10, [], scChallenge, scCred);
    setProofText(text); setVerifyInput(text);
    const fresh: Issued[] = JSON.parse(localStorage.getItem("sealed_issued") || "[]");
    const r = await verifyProofText(text, fresh);
    setVerifyResult(r); recordVerification(r);
    const again2 = await verifyProofText(text, fresh);
    setSecondCheck(again2); recordVerification(again2); setDemoStep(4);
    addAudit("Scenario demo", sc.title + " → " + r.status);
    setChallengeInput("");
    lockVault("✅ " + sc.title + ": " + (scCred ? "Issuer-verified ✓ signed by " + scCred.issuerLabel + ", signature VALID. " : "Self-claimed (not verified) — family/medicine demo. ") + "Verifier saw only YES/NO. Hidden: " + sc.hides + ". Sharing this Yes to a friend → " + again2.status + ". 🔒 Vault auto-locked after the proof (demo PIN demo1234 shown in the PIN field below).", true);
  }
  const fieldsNotShared = issued.length * 7;
  const validCount = verifications.filter((v) => v.status.startsWith("VALID")).length;
  const fraudAlerts = verifications.filter((v) => !v.status.startsWith("VALID"));
  const fraudByType = (needle: string) => fraudAlerts.filter((v) => v.status.includes(needle)).length;
  const claim = CLAIMS.find((c) => c.id === claimId)!;
  const trustBadge = (r: any) => !r?.payload ? null : r.payload.trust === "issuer" && r.payload.credential ? (
    <p><span className="pill" style={{ background: r.sigValid ? "#d1fae5" : "#fee2e2", color: r.sigValid ? "#065f46" : "#7a271a" }}>{r.sigValid ? "🏛️ Issuer-verified ✓ signed by " + r.payload.credential.issuerLabel + " — signature VALID" : "🏛️ Issuer signature INVALID — do not accept"}</span><br /><span className="small">ECDSA P-256 signature checked with issuer public key (fingerprint {r.payload.credential.keyFingerprint}). {r.payload.credential.issuerLabel} checked the document once; raw document was not shown again. Demo issuer — real life verifier trusts a known issuer key registry / DigiLocker.</span></p>
  ) : (
    <p><span className="pill" style={{ background: "#fef3c7", color: "#7a3a00" }}>⚠️ Self-claimed (not verified)</span><br /><span className="small">This person typed this data themselves — anyone can type age 18. Verifier can reject self-claimed proofs and ask for issuer-verified instead.</span></p>
  );

  function openPortal(route: string) { window.location.href = route; }
  const portalOf = (id: string) => (["vault", "create", "consent", "anon"].includes(id) ? "user" : id === "verify" ? "verifier" : id === "issuer" ? "issuer" : "learn");

  return (
    <main className="wrap">
      <header className="topbar">
        <a className="brand" href="/">🔐 Sealed</a>
        <nav className="topnav" aria-label="Portals">
          <a className={portal === "home" ? "on" : ""} href="/">Home</a>
          <a className={portal === "user" ? "on" : ""} href="/user">👤 User</a>
          <a className={portal === "verifier" ? "on" : ""} href="/verifier">🏪 Verifier</a>
          <a className={portal === "issuer" ? "on" : ""} href="/issuer">🏛️ Issuer</a>
          <a className={portal === "health" ? "on" : ""} href="/health">❤️ Health</a>
          <a className={portal === "demo" ? "on" : ""} href="/demo">▶ Demo</a>
        </nav>
        <div className="lang">
          <button className={lang === "en" ? "on" : ""} onClick={() => setLang("en")}>EN</button>
          <button className={lang === "th" ? "on" : ""} onClick={() => setLang("th")}>ไทย</button>
        </div>
      </header>
      {portal !== "home" && (
        <section className={"portal-header portal-header-" + portal}>
          <span className="badge">{portal === "user" ? "👤 User Portal · /user" : portal === "verifier" ? "🏪 Verifier Portal · /verifier" : portal === "issuer" ? "🏛️ Issuer Portal · /issuer" : portal === "health" ? "❤️ Health Data Sovereignty · /health" : "▶ Judge Demo · /demo"}</span>
          <h1 className="portal-title">{portal === "user" ? "Your vault. Your proof." : portal === "verifier" ? "Scan. See VALID. Nothing else." : portal === "issuer" ? "Check once. Sign it." : portal === "health" ? "Your health data. Your permission." : "Sealed in 60 seconds"}</h1>
          <p className="sub">{portal === "user" ? "Store data encrypted on your phone and create a one-time QR proof. Raw documents never leave your device." : portal === "verifier" ? "Shop, bank or landlord: show your 4-digit code, scan the QR, see only Yes/No. You never see the document." : portal === "issuer" ? "Bank, college or government: check the real document once and sign a credential. After that, user proves without showing it again." : portal === "health" ? "Sleep, steps, HRV, glucose and weight encrypted on your device. Share Yes/No claims with doctor, research, family or insurer — raw data only if you permit it." : "One tap runs all 3 portals: issuer signs, user proves, verifier checks — and sharing the Yes fails."}</p>
        </section>
      )}
      {portal === "home" && (
      <section className="hero">
        <span className="badge">🔐 SEALED · {t.badge}</span>
        <h1>{t.title}</h1>
        <p className="sub">{t.sub}</p>
        <h2 className="portal-heading">Choose your portal — separate portals, one demo website</h2>
        <p className="note" style={{ marginTop: 0 }}>In real life these are separate: user phone app, verifier screen, issuer dashboard. Here all 3 are in one website so judges can see the full flow on one laptop.</p>
        <div className="portals">
          <article className={"portal portal-user" + (portalOf(tab) === "user" ? " active" : "")}>
            <div className="portal-icon" aria-hidden="true">👤</div>
            <h3>I am User</h3>
            <p className="portal-who"><b>Who:</b> normal person, student, parent — on your own phone.</p>
            <p className="portal-do"><b>You do:</b> My vault, create QR proof.</p>
            <p className="portal-never"><b>Never shared:</b> your raw documents — no DOB, exact income, address or health note leaves your phone.</p>
            <div className="portal-actions">
              <button className="btn portal-btn" onClick={() => openPortal("/user")}>👤 Open User Portal — My Vault</button>
              <button className="btn ghost portal-btn" onClick={() => openPortal("/user#create")}>🧾 Create QR Proof</button>
            </div>
          </article>
          <article className={"portal portal-verifier" + (portalOf(tab) === "verifier" ? " active" : "")}>
            <div className="portal-icon" aria-hidden="true">🏪</div>
            <h3>I am Verifier</h3>
            <p className="portal-who"><b>Who:</b> shop, bank counter, landlord, cafe.</p>
            <p className="portal-do"><b>You do:</b> show 4-digit code, scan QR, see VALID Yes/No.</p>
            <p className="portal-never"><b>You never see:</b> date of birth, exact income, document copies — only the answer.</p>
            <div className="portal-actions">
              <button className="btn green portal-btn" onClick={() => openPortal("/verifier")}>🏪 Open Verifier Portal</button>
            </div>
          </article>
          <article className={"portal portal-issuer" + (portalOf(tab) === "issuer" ? " active" : "")}>
            <div className="portal-icon" aria-hidden="true">🏛️</div>
            <h3>I am Issuer</h3>
            <p className="portal-who"><b>Who:</b> bank, college, government ID issuer.</p>
            <p className="portal-do"><b>You do:</b> check document once, sign it digitally.</p>
            <p className="portal-never"><b>You never see:</b> where or when the user later proves — proofs are made on the user phone.</p>
            <div className="portal-actions">
              <button className="btn portal-btn issuer-btn" onClick={() => openPortal("/issuer")}>🏛️ Open Issuer Portal</button>
            </div>
          </article>
          <article className="portal" style={{ borderColor: "#6ee7b7", background: "linear-gradient(180deg,#fff,#ecfdf5)" }}>
            <div className="portal-icon" aria-hidden="true">❤️</div>
            <h3>Health Data Sovereignty</h3>
            <p className="portal-who"><b>Who:</b> anyone in Longevity Month with sleep, movement, HRV, glucose data.</p>
            <p className="portal-do"><b>You do:</b> store encrypted, permit doctor / research / family / insurer, revoke anytime.</p>
            <p className="portal-never"><b>Never shared:</b> raw health data — only Yes/No claims, unless you permit a field.</p>
            <div className="portal-actions">
              <button className="btn green portal-btn" onClick={() => openPortal("/health")}>❤️ Open Health Portal</button>
            </div>
          </article>
        </div>
        <a className="btn green demo-cta" href="/demo">▶ {t.demo} — one tap, see all 3 portals</a>
        <div className="stats">
          <div className="stat"><b>AES-GCM</b><span>real encryption in browser</span></div>
          <div className="stat"><b>0 raw data</b><span>shared in a proof</span></div>
          <div className="stat"><b>Yes / No</b><span>only what verifier sees</span></div>
          <div className="stat"><b>Issuer-verified ✓</b><span>Bank / College / Govt signs once — not self-typed</span></div>
          <div className="stat"><b>One-time</b><span>proof cannot be shared to a friend</span></div>
          <div className="stat"><b>PIN per proof 🔑</b><span>stolen / borrowed phone alone cannot prove — vault auto-locks</span></div>
        </div>
        <div className="steps3">
          <div className="step"><span>1</span><b>🏛️ Issuer checks document once &amp; signs</b><p>Bank / College / Government checks Aadhaar, salary slip or student ID once and signs a credential. Typing age 18 yourself is only self-claimed — verifier can reject it.</p></div>
          <div className="step"><span>2</span><b>🔢 Enter verifier code + your PIN</b><p>Verifier shows 4 digits, and you enter your vault PIN for every proof. Someone who takes your phone does not know your PIN — they cannot prove as you. Vault auto-locks after the proof.</p></div>
          <div className="step"><span>3</span><b>✅ Verifier scans once</b><p>VALID once. Second scan: ALREADY USED. Sharing fails.</p></div>
        </div>
        <p className="small">Honest prototype: hash-commitment selective disclosure + real ECDSA P-256 issuer signatures with Web Crypto. Demo issuers simulate the document check; real life uses DigiLocker / trusted issuer key registry. Not a full ZK-SNARK yet. No fake claims.</p>
      </section>
      )}

      {msg && <div className="card msgcard"><b>{msg}</b></div>}

      {(portal === "user" || portal === "demo") && (
      <nav className="tabs" id="portal-tabs" aria-label="Sealed portals">
        {([
          ["▶ Judge Demo", "learn", [["demo", "▶ " + t.demo]]],
          ["👤 User Portal", "user", [["vault", "🔐 " + t.vault], ["create", "🧾 " + t.create], ["consent", "🛡️ Consent & Audit"], ["anon", "🕵️ Anonymous Report"]]],
          ["🏪 Verifier Portal", "verifier", [["verify", "✅ " + t.verify + " + Dashboard"]]],
          ["🏛️ Issuer Portal", "issuer", [["issuer", "🏛️ Issuer Verify"]]],
          ["📚 Learn", "learn", [["why", "📊 Why Sealed"], ["threat", "🎯 Threat Model"], ["business", "💼 Business & Roadmap"]]],
        ] as [string, string, [string, string][]][]).filter(([, g]) => portal === "user" ? g === "user" : g === "learn").map(([group, portal, items]) => (
          <div className={"tabgroup tabgroup-" + portal + (portalOf(tab) === portal && items.some(([id]) => id === tab) ? " active" : "")} key={group}>
            <span className="tabgroup-label">{group}</span>
            <div className="tabgroup-btns">
              {items.map(([id, label]) => (
                <button key={id} className={"tab" + (tab === id ? " on" : "")} onClick={() => setTab(id)}>{label}</button>
              ))}
            </div>
          </div>
        ))}
      </nav>
      )}

      {tab === "demo" && (
        <section className="card">
          <h2>Judge Demo — 60 seconds</h2>
          <p className="note">Problem: Every KYC / age / income check forces people to share full documents. Companies store copies, leaks happen, data is over-shared forever.</p>
          <ol className="note">
            <li><b>Step 1:</b> Sample person data is encrypted into a vault (AES-GCM). {demoStep >= 1 ? "✅" : ""}</li>
            <li><b>Step 2:</b> <b>Government ID issuer checked DOB once and signed</b> the credential (real ECDSA signature). Anyone typing age 18 themselves is only <b>self-claimed (not verified)</b>. Verifier shows a 4-digit challenge code; issue Age 18+ proof with that code, valid 2 minutes, one-time only. DOB is NOT in the proof. {demoStep >= 2 ? "✅" : ""}</li>
            <li><b>Step 3:</b> Verifier checks proof → VALID, <b>Issuer-verified ✓ signature VALID</b>, Yes, expiry. {demoStep >= 3 ? "✅" : ""}</li>
            <li><b>Step 4:</b> Sharing test: verify same proof again → <b>ALREADY USED</b>. A friend cannot reuse your Yes. Raw data never revealed. {demoStep >= 4 ? "✅" : ""}</li>
          </ol>
          <button className="btn green" onClick={runDemo}>▶ Run full demo now</button>
          <div className="codebox" style={{ marginTop: 16 }}>
            <label htmlFor="demo-code-input">🔢 Verifier code used in demo / scenario (auto-filled for demo)</label>
            <input id="demo-code-input" inputMode="numeric" maxLength={4} value={challengeInput} onChange={(e) => setChallengeInput(e.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="e.g. 4821" />
            <p className="note" style={{ margin: "8px 0 0" }}><b>In real life:</b> shop / bank verifier shows this 4-digit code on their screen. You enter it in the <b>Create Proof</b> tab, in the big box at the top. Demo fills it for you so you can see where it goes.</p>
            <button className="btn ghost" onClick={() => setTab("create")}>Go to Create Proof tab → enter verifier code there</button>
          </div>
          <div className="pinbox" style={{ marginTop: 16 }}>
            <label htmlFor="demo-pin-input">🔑 Vault PIN — required for every proof (demo auto-fills it)</label>
            <input id="demo-pin-input" type="password" value={proofPin} onChange={(e) => { setProofPin(e.target.value); setProofPinError(""); }} placeholder="Demo PIN: demo1234" autoComplete="current-password" />
            <p className="note" style={{ margin: "8px 0 0" }}><b>Phone taken by a friend?</b> Unlocking once is not enough — <b>every proof asks for this PIN again</b>, wrong PIN = no proof, 3 wrong tries = 60-second lockout, and the vault <b>auto-locks after each proof</b> and after 2 minutes idle. Demo fills <b>demo1234</b> here so judges see the field; in real life only you know your PIN. Roadmap: fingerprint / Face ID (WebAuthn) instead of typing.</p>
          </div>
          {proofText && <><h3>Proof created in demo (share this, not the document)</h3><div className="mono">{proofText}</div><button className="btn ghost" onClick={() => copyText(proofText)}>Copy proof</button></>}
          {verifyResult?.payload && <div className={verifyResult.status.startsWith("VALID") ? "ok" : "bad"} style={{ marginTop: 14 }}><div className="big">{verifyResult.status}</div><p>{verifyResult.payload.claimLabel}: <b>{verifyResult.payload.result ? "YES" : "NO"}</b> · Expires {new Date(verifyResult.payload.expiry).toLocaleString()}</p>{trustBadge(verifyResult)}<p>Not revealed: exact date of birth, name, income, city, health note.</p><div className="holdercheck"><b>👤 Holder check — is this really their phone?</b><br />Holder: <b>{verifyResult.payload.holderHint || "-"}</b><br />Ask the person to <b>unlock their vault live on their own phone</b> in front of you. If they cannot unlock it, do not accept the proof — it may be a borrowed / stolen phone.</div><p>Challenge: <b>{verifyResult.payload.challenge || "-"}</b> · One-time: <b>YES</b>{lastProof && <> · Expires in <b>{countdown}</b></>}</p></div>}
          {secondCheck && <div className="warn" style={{ marginTop: 14 }}><div className="big">Sharing test: {secondCheck.status}</div><p>Same Yes proof shown again — by you or shared to a friend — does not work a second time.</p></div>}
          {cipherPreview && <><h3>What a server / company would see (ciphertext only)</h3><div className="mono">{cipherPreview.slice(0, 420)}…</div></>}
          <h3>Real-world scenarios — one tap each (including 🏦 Bank)</h3>
          <p className="note"><b>🏦 Bank example:</b> Bank asks income + age + city for account opening / loan. Normal way: you give salary slip, bank statement and Aadhaar copies — bank stores them. <b>Sealed way:</b> proof shows only <b>Income above limit YES + Age 18+ YES</b> — no salary slip, no account number, no date of birth.</p>
          <div className="grid">
            {SCENARIOS.map((sc) => (
              <div className="scenario" key={sc.id}>
                <div className="big">{sc.icon}</div><b>{sc.title}</b>
                <p className="small">{sc.who}<br />Hidden: {sc.hides}</p>
                <button className="btn ghost" onClick={() => runScenario(sc)}>▶ Run this scenario</button>
              </div>
            ))}
          </div>
          {scenarioTitle && <p className="note">Last scenario: <b>{scenarioTitle}</b></p>}
          {qrUrl && (
            <div className="qrbox">
              <h3>📷 QR Proof — scan with another phone</h3>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={qrUrl} alt="QR code for Sealed proof share link" width={240} height={240} />
              <p className="small">QR opens the share link and auto-verifies. Link contains only the proof — no raw data.</p>
              <div className="mono">{shareLink}</div>
              <button className="btn ghost" onClick={() => copyText(shareLink)}>Copy share link</button>
              <button className="btn ghost" onClick={() => downloadFile("sealed-proof-card.txt", proofCardText())}>⬇ Proof card (.txt)</button>
              <button className="btn ghost" onClick={() => downloadFile("sealed-proof.json", JSON.stringify({ proof: proofText, shareLink, payload: lastProof }, null, 2), "application/json")}>⬇ Proof (.json)</button>
              <button className="btn ghost" onClick={() => window.print()}>🖨 Print proof card</button>
            </div>
          )}
          {lastProof && (
            <div className="crypto">
              <h3>🔬 Crypto details — live values from current proof</h3>
              <div className="grid">
                <div className="stat"><b>PBKDF2</b><span>120,000 iterations · SHA-256 · password → key</span></div>
                <div className="stat"><b>AES-GCM 256</b><span>authenticated encryption of vault</span></div>
                <div className="stat"><b>SHA-256</b><span>hash commitment binds claim, hides raw value</span></div>
                <div className="stat"><b>ECDSA P-256</b><span>{lastProof.trust === "issuer" && lastProof.credential ? "issuer signature by " + lastProof.credential.issuerLabel + " · key " + lastProof.credential.keyFingerprint : "self-claimed — no issuer signature"}</span></div>
                <div className="stat"><b>{new Date(lastProof.expiry).toLocaleTimeString()}</b><span>proof expiry — then it dies</span></div>
              </div>
              <p className="small">Nonce: <span className="mono" style={{ display: "block" }}>{lastProof.nonce}</span></p>
              <p className="small">Commitment: <span className="mono" style={{ display: "block" }}>{lastProof.commitment}</span></p>
              <p className="small">Proof hash: <span className="mono" style={{ display: "block" }}>{lastProof.hash}</span></p>
            </div>
          )}
        </section>
      )}

      {tab === "vault" && (
        <section className="card">
          <span className="pill portal-pill-user">👤 User Portal</span>
          <h2>🔐 My Vault</h2>
          <p className="note">Password → PBKDF2 key derivation → AES-GCM encryption. Only ciphertext is stored in localStorage on this device. No backend, no server copy.</p>
          <div className="warn" style={{ marginBottom: 14 }}><b>📱 If someone takes your phone:</b> vault is locked, every proof needs your PIN again, 3 wrong tries lock it for 60 seconds, and it auto-locks after each proof and after 2 minutes idle. Phone in hand ≠ proof as you.</div>
          {lockoutRemainingSec > 0 && <div className="bad" style={{ marginBottom: 14 }}><div className="big">🔒 Locked — wait {lockoutRemainingSec}s</div><p>3 wrong password/PIN attempts. Unlock is blocked until the countdown ends, even if the page is reloaded.</p></div>}
          {vaultExists && !profile && !replacingVault ? (
            <div className="warn"><b>🔒 Vault is locked.</b><p className="note" style={{ margin: "8px 0 0" }}>Your name, date of birth, income and other details are hidden — only ciphertext is stored. Enter your vault password below to unlock.</p></div>
          ) : (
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
          )}
          <label>Vault password</label>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Demo password: demo1234" />
          <div>
            {vaultExists && !profile && !replacingVault ? (
              <>
                <button className="btn green" onClick={unlock} disabled={lockoutRemainingSec > 0}>{lockoutRemainingSec > 0 ? "🔒 Locked — wait " + lockoutRemainingSec + "s" : "Unlock vault"}</button>
                <button className="btn ghost" onClick={() => { setForm(emptyProfile); setPassword(""); setReplacingVault(true); }}>Create a new vault instead</button>
              </>
            ) : (
              <>
                <button className="btn" onClick={createVault}>Create encrypted vault</button>
                <button className="btn ghost" onClick={unlock} disabled={!vaultExists || lockoutRemainingSec > 0}>{lockoutRemainingSec > 0 ? "🔒 Locked — wait " + lockoutRemainingSec + "s" : "Unlock vault"}</button>
                {profile && <button className="btn ghost" onClick={saveProfile}>Save changes (re-encrypt)</button>}
                {profile && <button className="btn red" onClick={lock}>Lock vault</button>}
              </>
            )}
          </div>
          <p className="note">Status: <b>{profile ? "🔓 Unlocked as " + profile.name + " · Age " + age(profile.dob) + " · ⏰ Auto-locks in " + autoLockCountdown + " if idle" : vaultExists ? "🔒 Vault exists, locked" : "No vault yet"}</b></p>
          {cipherPreview && <><h3>Stored ciphertext preview — company/server sees only this</h3><div className="mono">{cipherPreview.slice(0, 520)}…</div></>}
        </section>
      )}

      {tab === "issuer" && (
        <section className="card">
          <span className="pill portal-pill-issuer">🏛️ Issuer Portal</span>
          <h2>🏛️ Issuer Verification — who checked your data?</h2>
          <div className="warn"><b>The trust problem, honestly:</b> anyone can come to this website, type age 18 themselves, and make a proof. That is <b>Self-claimed (not verified)</b> — a verifier should not trust it for age, income or student checks.</div>
          <p className="note" style={{ marginTop: 14 }}><b>Solution:</b> Bank / College / Government issuer checks your document <b>once</b> — Aadhaar / passport, salary slip, student ID — and <b>signs</b> a credential with a real ECDSA P-256 signature. After that, you prove the fact again and again <b>without showing the document again</b>. Verifier checks the signature with the issuer public key: tampering the claim breaks the signature → <b>INVALID — ISSUER SIGNATURE FAILED</b>.</p>
          <div className="grid">
            {ISSUERS.map((i) => (
              <div className="scenario" key={i.id}><div className="big">{i.icon}</div><b>{i.label}</b><p className="small">{i.checks}<br />Signs: {i.claims.map((c) => CLAIMS.find((x) => x.id === c)?.label).join(" · ")}</p></div>
            ))}
          </div>
          <label>Issuer (who checked the document?)</label>
          <select value={issuerPick} onChange={(e) => { const v = e.target.value as IssuerId; setIssuerPick(v); setIssuerClaim(ISSUERS.find((i) => i.id === v)!.claims[0]); }}>
            {ISSUERS.map((i) => <option key={i.id} value={i.id}>{i.icon} {i.label}</option>)}
          </select>
          <label>Claim to sign</label>
          <select value={issuerClaim} onChange={(e) => setIssuerClaim(e.target.value)}>
            {ISSUERS.find((i) => i.id === issuerPick)!.claims.map((c) => <option key={c} value={c}>{CLAIMS.find((x) => x.id === c)?.label}</option>)}
          </select>
          <p className="note">{profile ? "Vault unlocked as " + profile.name + ". Demo document check is simulated; the ECDSA signature is real. Private key stays issuer-side and is never in your proof." : "Unlock your vault first (or run Judge Demo — it gets a Government issuer signature automatically)."}</p>
          <button className="btn green" onClick={issuerSignNow}>🏛️ Issuer checks document once &amp; signs</button>
          <button className="btn ghost" onClick={() => setTab("create")}>Go to Create Proof →</button>
          <h3>Your signed credentials ({credentials.length})</h3>
          {credentials.length === 0 && <p className="note">No issuer-signed credential yet. Proofs you make now will be labeled Self-claimed (not verified).</p>}
          {credentials.map((c, idx) => (
            <div className="row" key={idx}><div><span className="pill" style={{ background: "#d1fae5", color: "#065f46" }}>Issuer-verified ✓ {c.issuerLabel}</span><b>{c.claimLabel}: {c.result ? "YES" : "NO"}</b><div className="small">ECDSA P-256 · issuer key fingerprint {c.keyFingerprint} · signed {new Date(c.issuedAt).toLocaleString()} · credential valid till {new Date(c.credExpiry).toLocaleDateString()}<br />Signature: {c.signature.slice(0, 44)}…</div></div></div>
          ))}
          <p className="small"><b>Honest demo limit:</b> demo issuer keys are generated in this browser to simulate Bank / College / Government. A signature proves “signed by that key”; in real life the verifier must check the key belongs to a trusted issuer — DigiLocker / government DID issuer / bank key registry. That integration is the roadmap, we do not fake it.</p>
        </section>
      )}

      {tab === "create" && (
        <section className="card">
          <span className="pill portal-pill-user">👤 User Portal</span>
          <h2>🧾 Create Proof</h2>
          <div className="codebox" id="verifier-code-box">
            <label htmlFor="verifier-code-input">🔢 STEP 1 — Enter verifier&apos;s 4-digit code</label>
            <input id="verifier-code-input" inputMode="numeric" maxLength={4} value={challengeInput} onChange={(e) => { setChallengeInput(e.target.value.replace(/\D/g, "").slice(0, 4)); setCodeError(""); }} placeholder="e.g. 4821" autoComplete="one-time-code" />
            <p className="note" style={{ margin: "8px 0 0" }}>Ask the <b>shop / bank verifier screen</b> for this code. The verifier sees it in the <b>Verify Proof</b> tab: “Verifier code — tell user to enter this”. Type those 4 digits in this big box, then pick a claim below and tap Create proof.</p>
            {codeError && <div className="bad" style={{ marginTop: 12 }}><b>{codeError}</b></div>}
            {challengeInput.length === 4 && !codeError && <p className="note" style={{ margin: "8px 0 0" }}>✅ Code entered: <b>{challengeInput}</b> — now pick claim below and tap Create proof.</p>}
          </div>
          <p className="note">STEP 2 — Pick one fact. Proof contains only claim result (Yes/No), expiry, random nonce, and SHA-256 hash commitment. Raw value stays in your vault. <b>🏦 Bank claim</b> proves Income above ₹50,000/month AND Age 18+ together — no salary slip, no account number, no DOB.</p>
          <div className="warn"><b>Anti-sharing flow:</b> 1) Verifier opens Verify tab and shows their 4-digit code. 2) You enter that code in the big box above. 3) You create proof. 4) Verifier scans — VALID once. An old Yes shared to a friend has the wrong code and is already used, so it fails.</div>
          <label>Trust level — who checked this data?</label>
          <div className="grid">
            <button type="button" className="scenario" style={{ textAlign: "left", border: trustMode === "issuer" ? "3px solid #12805c" : undefined }} onClick={() => setTrustMode("issuer")}><b>🏛️ Issuer-verified ✓ (recommended)</b><p className="small">Bank / College / Government checked document once and signed. Verifier sees signature VALID. {credentialFor(claimId) ? "Signed credential ready: " + credentialFor(claimId)!.issuerLabel + " ✓" : "No signature yet for this claim — get it in Issuer tab."}</p></button>
            <button type="button" className="scenario" style={{ textAlign: "left", border: trustMode === "self" ? "3px solid #b54708" : undefined }} onClick={() => setTrustMode("self")}><b>⚠️ Self-claimed (not verified)</b><p className="small">You typed this yourself. Anyone can type age 18. Verifier can reject this. Use only for family / medicine type facts.</p></button>
          </div>
          {trustMode === "issuer" && !credentialFor(claimId) && <div className="warn" style={{ marginTop: 12 }}><b>No issuer signature for this claim yet.</b> Tap Create proof and we take you to Issuer tab, or <button className="btn ghost" onClick={() => { const iss = issuerForClaim(claimId); if (iss) { setIssuerPick(iss); setIssuerClaim(claimId); } setTab("issuer"); }}>🏛️ Get issuer signature first</button></div>}
          <label>Claim</label>
          <select value={claimId} onChange={(e) => { setClaimId(e.target.value); if (e.target.value === "age18" || e.target.value === "student" || e.target.value === "bank") setExpiryMin(2); }}>{CLAIMS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select>
          <label>Expiry (age / student / bank default: 2 minutes)</label>
          <select value={expiryMin} onChange={(e) => setExpiryMin(Number(e.target.value))}><option value={2}>2 minutes — recommended</option><option value={10}>10 minutes</option><option value={60}>1 hour</option><option value={1440}>24 hours</option><option value={10080}>7 days</option></select>
          {lastProof && <p className="note">⏳ Current proof expires in <b>{countdown}</b> · Holder: <b>{lastProof.holderHint}</b> · Challenge: <b>{lastProof.challenge}</b> · One-time: <b>YES</b></p>}
          <p className="note">Will NOT reveal: <b>{claim.hidden}</b>. {profile ? "Your result: " + (claim.check(profile) ? "YES ✅" : "NO ❌") + " · ⏰ Vault auto-locks in " + autoLockCountdown + " if idle, and immediately after this proof." : "Unlock vault to create."}</p>
          <div className="pinbox" id="proof-pin-box">
            <label htmlFor="proof-pin-input">🔑 STEP 3 — Enter your vault PIN / password (every proof)</label>
            <input id="proof-pin-input" type="password" value={proofPin} onChange={(e) => { setProofPin(e.target.value); setProofPinError(""); touchActivity(); }} placeholder="Your vault password — demo: demo1234" autoComplete="current-password" />
            <p className="note" style={{ margin: "8px 0 0" }}><b>Why again?</b> So a friend who takes your unlocked phone cannot prove as you. Wrong PIN = <b>no proof</b>. 3 wrong tries = <b>60-second lockout</b>. After the proof, vault <b>auto-locks</b>.</p>
            {proofPinError && <div className="bad" style={{ marginTop: 12 }}><b>{proofPinError}</b></div>}
            {lockoutRemainingSec > 0 && <div className="bad" style={{ marginTop: 12 }}><div className="big">🔒 Locked — wait {lockoutRemainingSec}s</div><p>Too many wrong PIN attempts. Proof creation is blocked until the countdown ends.</p></div>}
          </div>
          <button className="btn green" onClick={createProof} disabled={lockoutRemainingSec > 0}>{lockoutRemainingSec > 0 ? "🔒 Locked — wait " + lockoutRemainingSec + "s" : "Create proof"}</button>
          {proofText && <><h3>Share this proof code / link text</h3><div className="mono">{proofText}</div><button className="btn ghost" onClick={() => copyText(proofText)}>Copy proof</button><button className="btn ghost" onClick={() => copyText(shareLink)}>Copy share link</button><button className="btn ghost" onClick={() => downloadFile("sealed-proof-card.txt", proofCardText())}>⬇ Proof card</button><button className="btn ghost" onClick={() => setTab("verify")}>Go to Verify →</button>{qrUrl && <div className="qrbox"><h3>📷 QR Proof</h3>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={qrUrl} alt="QR code for Sealed proof" width={220} height={220} /></div>}</>}
        </section>
      )}

      {tab === "verify" && (
        <section className="card">
          <span className="pill portal-pill-verifier">🏪 Verifier Portal</span>
          <h2>✅ Verify Proof</h2>
          <div className="qrbox"><p className="note" style={{ margin: 0 }}><b>🔢 Verifier code — tell user to enter this</b></p><p className="note" style={{ margin: "6px 0 0" }}>Shop / bank verifier: show these 4 digits to the person. They type it in <b>Create Proof tab → big box at top: “Enter verifier&apos;s 4-digit code”</b>, then create proof.</p><div style={{ fontSize: 64, fontWeight: 900, letterSpacing: 12 }}>{verifierChallenge || "----"}</div><button className="btn ghost" onClick={() => { rotateChallenge(); setMsg("New verifier challenge code generated. Old proofs will now fail with WRONG CHALLENGE."); }}>↻ New code</button><p className="small">Code changes automatically after every VALID proof, so an old Yes cannot be reused for the next person.</p></div>
          <p className="note">Verifier pastes / scans proof. They see only claim, Yes/No, holder hint, expiry and hash — plus trust level: <b>Issuer-verified ✓ signed by Bank/College/Govt</b> with signature check, or <b>Self-claimed (not verified)</b> which they can reject. One-time: second scan → ALREADY USED. Wrong challenge → INVALID. Tamper test: change one character → INVALID.</p>
          <label>Proof code</label>
          <textarea value={verifyInput} onChange={(e) => { setVerifyInput(e.target.value); setVerifyResult(null); }} placeholder="SEALED1...." />
          <button className="btn green" onClick={verify}>Verify proof</button>
          {verifyResult && (verifyResult.payload ? (
            <div className={verifyResult.status.startsWith("VALID") ? "ok" : verifyResult.status === "EXPIRED" || verifyResult.status === "REVOKED" ? "warn" : "bad"} style={{ marginTop: 16 }}>
              <div className="big">{verifyResult.status}</div>
              <p><b>{verifyResult.payload.claimLabel}: {verifyResult.payload.result ? "YES" : "NO"}</b></p>
              <div className="holdercheck"><b>👤 Holder check — is this really their phone?</b><br />Holder: <b>{verifyResult.payload.holderHint || "-"}</b><br />Ask the person to <b>unlock their vault live on their own phone</b> in front of you (they enter their PIN — never tell it to you). If they cannot unlock it, <b>do not accept</b> — it may be a borrowed / stolen phone.</div>
              <p>Expires: {new Date(verifyResult.payload.expiry).toLocaleString()} {lastProof?.id === verifyResult.payload.id && <>(in <b>{countdown}</b>)</>}<br />Verifier challenge in proof: <b>{verifyResult.payload.challenge || "none — old proof"}</b> · One-time: <b>{verifyResult.payload.oneTime ? "YES" : "NO"}</b><br />Proof ID: {verifyResult.payload.id}<br />Hash commitment: <span className="mono" style={{ display: "block" }}>{verifyResult.payload.commitment}</span></p>
              {trustBadge(verifyResult)}
              <p><b>Raw data NOT revealed:</b> exact date of birth, exact income, full address/city, college details, health note, password, vault contents.</p>
            </div>
          ) : <div className="bad" style={{ marginTop: 16 }}><div className="big">{verifyResult.status}</div></div>)}
        </section>
      )}

      {tab === "verify" && (
        <section className="card">
          <h2>📋 Verifier Dashboard</h2>
          <div className="stats">
            <div className="stat"><b>{verifications.length}</b><span>total verifications</span></div>
            <div className="stat"><b>{validCount}</b><span>valid proofs</span></div>
            <div className="stat"><b>{verifications.length - validCount}</b><span>expired / revoked / invalid</span></div>
            <div className="stat"><b>{fieldsNotShared}</b><span>data fields NOT shared</span></div>
            <div className="stat" style={fraudAlerts.length ? { borderColor: "#d92d20", background: "#fef1f0" } : undefined}><b>{fraudAlerts.length} 🚨</b><span>fraud alerts blocked (replay / sharing / tamper / wrong code)</span></div>
          </div>
          <h3>🚨 Fraud Protection — alerts blocked on this verifier</h3>
          <div className="grid">
            <div className="stat"><b>{fraudByType("ALREADY USED")}</b><span>QR sharing / screenshot / replay blocked — ALREADY USED</span></div>
            <div className="stat"><b>{fraudByType("WRONG CHALLENGE")}</b><span>old Yes shown to wrong verifier — WRONG CHALLENGE</span></div>
            <div className="stat"><b>{fraudByType("TAMPERED") + fraudByType("SIGNATURE FAILED") + fraudByType("NOT A SEALED")}</b><span>tampering / fake proof / fake issuer signature — INVALID</span></div>
            <div className="stat"><b>{fraudByType("EXPIRED") + fraudByType("REVOKED")}</b><span>expired / revoked proofs rejected</span></div>
          </div>
          <p className="note"><b>Verifier fraud checklist:</b> 1) Accept only <b>Issuer-verified ✓ signature VALID</b> for age / income / student — reject self-claimed. 2) Check holder: ask person to <b>unlock vault live</b> on their phone. 3) Your 4-digit code must match — it rotates after every VALID proof. 4) Any 🚨 status above = <b>do not accept</b>, ask for a fresh proof. Honest limit: demo issuer keys are simulated; real life needs a trusted issuer registry (DigiLocker / bank / government) so a fake issuer cannot sign.</p>
          {verifications.length === 0 && <p className="note">No verifications yet. Run demo or verify a proof.</p>}
          {verifications.slice(0, 10).map((v, i) => <div className="row" key={i}><div><span className="pill">{v.status}</span><b>{v.claimLabel}</b></div><span className="small">{new Date(v.time).toLocaleTimeString()}</span></div>)}
          <button className="btn ghost" onClick={() => downloadFile("sealed-audit-log.json", JSON.stringify({ audit, verifications, issued: issued.map(({ id, claimLabel, result, expiry, revoked, used }) => ({ id, claimLabel, result, expiry, revoked, used: !!used })) }, null, 2), "application/json")}>⬇ Export audit log (JSON)</button>
          <button className="btn ghost" onClick={() => downloadFile("sealed-audit-log.txt", audit.map((a) => new Date(a.time).toLocaleString() + "  " + a.action + "  " + a.detail).join("\n"))}>⬇ Export audit log (text)</button>
        </section>
      )}

      {tab === "why" && (
        <section className="card">
          <h2>📊 Privacy Score — over-sharing saved</h2>
          <div className="stats">
            <div className="stat"><b>{fieldsNotShared}</b><span>data fields NOT shared ({issued.length} proofs × 7 fields)</span></div>
            <div className="stat"><b>1</b><span>fact shared per proof (Yes/No)</span></div>
            <div className="stat"><b>0</b><span>document copies stored by companies</span></div>
            <div className="stat"><b>100%</b><span>proofs you can expire / revoke</span></div>
          </div>
          <h3>Sealed vs normal KYC / document sharing</h3>
          <div className="tablewrap"><table>
            <thead><tr><th></th><th>Normal KYC</th><th>Sealed</th></tr></thead>
            <tbody>
              <tr><td>Fields shared for age check</td><td>Name, DOB, address, photo, ID number…</td><td><b>1 fact: Age 18+ = Yes</b></td></tr>
              <tr><td>Copies stored by company</td><td>Yes, forever</td><td><b>None — proof only, with expiry</b></td></tr>
              <tr><td>Leak risk</td><td>Full identity in every leak</td><td><b>Hash + Yes/No, useless to attackers</b></td></tr>
              <tr><td>Revoke access</td><td>Impossible</td><td><b>Revoke / expire anytime</b></td></tr>
              <tr><td>Who checked the data?</td><td>Every company re-checks + stores copy</td><td><b>Issuer checks once &amp; signs; self-typed = labeled not verified</b></td></tr>
              <tr><td>Data owner</td><td>Company database</td><td><b>You, on your device</b></td></tr>
            </tbody>
          </table></div>
          <p className="note">Every proof replaces a full document copy with one expiring Yes/No. That is data sovereignty in practice.</p>
        </section>
      )}

      {tab === "business" && (
        <section className="card">
          <h2>💼 Sustainability — who pays, roadmap</h2>
          <div className="grid">
            <div><h3>Who pays</h3><ul><li><b>Users: free forever</b> — privacy is a right, not a premium feature</li><li><b>Verifiers pay per check</b> — shops, landlords, platforms pay a small fee per proof verification, cheaper than KYC document handling + leak liability</li><li><b>Verifier SDK / API</b> for age-gating, student discounts, rental & loan pre-checks</li></ul></div>
            <div><h3>Why verifiers want it</h3><ul><li>No document storage = no leak liability</li><li>Faster check: scan QR, VALID in seconds</li><li>Compliance-friendly: collect less data by design</li></ul></div>
          </div>
          <h3>Roadmap</h3>
          <div className="row"><div><b>Now — Hackathon prototype</b><div className="small">AES-GCM vault, hash-commitment proofs, ECDSA issuer-signed credentials (demo issuers), QR/share link, revoke, audit</div></div><span className="pill">LIVE</span></div>
          <div className="row"><div><b>Next 3 months</b><div className="small">DigiLocker / real Bank-College-Government issuer integration, true ZK range proofs (age/income), W3C Verifiable Credentials + DIDs, WebAuthn fingerprint / Face ID per proof, remote revoke for lost phones</div></div><span className="pill">ZK + DID</span></div>
          <div className="row"><div><b>Next 6 months</b><div className="small">On-chain revocation registry, verifier SDK, pilot with shops / rental platforms in India & Thailand</div></div><span className="pill">PILOT</span></div>
          <p className="note">Honest today, credible tomorrow: real encryption now, ZK next — no fake claims.</p>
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
              <div><span className="pill">{i.revoked ? "REVOKED" : i.used ? "USED" : Date.now() > i.expiry ? "EXPIRED" : "ACTIVE"}</span><span className="pill" style={i.trust === "issuer" ? { background: "#d1fae5", color: "#065f46" } : { background: "#fef3c7", color: "#7a3a00" }}>{i.trust === "issuer" && i.credential ? "Issuer-verified ✓ " + i.credential.issuerLabel : "Self-claimed (not verified)"}</span><b>{i.claimLabel}: {i.result ? "YES" : "NO"}</b><div className="small">ID {i.id.slice(0, 10)} · Expires {new Date(i.expiry).toLocaleString()}</div></div>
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
            <div><h3>We protect from</h3><ul><li>Companies over-collecting KYC documents</li><li>Data leaks of stored document copies</li><li>Over-sharing: age check revealing full DOB + address</li><li>Proofs living forever — expiry + revoke</li><li><b>Fake self-claimed age/income</b> — anyone typing age 18 gets only “Self-claimed (not verified)”; trusted proofs need Bank/College/Government issuer signature (ECDSA P-256), tampering claim breaks signature</li><li><b>Sharing a Yes to a friend</b> — one-time use (second scan: ALREADY USED) + verifier 4-digit challenge (old Yes: WRONG CHALLENGE) + 2-minute expiry for age/student/bank</li><li><b>Stolen / borrowed phone</b> — vault stays locked with only ciphertext on the phone; <b>every proof re-asks the vault PIN</b> (wrong PIN = no proof, checked by real AES-GCM decryption, no stored password); <b>auto-lock</b> after each proof and after 2 minutes idle; <b>3 wrong tries = 60-second lockout</b> that survives reload; verifier holder check: ask person to unlock vault live. Roadmap: fingerprint / Face ID via WebAuthn + remote revoke from another device</li></ul></div>
            <div><h3>How it works</h3><ul><li>PBKDF2 password → AES-GCM vault on device</li><li>SHA-256 hash commitment + nonce per proof</li><li>Verifier sees Yes/No, expiry, hash only</li><li>Tampering breaks proof hash → INVALID</li></ul></div>
            <div><h3>What we do NOT claim</h3><ul><li>Not a full ZK-SNARK yet</li><li>Demo issuers simulate document check in-browser; real DigiLocker / government DID / bank key-registry integration is roadmap — verifier must trust the issuer key, not just any signature</li><li>Revocation registry is local in prototype</li><li>Full identity binding is roadmap: DID + biometric (WebAuthn fingerprint / Face ID) + remote revoke if phone is lost. Today: PIN required for every proof + auto-lock + wrong-try lockout + masked holder hint (first letter + device hash) + verifier asks holder to unlock vault live. If someone knows your PIN and has your phone, they can prove as you — same as a bank app; keep PIN secret</li><li>Roadmap: DigiLocker / real issuer integration, ZK proofs, DID credentials, on-chain revocation, WebAuthn biometric unlock, remote revoke</li></ul></div>
          </div>
          <h3>🚨 Fraud Protection — high fraud chance, protection for each type</h3>
          <p className="note">Yes, fraud chance is high in identity checks — so every fraud type has a specific protection, and the verifier dashboard counts blocked fraud alerts. Honest limits are stated, not hidden.</p>
          <div className="fraudgrid">
            <div className="fraud"><b>🎭 Fake self-claim</b><p>Fraud: anyone types “age 18 / income high” themselves.</p><p className="shield">🛡️ Protection: issuer signature.</p><p>Trusted proof needs Bank / College / Government ECDSA signature. Self-typed = labeled <b>Self-claimed (not verified)</b>, verifier rejects it.</p></div>
            <div className="fraud"><b>📸 QR sharing / screenshot</b><p>Fraud: eligible person shares Yes QR to a friend.</p><p className="shield">🛡️ Protection: one-time + challenge + 2-minute expiry.</p><p>Second scan = <b>ALREADY USED</b>, old code = <b>WRONG CHALLENGE</b>, screenshot dies in 2 minutes.</p></div>
            <div className="fraud"><b>📱 Stolen / borrowed phone</b><p>Fraud: friend takes your phone and proves everywhere as you.</p><p className="shield">🛡️ Protection: PIN per proof + auto-lock.</p><p>Every proof re-asks vault PIN (wrong = no proof), vault auto-locks after each proof + 2 min idle, 3 wrong PINs = 60s lockout. Verifier holder check: unlock vault live.</p></div>
            <div className="fraud"><b>🏛️ Fake issuer</b><p>Fraud: attacker makes their own “bank” and signs fake credentials.</p><p className="shield">🛡️ Protection today: signature check + honest label. Roadmap: trusted issuer registry.</p><p>Signature proves “signed by that key”, not “key is a real bank”. Real life: DigiLocker / government DID / bank key registry — verifier trusts only listed issuer keys. <b>Not faked in demo.</b></p></div>
            <div className="fraud"><b>🔁 Replay attack</b><p>Fraud: capture a valid proof and send it again later / elsewhere.</p><p className="shield">🛡️ Protection: random nonce + used-proof list + challenge.</p><p>Each proof has unique ID + nonce; verifier marks it used, challenge rotates after VALID, expiry kills old proofs.</p></div>
            <div className="fraud"><b>✏️ Tampering</b><p>Fraud: edit proof from NO to YES, or change claim / holder.</p><p className="shield">🛡️ Protection: SHA-256 hash + issuer signature.</p><p>Any change breaks hash / signature → <b>INVALID — TAMPERED / SIGNATURE FAILED</b>. Change one character and test it.</p></div>
          </div>
          <div className="warn"><b>Honest limits:</b> if someone knows your PIN <i>and</i> has your phone, they can prove as you (same as a bank app) — keep PIN secret; fingerprint/Face ID (WebAuthn) + remote revoke are roadmap. Revocation / used-proof lists are local to this device in the prototype; production needs a shared revocation registry. Demo issuers simulate the document check.</div>
          <p className="note"><b>Why now:</b> AI + digital KYC means more copies of identity data everywhere. Sealed flips it: data stays with the person, only proofs travel.</p>
        </section>
      )}

      {tab === "health" && <HealthModule />}

      <footer className="footnav">
        <a href="/">🏠 Home</a><a href="/user">👤 User Portal</a><a href="/verifier">🏪 Verifier Portal</a><a href="/issuer">🏛️ Issuer Portal</a><a href="/health">❤️ Health</a><a href="/demo">▶ Judge Demo</a>
      </footer>
      <p className="small" style={{ textAlign: "center" }}>Sealed · ETHChiangmai & Longevity Hackathon 2026 · Privacy & Data Sovereignty · Demo data is clearly labeled · No backend, no keys, data stays on device</p>
    </main>
  );
}
