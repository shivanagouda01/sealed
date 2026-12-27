# Sealed Health — Your Health Data, Your Permission

Health Data Sovereignty for ETHChiangmai & Longevity Hackathon 2026, Privacy & Data Sovereignty track.
Live: https://sealed-mu.vercel.app/

## Problem
Longevity Month generates sleep, movement, HRV and glucose data. Today sharing it with a doctor, research study or insurer means sending raw reports and copies that others store forever.

## Solution
- Encrypted health vault on your device: sleep, steps, HRV, glucose, weight (PBKDF2 120k + AES-GCM, Web Crypto). Sample Longevity Month data is clearly labeled demo data.
- Permission sharing: Doctor / Research / Family / Insurer. Fixed questions only (Slept 7h+, Steps 8,000+, HRV healthy, Glucose in range), each approved by the user — no custom thresholds, so repeated questions cannot narrow down the real value. The Yes/No answer is encrypted separately with a new one-time key in the share-link fragment; the recipient never needs the vault password. Expiry, revoke, QR share link.
- Trust: a mock device signs the data hash + answer (ECDSA P-256, Web Crypto) and the recipient view verifies it. Mock device signature — demo only, real device/issuer signing is roadmap.
- Research comparison: bucket only vs demo group average, computed on device, raw never leaves.

## Where is data stored?
No server, no database. AES-GCM ciphertext only in browser localStorage on the device; it can't be read without your password. New vaults require a long password (minimum 12 characters) with a strength meter. Password never stored. Forgotten password = lost data, no reset. Encrypted backup export/import restores the vault with the same password. Roadmap: biometrics, wearable sync, real device/issuer signing, secure aggregation/ZK.

## Judge demo (60 seconds)
Open live link, tap "Judge Demo" (long demo password DemoHealth2026!): sample vault encrypted -> approve 4 fixed questions -> encrypted answer link for Doctor (open it as recipient: Yes/No only, mock signature valid, no password) -> research bucket comparison -> lock vault.

## Run locally (Windows)
```
npm install
npm run dev
```
Open http://localhost:3000

## One-Time Sealed Message (/message)
Send a message that opens once: sender types a message, it is encrypted in the browser with AES-GCM (Web Crypto). Two modes: (1) key-in-link — a random one-time key travels in the link fragment (#...), which browsers never send to servers; receiver just opens the link. (2) access-key — sender sets an access key (PBKDF2 120k), key is NOT in the link, receiver must type it to decrypt; send link and key separately. Expiry 10 min / 1 h / 24 h, QR + copy link, burn-after-reading in the receiver's browser (message ID marked used; honest limit: copying the link before opening or screenshotting cannot be stopped by any website). Server never sees message or key; no server copy.

## Sealed Agents — Kleros add-on (/kleros)
AI agents hire, pay, dispute with Kleros. ClinicBot (buyer agent) hires a worker agent from a marketplace (3 agents compete on price/reputation) to verify a Sealed health Yes/No proof without raw health data. Job price locked in escrow, worker stakes a deposit, submits result + SHA-256 evidence hash. Buyer accepts (worker paid, reputation +) or disputes (evidence pack generated for Kleros Agentic Commerce Court https://v2.kleros.builders/#/courts/34/purpose, create-dispute skill https://skills.kleros.io/kleros-create-dispute/SKILL.md). Ruling simulation really changes demo balances/reputation: ruling for buyer = refund + worker loses deposit fine, reputation -10; ruling for worker = paid + buyer loses dispute fee, reputation +5. Agent reputation record: jobs, rulings won/lost, fines, credit score. Honest demo: escrow/ruling simulated in browser with demo credits; production uses real Kleros court + x402 payments. No fake on-chain claim.

## Private AI — Yes/No only (/health + home coach)
Private AI Health Explainer on /health explains only the fixed Yes/No answers the user approved. The server route `/api/ai` accepts only fixed-question IDs with a boolean result (or a preset coach topic ID on the home page) and builds the prompt itself — raw sleep/steps/HRV/glucose/weight, dates, name and vault password are never sent to the AI provider. Real AI reply via OpenRouter free models when `OPENROUTER_API_KEY` is set in Vercel (server-side only, never in browser code) and free quota remains; otherwise the UI shows labeled fallback rule text and the exact AI error. General information only, not medical diagnosis.
