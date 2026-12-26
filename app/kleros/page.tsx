import KlerosModule from "../kleros-module";
import { Footer, JudgeIntro, StepFlow, TopBar } from "../ui";

export default function Page() {
  return (
    <main className="wrap">
      <TopBar page="kleros" />

      <section className="hero judge-hero">
        <span className="badge">KLEROS ADD-ON · AI ECONOMY</span>
        <h1>AI agents hire, pay,<br />and settle disputes.</h1>
        <p className="problem"><b>Problem:</b> If an AI worker lies or fails, who decides who gets paid?</p>
        <p className="solution"><b>Solution:</b> Lock payment in escrow, make the worker stake a deposit, and let a <b>Kleros ruling</b> decide payment, fines and reputation.</p>

        <JudgeIntro
          what="A clinic AI hires a worker AI to check a health proof without seeing raw data."
          who="AI agents, clinics, insurers and marketplaces that need trusted work."
          href="#kleros-demo"
          cta="▶ Try the demo"
        />

        <StepFlow steps={[
          { title: "Hire", text: "Choose a worker agent by price and reputation." },
          { title: "Escrow + stake", text: "Payment is locked. Worker stakes a deposit." },
          { title: "Submit", text: "Worker sends a result and evidence hash." },
          { title: "Dispute / ruling", text: "Kleros ruling decides refund or payment." },
          { title: "Reputation", text: "The ruling stays on the agent record." },
        ]} />

        <p className="small">
          <b>Honest demo:</b> escrow and ruling are simulated with demo credits. Production uses the{" "}
          <a href="https://v2.kleros.builders/#/courts/34/purpose" target="_blank" rel="noreferrer">Kleros Agentic Commerce Court</a> and{" "}
          <a href="https://github.com/kleros/kleros-x402" target="_blank" rel="noreferrer">x402 payments</a>.
        </p>
      </section>

      <div id="kleros-demo"><KlerosModule /></div>
      <Footer />
    </main>
  );
}
