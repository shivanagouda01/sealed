type Page = "home" | "health" | "message" | "kleros" | "demo" | "autofill";

const NAV: { id: Page; href: string; label: string }[] = [
  { id: "home", href: "/", label: "🏠 Home" },
  { id: "health", href: "/health", label: "❤️ Health" },
  { id: "message", href: "/message", label: "✉️ Message" },
  { id: "kleros", href: "/kleros", label: "⚖️ Kleros" },
  { id: "autofill", href: "/autofill", label: "🛡️ Guard" },
  { id: "demo", href: "/demo", label: "▶ Demo" },
];

export function TopBar({ page }: { page: Page }) {
  return (
    <header className="topbar">
      <a className="brand" href="/">🔐 Sealed</a>
      <nav className="topnav" aria-label="Sealed pages">
        {NAV.map((n) => (
          <a key={n.id} className={n.id === page ? "on" : ""} href={n.href}>{n.label}</a>
        ))}
      </nav>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="judge-footer">
      <nav className="footnav" aria-label="Footer">
        {NAV.map((n) => <a key={n.id} href={n.href}>{n.label}</a>)}
        <a href="https://github.com/shivanagouda01/sealed" target="_blank" rel="noreferrer">GitHub</a>
      </nav>
      <p>
        <b>Privacy &amp; Data Sovereignty</b> main track + <b>Kleros</b> add-on ·
        ETHChiangmai &amp; Longevity Hackathon 2026
      </p>
      <p className="small">
        Honest prototype: real browser encryption. Sample data is labeled.
        Mock device signature and Kleros escrow/ruling are demo simulations — no fake claims.
      </p>
    </footer>
  );
}

export function JudgeIntro({ what, who, href, cta }: { what: string; who: string; href: string; cta: string }) {
  return (
    <div className="judge-intro">
      <div><span>What is this?</span><p>{what}</p></div>
      <div><span>Who is it for?</span><p>{who}</p></div>
      <a className="btn green judge-try" href={href}>{cta}</a>
    </div>
  );
}

export function StepFlow({ steps }: { steps: { title: string; text: string }[] }) {
  return (
    <ol className="stepflow" aria-label="How it works">
      {steps.map((s, i) => (
        <li key={s.title}>
          <span>{i + 1}</span>
          <div><b>{s.title}</b><p>{s.text}</p></div>
        </li>
      ))}
    </ol>
  );
}
