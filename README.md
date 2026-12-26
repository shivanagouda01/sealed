# Sealed — Prove Without Revealing

**Privacy & Data Sovereignty track · ETHChiangmai & Longevity Hackathon 2026**

People store personal data encrypted on their own device, and share only a proof of one fact
(age 18+, income above ₹50k/month, lives in Karnataka, student status, medicine taken today)
without revealing the full document/data. The verifier sees only Yes/No + expiry + hash.

Live demo flow is built in: tap **Judge Demo Mode**.

## Run (Windows PowerShell)

```powershell
cd sealed
npm install
npm run dev
```

Open http://localhost:3000

No backend, no API keys, no env vars needed. All crypto runs in the browser (Web Crypto API),
data stays in localStorage on the device as ciphertext only.

Deploy: import this GitHub repo in Vercel → Framework Next.js → Deploy. No env vars.

## 60-second judge demo script

1. "Every KYC, age, or income check forces us to share full documents. Companies store copies.
   Leaks happen. We over-share forever."
2. Tap **Judge Demo Mode**. "Sample person vault is encrypted with AES-GCM. A server would see
   only this ciphertext." (show ciphertext preview)
3. "Now I issue an Age 18+ proof. The proof contains Yes, expiry, nonce, and a SHA-256 hash
   commitment. The date of birth is not in it."
4. "Verifier checks: VALID, Age 18+ = YES. They never saw DOB, name, income, or health note."
5. "I can expire or revoke any proof. Tampering with the proof makes it INVALID — try it."
6. Honest close: "This is a hash-commitment selective-disclosure prototype with real Web Crypto,
   not a full ZK-SNARK yet. Roadmap: ZK proofs, DID credentials, on-chain revocation registry."

## Features

- **Vault**: password → PBKDF2 (120k iterations) → AES-GCM encryption of profile fields.
  Lock/unlock, wrong password fails decryption, ciphertext preview.
- **Create Proof**: 5 claims, expiry 10 min–7 days, proof code with only result + commitment.
- **Verify Proof**: VALID / EXPIRED / REVOKED / INVALID (tamper test), raw-data-not-revealed list.
- **Consent & Audit**: issued proofs list, revoke, audit log.
- **Anonymous Report**: encrypt a whistleblowing message with vault key, export ciphertext.
- **Judge Demo Mode**: one tap, 4 steps, clearly labeled sample data.
- **Threat Model**: who we protect from, what we do not claim.
- EN / ไทย toggle for hero and main buttons. Mobile-friendly dark design.

## Honest tech notes (for judges)

- Real: PBKDF2 key derivation, AES-GCM authenticated encryption, SHA-256 commitments,
  random nonces, tamper detection via proof hash — all via Web Crypto API.
- Prototype limits: this is hash-commitment selective disclosure, **not** a ZK-SNARK.
  The proof asserts a claim evaluated from the user's own vault; production needs trusted
  issuers (government/bank DID credentials) so claims are issuer-signed.
- Revocation registry is local to the device in this prototype; production publishes a
  revocation list / on-chain registry so any verifier can check revocation.
- Roadmap: ZK range proofs (age/income), W3C Verifiable Credentials + DIDs, revocation registry,
  verifier SDK for KYC/age-gating without document storage.

## V2 — 1st prize push (26 Dec 2026)

- **QR Proof + share link**: proof encoded in URL hash (`#proof=...`), opening link auto-verifies; QR generated with `qrcode` library for scanning on another phone.
- **4 real-world scenarios**, one tap each: age check (bar/shop), student discount, income check (loan/rent), medicine taken (family).
- **Privacy Score**: data-fields-NOT-shared counter + Sealed vs normal KYC comparison table.
- **Verifier Dashboard**: verification history, valid/invalid stats, export audit log as JSON/text.
- **Proof card download**: `.txt` / `.json` proof card + print.
- **Crypto details panel**: PBKDF2 120k, AES-GCM 256, SHA-256 commitment, live nonce/commitment/hash/expiry from current proof.
- **Business & Roadmap**: users free, verifiers pay per check, verifier SDK; roadmap ZK range proofs → DID/VC → on-chain revocation → pilot.
- Hero 3-step visual, light theme kept, honest labeling kept: hash-commitment prototype, not full ZK-SNARK.

## Anti-sharing fix — a Yes cannot be shared to a friend

Problem: an eligible person could share their Yes QR/link to a non-eligible friend.
Fix, three locks together:

1. **One-time use** — every proof has a unique ID. Verifier marks it used; second
   verification (by anyone) shows **ALREADY USED**.
2. **Verifier challenge** — verifier screen shows a random 4-digit code. Proof creator
   must enter that code; proof includes it. Verifier only accepts a proof matching its
   current challenge, and the code rotates after every VALID proof. An old shared Yes
   fails with **INVALID — WRONG CHALLENGE**.
3. **Short expiry** — age/student proofs default to **2 minutes** with live countdown.

Plus a masked holder hint (first letter + short device hash); verifier can ask the
person to unlock their vault live on their own phone. Full identity binding
(DID/biometric/issuer-signed credentials) is roadmap — honest labeling kept.
Demo Mode auto-fills the challenge and shows the sharing test: verify again → ALREADY USED.

## Issuer Verification — self-typed data is NOT trusted

Trust problem: anyone can open the website, type age 18 themselves, and make a proof.
That proof is now clearly labeled **Self-claimed (not verified)** — verifier can reject it.

