import AutofillModule from "../autofill-module";
import { Footer, JudgeIntro, StepFlow, TopBar } from "../ui";

export default function Page() {
  return (
    <main className="wrap">
      <TopBar page="autofill" />
      <section className="hero judge-hero">
        <span className="badge">AUTO-FILL GUARD · EXTENSION-STYLE DEMO</span>
        <h1>Other sites ask raw.<br />Sealed answers Yes / No.</h1>
        <p className="problem"><b>Problem:</b> Signup and insurance forms ask exact sleep, steps, HRV and glucose — then keep those raw values forever.</p>
        <p className="solution"><b>Solution:</b> Sealed Guard auto-detects raw health fields, blocks them, and offers approved <b>Yes / No answers</b> instead.</p>
        <JudgeIntro
          what="An extension-style guard that stops raw health auto-fill on other websites."
          who="Anyone filling health, wellness, insurance or research forms."
          href="#guard"
          cta="▶ Try the guard"
        />
        <StepFlow steps={[
          { title: "Detect", text: "Guard scans the form for raw health fields." },
          { title: "Warn", text: "Popup shows exactly what the site wants." },
          { title: "Approve", text: "You tick each fixed Yes / No question." },
          { title: "Block raw", text: "Form gets answers only. 0 raw fields sent." },
        ]} />
      </section>
      <div id="guard"><AutofillModule /></div>
      <Footer />
    </main>
  );
}
