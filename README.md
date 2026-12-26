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