Trusted flow: **Bank / College / Government ID issuer checks the document once**
(Aadhaar/passport, salary slip/bank statement, student ID) **and signs a credential**
with a real **ECDSA P-256** signature (Web Crypto). Signature covers credential hash of
claim + result + holder hint + issued/expiry. Private key stays issuer-side (demo) and is
never in a proof; proof carries issuer public key + signature. Verifier checks signature:
tampering claim/result/holder breaks it → **INVALID — ISSUER SIGNATURE FAILED**.
Verifier result shows **Issuer-verified ✓ signed by Bank/College/Govt — signature VALID**
or **Self-claimed (not verified)**.

Judge Demo (Age 18+) and Bank/Age/Student/Income scenarios use issuer-verified
credentials by default. Medicine/family stays self-claimed.

Honest demo limit: demo issuer keys are generated in-browser and document check is
simulated. A signature proves "signed by that key"; real life verifier must check the
key belongs to a trusted issuer — **roadmap: DigiLocker / government DID issuer / bank
key registry integration**, then ZK proofs + on-chain revocation.

Pitch line: "Anyone typing age 18 is only self-claimed. In Sealed, Bank, College or
Government checks your document once and signs it. After that you prove Yes/No forever
without showing the document again — and tampering breaks the signature."

## 3 portals — User / Verifier / Issuer (home screen)

In real life Sealed has **3 separate portals**. In this hackathon demo all 3 live in
one website (tabs) so judges see the full flow on one laptop. Home hero has 3 big cards:

1. **👤 I am User** — normal person on their phone. My vault, create QR proof.
   Raw documents never leave the phone. Tabs: My Vault, Create Proof, Consent & Audit,
   Anonymous Report.
2. **🏪 I am Verifier** — shop / bank / landlord. Show 4-digit code, scan QR, see
   VALID Yes/No. Never sees DOB, exact income, or document copies.
   Tab: Verify Proof + Verifier Dashboard.
3. **🏛️ I am Issuer** — bank / college / government. Check document once, sign it.
   Never sees where/when the user later proves. Tab: Issuer Verify.

Judge Demo Mode stays prominent in the hero and runs all 3 portals in one tap.
Tabs are grouped and labeled by portal. Real product: user mobile app + verifier
web dashboard + issuer dashboard, separate logins.

## Routes — real Next.js routing

- `/` — Home: 3 portal cards (User / Verifier / Issuer) + Judge Demo CTA
- `/user` — User Portal: My Vault, Create Proof, Consent & Audit, Anonymous Report
  (`/user#create` opens Create Proof directly)
- `/verifier` — Verifier Portal: Verify Proof + Verifier Dashboard.
  QR share links point to `/verifier#proof=...` and auto-verify.
  Old `/#proof=...` links still work — home redirects them to `/verifier#proof=...`.
- `/issuer` — Issuer Portal: Bank / College / Government checks document once, signs
- `/demo` — Judge Demo + scenarios + Why Sealed / Threat Model / Business & Roadmap

Shared logic/components in `app/sealed-app.tsx`; each route is a thin page passing
its portal + starting tab. Top nav + footer nav link all portals on every route.

## Holder protection — stolen / borrowed phone cannot prove as you

Problem: a friend takes your phone and uses your proofs everywhere.
Fix, together:

1. **PIN required for EVERY proof** — Create Proof STEP 3 re-asks the vault
   PIN/password. It is checked by real AES-GCM decryption of the stored vault
   (no password is stored to compare). Wrong PIN = no proof. Unlocking once is
   not enough.
2. **Auto-lock** — vault locks itself immediately after each proof (QR stays on
   screen to show the verifier) and after 2 minutes of no activity.
3. **Wrong-try lockout** — 3 wrong passwords/PINs (unlock or proof PIN) lock the
   vault for 60 seconds with a live countdown, persisted so reload does not reset it.
4. **Verifier holder check** — result prominently shows holder hint + "Ask the
   person to unlock their vault live on their own phone. If they cannot, do not
   accept — borrowed/stolen phone."
5. Demo auto-fills the demo PIN (`demo1234`) in a visible PIN field; real PIN is
   known only to the owner. Roadmap: WebAuthn fingerprint/Face ID + remote revoke.

Pitch line: "Even if someone takes your phone, they cannot prove as you — every
proof needs your PIN, and the vault auto-locks after each proof."

## Fraud Protection — fraud type → protection

Fraud chance in identity checks is high, so Threat Model lists each fraud type
with its protection, and the Verifier Dashboard counts blocked fraud alerts
(ALREADY USED / WRONG CHALLENGE / INVALID / EXPIRED / REVOKED):

- **Fake self-claim** → issuer ECDSA signature; self-typed labeled not verified.
- **QR sharing / screenshot** → one-time use + verifier challenge + 2-min expiry.
- **Stolen / borrowed phone** → PIN per proof + auto-lock + 60s lockout + holder check.
- **Fake issuer** → signature check today; trusted issuer registry (DigiLocker /
  government DID / bank keys) is roadmap — honest limit, not faked.
- **Replay** → random nonce + unique proof ID + used-proof list + rotating challenge.
- **Tampering** → SHA-256 proof hash + issuer signature → INVALID.

Honest limits: PIN + phone together can still prove as you (like a bank app);
revocation/used lists are local in this prototype; demo issuers simulate the
document check.

## Health Data Sovereignty (/health)

Longevity Month health data (sleep, steps, HRV, glucose, weight) encrypted on
device with PBKDF2 + AES-GCM; sample data clearly labeled. Add/edit days,
lock/unlock. Permission sharing to Doctor / Research / Family / Insurer:
Yes/No claims (Slept 7h+, Steps 8,000+, HRV healthy, Glucose in range) plus
only raw fields the user permits, with expiry, QR share card and revoke.
Research comparison uses bucket (range label) only vs demo group average —
raw data never leaves the device. Honest prototype, no medical diagnosis.
