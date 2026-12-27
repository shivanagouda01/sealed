"use client";
import { useEffect, useRef, useState } from "react";

const FIELDS = [
  { id: "sleep", label: "Sleep hours last night", placeholder: "e.g. 7.42", question: "Slept 7h+?", answer: "YES" },
  { id: "steps", label: "Steps today", placeholder: "e.g. 9,240", question: "Steps 8,000+?", answer: "YES" },
  { id: "hrv", label: "HRV (ms)", placeholder: "e.g. 54", question: "HRV healthy?", answer: "YES" },
  { id: "glucose", label: "Glucose (mg/dL)", placeholder: "e.g. 118", question: "Glucose in range?", answer: "YES" },
] as const;

type Stage = "idle" | "scanning" | "detected" | "protected";

export default function AutofillModule() {
  const [stage, setStage] = useState<Stage>("idle");
  const [approved, setApproved] = useState<Record<string, boolean>>({ sleep: true, steps: true, hrv: true, glucose: true });
  const [popupOpen, setPopupOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const scan = () => {
    if (stage === "scanning" || stage === "protected") return;
    setStage("scanning"); setPopupOpen(false);
    timer.current = setTimeout(() => { setStage("detected"); setPopupOpen(true); }, 900);
  };

  useEffect(() => {
    const t = setTimeout(scan, 700);
    return () => { clearTimeout(t); if (timer.current) clearTimeout(timer.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const approvedCount = FIELDS.filter((f) => approved[f.id]).length;
  const detected = stage === "detected" || stage === "protected";

  const protect = () => { setStage("protected"); };
  const reset = () => { setStage("idle"); setPopupOpen(false); setTimeout(scan, 350); };

  return (
    <section className="guard-stage" aria-label="Auto-Fill Guard demo">
      <div className="browser-mock">
        <div className="browser-bar">
          <span className="dots"><i /><i /><i /></span>
          <span className="urlbar">🔒 wellness-check.example/signup <em>(simulated other website)</em></span>
          <button type="button" className={`ext-icon ${detected ? "alert" : ""}`} onClick={() => detected && setPopupOpen(!popupOpen)} aria-label="Sealed extension">
            🔐{detected && <b>{stage === "protected" ? "✓" : "4"}</b>}
          </button>
        </div>

        <div className="browser-body">
          <div className="fake-site">
            <span className="fake-logo">🌿 WellnessCheck</span>
            <h2>Join our health program</h2>
            <p className="small">Tell us about your health so we can personalise your plan.</p>
            <label>Full name<input placeholder="Your name" autoComplete="off" /></label>
            <label>Email<input placeholder="you@example.com" autoComplete="off" /></label>
            {FIELDS.map((f) => (
              <label key={f.id} className={`guard-field ${detected ? "flagged" : ""} ${stage === "protected" ? "safe" : ""}`}>
                {f.label}
                {detected && stage !== "protected" && <span className="flag-tag">⚠ Sealed detected raw health field</span>}
                {stage === "protected" ? (
                  <input readOnly value={approved[f.id] ? `${f.question} ${f.answer} ✓ Sealed proof` : "Not shared — Sealed"} />
                ) : (
                  <input placeholder={f.placeholder} autoComplete="off" onFocus={scan} />
                )}
              </label>
            ))}
            <button type="button" className="btn fake-submit" onClick={scan}>
              {stage === "protected" ? "✓ Submitted with Yes / No only" : "Submit"}
            </button>
            {stage === "scanning" && <p className="guard-status">🔎 Sealed is scanning this form…</p>}
            {stage === "idle" && <p className="guard-status">Tap a health field — Sealed auto-detects it.</p>}
          </div>

          {popupOpen && detected && (
            <aside className="ext-popup" aria-label="Sealed extension popup">
              <div className="ext-head">
                <b>🔐 Sealed Guard</b>
                <button type="button" onClick={() => setPopupOpen(false)} aria-label="Close popup">✕</button>
              </div>
              {stage === "detected" ? (
                <>
                  <p className="ext-alert">⚠️ <b>4 raw health fields detected</b><br />This site wants exact sleep, steps, HRV and glucose. Raw values can be kept forever.</p>
                  <p className="small"><b>Share Yes / No instead?</b> Approve each fixed question:</p>
                  {FIELDS.map((f) => (
                    <label key={f.id} className="ext-row">
                      <input type="checkbox" checked={!!approved[f.id]} onChange={(e) => setApproved({ ...approved, [f.id]: e.target.checked })} />
                      <span>{f.question}</span><b className="yes-chip">{f.answer}</b>
                    </label>
                  ))}
                  <button type="button" className="btn green ext-main" onClick={protect} disabled={approvedCount === 0}>
                    🛡️ Block raw · Use {approvedCount} Yes / No answer{approvedCount === 1 ? "" : "s"}
                  </button>
                  <p className="small">0 raw values leave your device. Sample answers labeled demo.</p>
                </>
              ) : (
                <>
                  <p className="ext-ok">✅ <b>Protected.</b> Form filled with {approvedCount} Yes / No answer{approvedCount === 1 ? "" : "s"} only.</p>
                  <ul className="ext-receipt">
                    <li>Raw sleep / steps / HRV / glucose: <b>blocked</b></li>
                    <li>Raw fields sent: <b>0</b></li>
                    <li>Expiry + revoke + audit: <b>on</b></li>
                  </ul>
                  <a className="btn green ext-main" href="/health">Open Health Vault →</a>
                  <button type="button" className="btn ghost ext-main" onClick={reset}>↻ Run demo again</button>
                </>
              )}
            </aside>
          )}
        </div>
      </div>

      <div className="guard-points">
        <div><b>🔎 Auto-detect</b><p>Guard watches form fields for sleep, steps, HRV, glucose and other raw health asks.</p></div>
        <div><b>🚫 Block raw</b><p>Exact values never get typed or sent. The site cannot keep what it never receives.</p></div>
        <div><b>✅ Yes / No instead</b><p>Only fixed questions you approve, one by one. No custom thresholds, no oracle leak.</p></div>
      </div>
      <p className="small guard-honest"><b>Honest label:</b> this page simulates the extension experience inside Sealed. A real installable browser extension (Chrome / Edge, content-script field detection) is roadmap — not claimed as shipped today.</p>
    </section>
  );
}
