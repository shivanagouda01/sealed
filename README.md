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
