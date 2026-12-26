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
