import HealthModule from "../health-module";
import { Footer, JudgeIntro, StepFlow, TopBar } from "../ui";

export default function Page() {
  return (
    <main className="wrap">
      <TopBar page="health" />

      <section className="hero judge-hero">
        <span className="badge">PRIVACY &amp; DATA SOVEREIGNTY · HEALTH</span>
        <h1>Your health data.<br />Your permission.</h1>
        <p className="problem"><b>Problem:</b> Health apps collect your sleep, steps, HRV and glucose. Sharing with a doctor or research usually means giving raw data others keep forever.</p>
        <p className="solution"><b>Solution:</b> Sealed encrypts health data on your device. You share only approved <b>Yes / No answers</b> — never the raw data.</p>

        <div className="hero-actions">
          <a className="btn green" href="#vault">▶ Health Demo</a>
          <a className="btn" href="/message">✉️ One-Time Message</a>
          <a className="btn ghost" href="/kleros">⚖️ Kleros Agents</a>
        </div>
        <p className="small hero-links">
          Live: <a href="https://sealed-mu.vercel.app/">sealed-mu.vercel.app</a> ·{" "}
          Code: <a href="https://github.com/shivanagouda01/sealed" target="_blank" rel="noreferrer">github.com/shivanagouda01/sealed</a>
        </p>

        <JudgeIntro
          what="A private health vault. It shares answers, not raw health data."
          who="People, doctors, family and research studies."
          href="#vault"
          cta="▶ Try the demo"
        />

        <StepFlow steps={[
          { title: "Import", text: "Add data manually or import a CSV file." },
          { title: "Encrypt", text: "Data is locked on this device with your password." },
          { title: "Approve questions", text: "You choose each fixed Yes / No question." },
          { title: "Share with doctor", text: "Send an encrypted link or QR. No raw data inside." },
          { title: "Research bucket", text: "Compare a range only. Raw values never leave." },
        ]} />
      </section>

      <section className="card wow" aria-label="Why Sealed is different">
        <span className="badge">JUDGE WOW · YES / NO ONLY</span>
        <h2>Share the answer. Not the data.</h2>
        <div className="wow-grid">
          <div className="score-ring"><b>92</b><span>/100<br/>Disclosure<br/>Privacy Score*</span></div>
          <div className="wow-stat"><b>35</b><span>raw health values NOT shared in demo (7 days × 5 fields)</span></div>
          <div className="wow-stat"><b>0</b><span>raw fields in the share link</span></div>
          <div className="wow-stat"><b>4</b><span>fixed Yes / No questions max — you approve each one</span></div>
        </div>
        <p className="small">*Demo formula, shown honestly: 100 − 1 per approved answer − 4 because device signature is mocked in this prototype. No fake ZK claim.</p>
        <div className="tablewrap"><table className="compare">
          <thead><tr><th>Sharing way</th><th>Doctor / AI learns</th><th>Raw values kept?</th><th>You control expiry?</th></tr></thead>
          <tbody>
            <tr><td>📄 Raw report / screenshot</td><td>Everything: exact sleep, steps, HRV, glucose, weight, dates</td><td>❌ Yes, forever</td><td>❌ No</td></tr>
            <tr><td>✂️ Selected exact values</td><td>Exact numbers for chosen sections</td><td>⚠️ Yes, chosen values</td><td>⚠️ Sometimes</td></tr>
            <tr className="sealed-row"><td>🔐 <b>Sealed</b></td><td><b>Only approved Yes / No answers</b></td><td>✅ <b>0 raw fields</b></td><td>✅ Expiry + revoke + audit</td></tr>
          </tbody>
        </table></div>
        <div className="anti-oracle">
          <div><b>🚫 Anti-oracle: custom questions blocked</b><p>“Over 7h?” → “Over 7.5h?” → “Over 7.25h?” would slowly reveal your real sleep. Sealed refuses that game.</p></div>
          <div className="oracle-flow"><span>7h? ✕</span><span>7.5h? ✕</span><span>7.25h? ✕</span><b>Only 4 fixed questions ✓</b></div>
        </div>
      </section>

      <HealthModule />

      <section className="card" id="storage">
        <h2>Where is data stored?</h2>
        <div className="grid">
          <div className="scenario"><b>📱 On your device</b><p className="small">No server and no database. Only encrypted data is stored in this browser.</p></div>
          <div className="scenario"><b>🔑 Password not stored</b><p className="small">It can&apos;t be read without your password. Forgotten password means lost data.</p></div>
          <div className="scenario"><b>📷 Share link</b><p className="small">The link contains an encrypted Yes / No answer and a one-time key. Send it privately.</p></div>
          <div className="scenario"><b>💾 Backup</b><p className="small">Export an encrypted backup. Import it later and unlock with your password.</p></div>
        </div>
        <p className="small"><b>Honest prototype:</b> real Web Crypto encryption (PBKDF2 + AES-GCM), labeled sample data, and a clearly labeled mock device signature. No medical diagnosis.</p>
      </section>

      <Footer />
    </main>
  );
}
