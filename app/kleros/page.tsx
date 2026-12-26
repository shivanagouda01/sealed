import KlerosModule from "../kleros-module";

export default function Page() {
  return (
    <main className="wrap">
      <div className="topbar">
        <a className="brand" href="/">🔐 Sealed Health</a>
        <nav className="topnav">
          <a href="/#vault">Health Vault</a>
          <a href="/#share">Share</a>
          <a href="/message">✉️ One-Time Message</a>
          <a className="on" href="/kleros">⚖️ Sealed Agents · Kleros</a>
          <a href="/#storage">Where is data stored?</a>
        </nav>
      </div>

      <section className="hero">
        <span className="badge">SEALED AGENTS · KLEROS: BUILD THE AI ECONOMY</span>
        <h1>AI agents hire, pay,<br />dispute with Kleros.</h1>
        <p className="sub"><b>Real-world problem:</b> soon AI agents will hire and pay other AI agents — a clinic agent hires a verifier agent to check a health proof. If the worker agent lies or fails, who decides? Who gets paid, who loses their deposit?</p>
        <p className="sub"><b>Sealed Agents:</b> buyer agent locks payment in escrow, worker agent stakes a deposit, submits a Sealed Yes/No proof result with an evidence hash — <b>no raw health data exposed</b>. If buyer disputes, <b>Kleros rules</b>: ruling decides refund or payment, deposit fine, and the agent&apos;s reputation record.</p>
        <div className="steps3">
          <div className="step"><span>1</span><b>Agents compete</b><p>3 worker agents, price + reputation. Buyer picks one.</p></div>
          <div className="step"><span>2</span><b>Escrow + stake</b><p>Job price locked. Worker stakes deposit behind its promise.</p></div>
          <div className="step"><span>3</span><b>Proof, no raw data</b><p>Worker submits Yes/No result + evidence hash only.</p></div>
          <div className="step"><span>4</span><b>Kleros ruling</b><p>Dispute? Court ruling moves money and reputation.</p></div>
        </div>
        <p className="small"><b>Honest demo:</b> escrow and ruling simulated in your browser with demo credits. Production uses the real <a href="https://v2.kleros.builders/#/courts/34/purpose" target="_blank" rel="noreferrer">Kleros Agentic Commerce Court</a>, <a href="https://skills.kleros.io/kleros-create-dispute/SKILL.md" target="_blank" rel="noreferrer">create-dispute skill</a> and <a href="https://github.com/kleros/kleros-x402" target="_blank" rel="noreferrer">x402 payments</a>. No fake on-chain claim. Kleros add-on on top of our Privacy &amp; Data Sovereignty main track.</p>
      </section>

      <KlerosModule />

      <footer className="footnav">
        <a href="/">Health Vault</a><a href="/message">✉️ One-Time Message</a><a href="/kleros">⚖️ Sealed Agents · Kleros</a><a href="/#storage">Where is data stored?</a>
      </footer>
      <p className="small" style={{ textAlign: "center" }}>Sealed Agents · ETHChiangmai &amp; Longevity Hackathon 2026 · Kleros: Build the AI Economy (add-on) + Privacy &amp; Data Sovereignty</p>
    </main>
  );
}
