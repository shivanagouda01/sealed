# Sealed Health — Your Health Data, Your Permission

Health Data Sovereignty for ETHChiangmai & Longevity Hackathon 2026, Privacy & Data Sovereignty track.
Live: https://sealed-mu.vercel.app/

## Problem
Longevity Month generates sleep, movement, HRV and glucose data. Today sharing it with a doctor, research study or insurer means sending raw reports and copies that others store forever.

## Solution
- Encrypted health vault on your device: sleep, steps, HRV, glucose, weight (PBKDF2 120k + AES-GCM, Web Crypto). Sample Longevity Month data is clearly labeled demo data.
- Permission sharing: Doctor / Research / Family / Insurer, Yes/No claims (Slept 7h+, Steps 8,000+, HRV healthy, Glucose in range), raw fields only if permitted, expiry, revoke, QR share card.
- Research comparison: bucket only vs demo group average, computed on device, raw never leaves.

## Where is data stored?
No server, no database. Encrypted ciphertext only in browser localStorage on the device. Password never stored. QR contains only claims/permitted fields/expiry/hash. Clear browser data = vault gone. Roadmap: encrypted backup/recovery, biometrics, wearable sync, secure aggregation/ZK.

## Judge demo (60 seconds)
Open live link, tap "Judge Demo" (password demo1234): sample vault encrypted -> Doctor share with claims only -> research bucket comparison -> lock vault.

## Run locally (Windows)
```
npm install
npm run dev
```
Open http://localhost:3000
