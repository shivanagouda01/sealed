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
          <a href="#storage">Where is data stored?</a>
        </nav>
      </div>

      <section className="hero">
        <span className="badge">SEALED · PRIVACY &amp; DATA SOVEREIGNTY · HEALTH</span>
        <h1>Your health data.<br />Your permission.</h1>
        <p className="sub"><b>Real-world problem:</b> wearable and health apps collect your sleep, steps, HRV and glucose every day. Companies, insurers and employers can misuse that data, and you cannot control it — yet sharing safely with your doctor or a research study means sending raw reports and copies others keep forever.</p>
        <p className="sub">Sealed Health keeps that data encrypted on <b>your device</b>. Doctor, research or family gets only Yes/No claims — or raw fields you permit — for a limited time. Revoke anytime, audit every share.</p>
        <div className="steps3">
          <div className="step"><span>1</span><b>Import health data</b><p>Manual entry or CSV import from wearable/health app. Sample data labeled.</p></div>
          <div className="step"><span>2</span><b>Encrypt on device</b><p>AES-GCM vault, password never stored, no server copy.</p></div>
          <div className="step"><span>3</span><b>Permission share claims</b><p>Slept 7h+ · Steps 8,000+ · Glucose in range. Raw only if you permit.</p></div>
          <div className="step"><span>4</span><b>Doctor / research verify</b><p>QR share card with expiry and hash, bucket-only research.</p></div>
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

      <section className="card" id="storage">
        <h2>💾 Where is data stored?</h2>
        <div className="grid">
          <div className="scenario"><b>📱 On your device only</b><p className="small">No server, no database, no Supabase. Health data is encrypted and stored only in this browser&apos;s localStorage on your phone/laptop, as ciphertext — unreadable locked code.</p></div>
          <div className="scenario"><b>🔑 Password never stored</b><p className="small">Your password creates the encryption key (PBKDF2, 120,000 rounds) and is never saved or sent anywhere. Wrong password = decryption fails, data stays sealed.</p></div>
          <div className="scenario"><b>📷 QR has claims only</b><p className="small">Share QR contains only Yes/No claims, permitted fields, expiry and a hash. Hidden raw fields are not in the QR.</p></div>
          <div className="scenario"><b>⚠️ Clear browser = vault gone</b><p className="small">If browser data is cleared, the encrypted vault is deleted and cannot be recovered. Roadmap: encrypted backup + recovery, wearable sync, secure research aggregation / ZK.</p></div>
        </div>
        <p className="small"><b>Honest prototype:</b> real browser encryption and permission sharing; sample Longevity Month data is labeled demo data; no medical diagnosis. Production needs encrypted backup, device biometrics and secure aggregation.</p>
      </section>

      <footer className="footnav">
        <a href="#vault">Health Vault</a><a href="#share">Share</a><a href="#research">Research</a><a href="#audit">Audit</a><a href="#storage">Where is data stored?</a>
      </footer>
      <p className="small" style={{ textAlign: "center" }}>Sealed Health · ETHChiangmai &amp; Longevity Hackathon 2026 · Privacy &amp; Data Sovereignty · Demo data is clearly labeled</p>
    </main>
  );
}
