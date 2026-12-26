import MessageModule from "../message-module";
import { Footer, JudgeIntro, StepFlow, TopBar } from "../ui";

export default function Page() {
  return (
    <main className="wrap">
      <TopBar page="message" />

      <section className="hero judge-hero">
        <span className="badge">SEALED · ONE-TIME MESSAGE</span>
        <h1>Send a message<br />that opens once.</h1>
        <p className="problem"><b>Problem:</b> Normal messages can be copied and kept forever.</p>
        <p className="solution"><b>Solution:</b> Encrypt the message with a one-time key. The receiver opens it once, then it burns in that browser.</p>

        <JudgeIntro
          what="A secret message locked in your browser. Only the key holder can open it."
          who="Anyone sending a password, code or private note to one person."
          href="#send"
          cta="▶ Try the demo"
        />

        <StepFlow steps={[
          { title: "Type", text: "Write the secret message." },
          { title: "Choose the key", text: "Key in the link, or a separate access key." },
          { title: "Seal", text: "Choose expiry and encrypt the message." },
          { title: "Send", text: "Copy the link or show the QR code." },
          { title: "Open once", text: "Receiver reads it, then it burns." },
        ]} />
      </section>

      <MessageModule />
      <Footer />
    </main>
  );
}
