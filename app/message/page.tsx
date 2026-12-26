import MessageModule from "../message-module";

export default function Page() {
  return (
    <main className="wrap">
      <div className="topbar">
        <a className="brand" href="/">🔐 Sealed Health</a>
        <nav className="topnav">
          <a href="/#vault">Health Vault</a>
          <a href="/#share">Share</a>
          <a className="on" href="/message">✉️ One-Time Message</a>
          <a href="/#storage">Where is data stored?</a>
        </nav>
      </div>

      <section className="hero">
        <span className="badge">SEALED · ONE-TIME MESSAGE</span>
        <h1>Send a message<br />that opens once.</h1>
        <p className="sub">Your message is <b>encrypted with a one-time key</b> in your browser. The other person opens the link and <b>decrypts it with that key</b> — once, then it burns. The server never sees the message or the key.</p>
        <div className="steps3">
          <div className="step"><span>1</span><b>Type &amp; seal</b><p>Message encrypted with AES-GCM. Choose key-in-link, or your own access key.</p></div>
          <div className="step"><span>2</span><b>Send link / QR</b><p>Expiry 10 minutes, 1 hour or 24 hours. Access key? Send it separately.</p></div>
          <div className="step"><span>3</span><b>Opens once, burns</b><p>Receiver decrypts, reads, burns. Same link will not show it again in that browser.</p></div>
        </div>
      </section>

      <MessageModule />

      <footer className="footnav">
        <a href="/">Health Vault</a><a href="/message">✉️ One-Time Message</a><a href="/#storage">Where is data stored?</a>
      </footer>
      <p className="small" style={{ textAlign: "center" }}>Sealed · ETHChiangmai &amp; Longevity Hackathon 2026 · Privacy &amp; Data Sovereignty · No server, no message copy</p>
    </main>
  );
}
