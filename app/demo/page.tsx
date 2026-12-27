import { Footer, StepFlow, TopBar } from "../ui";

export default function Page() {
  return (
    <main className="wrap">
      <TopBar page="demo" />
      <section className="hero judge-hero">
        <span className="badge">JUDGE DEMO · 90 SECONDS</span>
        <h1>Demo in 3 steps.</h1>
        <p className="solution">Message → Health → Kleros. Each opens on its own page.</p>
        <StepFlow steps={[
          { title: "One-Time Message", text: "Seal a secret, open once, it burns." },
          { title: "Health Yes / No", text: "Approve fixed questions, doctor learns no raw values." },
          { title: "Kleros Agents", text: "Escrow + stake, dispute ruling moves payment." },
          { title: "Privacy Score", text: "92/100, 35 raw values not shared, 0 in link." },
          { title: "Honest labels", text: "Mock signature + simulated ruling, said openly." },
        ]} />
        <div className="hero-actions">
          <a className="btn green" href="/message">1 · ✉️ Message</a>
          <a className="btn" href="/health">2 · ❤️ Health</a>
          <a className="btn ghost" href="/kleros">3 · ⚖️ Kleros</a>
        </div>
      </section>
      <Footer />
    </main>
  );
}
