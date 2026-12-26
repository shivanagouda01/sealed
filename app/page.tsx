import HealthModule from "./health-module";

export default function Page() {
  return (
    <main className="wrap">
      <div className="topbar">
        <a className="brand" href="/">🔐 Sealed Health</a>
        <nav className="topnav">
          <a className="on" href="#vault">Health Vault</a>
          <a href="#share">Share</a>
          <a href="#research">Research</a><a href="#audit">Audit</a>
          <a href="/message">✉️ One-Time Message</a>
          <a href="/kleros">⚖️ Sealed Agents · Kleros</a>
          <a href="#storage">Where is data stored?</a>
        </nav>
      </div>

      <section className="hero">
        <span className="badge">SEALED · PRIVACY &amp; DATA SOVEREIGNTY · HEALTH</span>
        <h1>Your health data.<br />Your permission.</h1>
        <p className="sub"><b>Real-world problem:</b> wearable and health apps collect your sleep, steps, HRV and glucose every day. Companies, insurers and employers can misuse that data, and you cannot control it — yet sharing safely with your doctor or a research study means sending raw reports and copies others keep forever.</p>
        <p className="sub">Sealed Health keeps that data encrypted on <b>your device</b>. Doctor, research or family gets only Yes/No answers to fixed questions you approve, encrypted in a share link for a limited time. Revoke anytime, audit every share.</p>
        <div className="steps3">
          <div className="step"><span>1</span><b>Import health data</b><p>Manual entry or CSV import from wearable/health app. Sample data labeled.</p></div>
          <div className="step"><span>2</span><b>Encrypt on device</b><p>Web Crypto PBKDF2 + AES-GCM vault, long password required, password never stored, no server copy. It can't be read without your password.</p></div>
          <div className="step"><span>3</span><b>Permission share claims</b><p>Fixed questions only — Slept 7h+ · Steps 8,000+ · Glucose in range — each approved by you. No custom thresholds.</p></div>
          <div className="step"><span>4</span><b>Doctor / research verify</b><p>Answer encrypted with a one-time key in the share link/QR. Recipient never needs your password. Mock device signature included (demo only).</p></div>
          <div className="step"><span>5</span><b>Revoke + audit</b><p>Cancel permission anytime, see every share in audit log.</p></div>
        </div>
        <div className="stats">
          <div className="stat"><b>AES-GCM</b><span>real encryption in browser</span></div>
          <div className="stat"><b>0 server copies</b><span>no backend, no database</span></div>
          <div className="stat"><b>Yes / No</b><span>only what recipient sees</span></div>
          <div className="stat"><b>Revoke</b><span>permission you control</span></div>
        </div>
      </section>

      <HealthModule />

      <section className="card" id="message">
        <h2>✉️ One-Time Sealed Message</h2>
        <p className="note">Same lock, for any secret: type a message, it is <b>encrypted with a one-time key</b>, and the other person <b>decrypts it with that key</b> — once, then it burns. Two ways: key inside the link (easy), or your own <b>access key</b> sent separately (safer). Expiry 10 minutes / 1 hour / 24 hours. The server never sees the message or the key.</p>
        <a className="btn" href="/message">✉️ Send a one-time sealed message</a>
      </section>

      <section className="card" id="kleros">
        <h2>⚖️ Sealed Agents — AI agents hire, pay, dispute with Kleros</h2>
        <p className="note">Kleros add-on: a clinic AI agent hires a worker AI agent to verify a Sealed health proof. Payment locked in escrow, worker stakes a deposit, result comes with an evidence hash — <b>no raw health data</b>. If the buyer disputes, a <b>Kleros ruling decides who gets paid</b>, who loses the deposit, and what stays on the agent&apos;s reputation record.</p>
        <a className="btn" href="/kleros">⚖️ Try Sealed Agents demo</a>
      </section>

      <section className="card" id="storage">
        <h2>💾 Where is data stored?</h2>
        <div className="grid">
          <div className="scenario"><b>📱 On your device only</b><p className="small">No server, no database, no Supabase. Health data is encrypted and stored only in this browser&apos;s localStorage on your phone/laptop, as AES-GCM ciphertext — it can't be read without your password.</p></div>
          <div className="scenario"><b>🔑 Password never stored</b><p className="small">Your long password (minimum 12 characters) creates the encryption key (PBKDF2, 120,000 rounds) and is never saved or sent anywhere. Wrong password = decryption fails. Forgotten password = lost data; there is no reset.</p></div>
          <div className="scenario"><b>📷 QR opens an encrypted answer</b><p className="small">The Yes/No answer is encrypted separately with a new one-time key in the share-link fragment. The recipient sees only approved answers — never your password or raw data. Anyone with the full link can open it until expiry, so send it privately.</p></div>
          <div className="scenario"><b>💾 Encrypted backup</b><p className="small">Export an encrypted backup file and import it later with your password to restore. The backup can't be read without your password — forgotten password still means lost data. Roadmap: wearable sync, real device/issuer signing, secure research aggregation / ZK.</p></div>
        </div>
        <p className="small"><b>Honest prototype:</b> real browser Web Crypto encryption, one-time-key answer sharing and mock device signature (demo only — real device/issuer signing is roadmap); sample Longevity Month data is labeled demo data; no medical diagnosis. Production needs encrypted backup, device biometrics and secure aggregation.</p>
      </section>

      <footer className="footnav">
        <a href="#vault">Health Vault</a><a href="#share">Share</a><a href="#research">Research</a><a href="#audit">Audit</a><a href="/message">✉️ One-Time Message</a><a href="/kleros">⚖️ Sealed Agents · Kleros</a><a href="#storage">Where is data stored?</a>
      </footer>
      <p className="small" style={{ textAlign: "center" }}>Sealed Health · ETHChiangmai &amp; Longevity Hackathon 2026 · Privacy &amp; Data Sovereignty · Demo data is clearly labeled</p>
    </main>
  );
}
