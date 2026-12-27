import HashRedirect from "./hash-redirect";
import { Footer, StepFlow, TopBar } from "./ui";

export default function Page() {
  return (
    <main className="wrap">
      <HashRedirect />
      <TopBar page="home" />

      <section className="hero judge-hero">
        <span className="badge">PRIVACY &amp; DATA SOVEREIGNTY · + KLEROS</span>
        <h1>Share the answer.<br />Not the data.</h1>
        <p className="problem"><b>Problem:</b> Sharing health data means giving raw sleep, steps, HRV and glucose copies others keep forever.</p>
        <p className="solution"><b>Solution:</b> Sealed encrypts on your device. You share only approved <b>Yes / No answers</b> — never the raw data.</p>
        <div className="hero-actions">
          <a className="btn green" href="/demo">▶ Judge Demo</a>
          <a className="btn" href="/health">❤️ Health Vault</a>
          <a className="btn ghost" href="/message">✉️ One-Time Message</a>
        </div>
        <p className="small hero-links">
          Live: <a href="https://sealed-mu.vercel.app/">sealed-mu.vercel.app</a> ·{" "}
          Code: <a href="https://github.com/shivanagouda01/sealed" target="_blank" rel="noreferrer">github.com/shivanagouda01/sealed</a>
        </p>
        <StepFlow steps={[
          { title: "Health", text: "Encrypted vault, Yes / No share." },
          { title: "Message", text: "One-time secret, burns after reading." },
          { title: "Kleros", text: "Agents escrow, stake, dispute ruling." },
          { title: "Control", text: "Expiry, revoke, audit log." },
          { title: "Honest", text: "Mock parts labeled, no fake ZK." },
        ]} />
      </section>

      <section className="grid" aria-label="Sealed pages">
        <a className="scenario" href="/health"><b>❤️ Health Vault →</b><p className="small">Import sleep, steps, HRV, glucose. Encrypt on device. Approve 4 fixed Yes / No questions for doctor or research.</p></a>
        <a className="scenario" href="/message"><b>✉️ One-Time Message →</b><p className="small">Encrypt a secret with key-in-link or separate access key. Opens once, then burns in that browser.</p></a>
        <a className="scenario" href="/kleros"><b>⚖️ Kleros Agents →</b><p className="small">AI agents hire, escrow, stake. Dispute ruling decides payment, deposit and reputation.</p></a>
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
