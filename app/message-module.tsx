"use client";
import { useEffect, useState } from "react";
import QRCode from "qrcode";

type Mode = "link" | "access";
type Payload = { v: 1; id: string; message: string; createdAt: number; expiry: number; mode: Mode };
type Incoming = { id: string; iv: string; ct: string; expiry: number; mode: Mode; key?: string; salt?: string };

function b64(bytes: Uint8Array) { let s = ""; bytes.forEach((b) => (s += String.fromCharCode(b))); return btoa(s); }
function unb64(v: string) { const s = atob(v); const o = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) o[i] = s.charCodeAt(i); return o; }
function b64url(bytes: Uint8Array) { return b64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
function unb64url(v: string) { const s = v.replace(/-/g, "+").replace(/_/g, "/"); return unb64(s + "=".repeat((4 - (s.length % 4)) % 4)); }

async function deriveKey(accessKey: string, salt: Uint8Array) {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(accessKey), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt: salt as BufferSource, iterations: 120000, hash: "SHA-256" },
    base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"],
  );
}
async function encryptText(key: CryptoKey, text: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv: iv as BufferSource }, key, new TextEncoder().encode(text));
  return { iv, ct: new Uint8Array(ct) };
}
async function decryptText(key: CryptoKey, iv: Uint8Array, ct: Uint8Array) {
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: iv as BufferSource }, key, ct as BufferSource));
}
function usedIds(): string[] {
  try { return JSON.parse(localStorage.getItem("sealed_msg_used_ids") || "[]"); } catch { return []; }
}
function markUsed(id: string) {
  const ids = usedIds();
  if (!ids.includes(id)) localStorage.setItem("sealed_msg_used_ids", JSON.stringify([...ids, id].slice(-200)));
}

export default function MessageModule() {
  const [message, setMessage] = useState("");
  const [mode, setMode] = useState<Mode>("link");
  const [accessKey, setAccessKey] = useState("");
  const [expiryMin, setExpiryMin] = useState(60);
  const [link, setLink] = useState("");
  const [qr, setQr] = useState("");
  const [note, setNote] = useState("");
  const [recipientError, setRecipientError] = useState("");
  const [pasteError, setPasteError] = useState("");
  const [sealedMode, setSealedMode] = useState<Mode>("link");
  const [incoming, setIncoming] = useState<Incoming | null>(null);
  const [incomingState, setIncomingState] = useState<"none" | "locked" | "shown" | "burned" | "expired" | "error">("none");
  const [shown, setShown] = useState("");
  const [enterKey, setEnterKey] = useState("");
  const [paste, setPaste] = useState("");

  function parseHash(hash: string): Incoming | null {
    const params = new URLSearchParams(hash.replace(/^#/, ""));
    const data = params.get("msg");
    if (!data) return null;
    const [iv, ct] = data.split(".");
    if (!iv || !ct) return null;
    return {
      id: params.get("id") || "", iv, ct,
      expiry: Number(params.get("exp") || 0),
      mode: params.get("mode") === "access" ? "access" : "link",
      key: params.get("key") || undefined,
      salt: params.get("salt") || undefined,
    };
  }

  async function openIncoming(inc: Incoming, keyOverride?: string) {
    setRecipientError("");
    setIncoming(inc);
    if (!inc.id || usedIds().includes(inc.id)) { setIncomingState("burned"); return; }
    if (Date.now() > inc.expiry) { setIncomingState("expired"); return; }
    if (inc.mode === "access" && !keyOverride) { setIncomingState("locked"); return; }
    try {
      const key = inc.mode === "link"
        ? await crypto.subtle.importKey("raw", unb64url(inc.key || "") as BufferSource, "AES-GCM", false, ["decrypt"])
        : await deriveKey(keyOverride || "", unb64url(inc.salt || ""));
      const text = await decryptText(key, unb64url(inc.iv), unb64url(inc.ct));
      const payload = JSON.parse(text) as Payload;
      if (payload.id !== inc.id || Date.now() > payload.expiry) { setIncomingState("expired"); return; }
      // One-time: burn in this browser as soon as it is shown.
      markUsed(inc.id);
      setShown(payload.message);
      setRecipientError("");
      setEnterKey("");
      setIncomingState("shown");
    } catch {
      setIncomingState(inc.mode === "access" ? "locked" : "error");
      setRecipientError(inc.mode === "access" ? "❌ Wrong access key — message could not be decrypted. Check the key the sender gave you and try again." : "❌ This link could not be decrypted or was tampered with. No message is shown.");
    }
  }

  useEffect(() => {
    const inc = parseHash(window.location.hash);
    if (inc) void openIncoming(inc);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function create(override?: { text: string; mode: Mode; key?: string }): Promise<string> {
    const text = override?.text ?? message;
    const useMode = override?.mode ?? mode;
    const useKey = override?.key ?? accessKey;
    setNote(""); setLink(""); setQr("");
    if (!text.trim()) { setNote("✍️ Step 1: type a message first."); return ""; }
    if (useMode === "access" && useKey.length < 8) { setNote("🔑 Access key must be at least 8 characters. Longer is safer — share it separately, not in the same chat as the link."); return ""; }
    try {
      const payload: Payload = {
        v: 1, id: b64url(crypto.getRandomValues(new Uint8Array(9))),
        message: text.trim(), createdAt: Date.now(),
        expiry: Date.now() + expiryMin * 60000, mode: useMode,
      };
      let key: CryptoKey; let extra: string;
      if (useMode === "link") {
        key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
        const raw = new Uint8Array(await crypto.subtle.exportKey("raw", key));
        extra = "&key=" + b64url(raw);
      } else {
        const salt = crypto.getRandomValues(new Uint8Array(16));
        key = await deriveKey(useKey, salt);
        extra = "&salt=" + b64url(salt);
      }
      const { iv, ct } = await encryptText(key, JSON.stringify(payload));
      const url = window.location.origin + "/message#msg=" + b64url(iv) + "." + b64url(ct)
        + "&id=" + payload.id + "&exp=" + payload.expiry + "&mode=" + useMode + extra;
      setSealedMode(useMode);
      setLink(url);
      // Clear secrets from the sender form as soon as sealing succeeds.
      setMessage(""); setAccessKey("");
      setQr(await QRCode.toDataURL(url, { width: 280, margin: 2 }));
      setNote(useMode === "link"
        ? "✅ Sealed. The one-time key is inside this link (after #), so send the link privately — anyone with the full link can open it once, before expiry."
        : "✅ Sealed with your access key. The key is NOT in the link — send the link and the access key separately (for example link on WhatsApp, key by call).");
      return url;
    } catch {
      setNote("❌ Could not encrypt in this browser. Try a modern browser with Web Crypto.");
      return "";
    }
  }

  async function testItYourself() {
    setRecipientError(""); setPasteError("");
    const url = await create({ text: "✅ Test worked! This is a one-time sealed message. It opens once, then burns.", mode: "link" });
    if (!url) return;
    const inc = parseHash(url.slice(url.indexOf("#")));
    if (inc) {
      await openIncoming(inc);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  function burn() {
    if (incoming) markUsed(incoming.id);
    setShown(""); setEnterKey(""); setRecipientError(""); setIncomingState("burned");
    history.replaceState(null, "", window.location.pathname);
  }

  return (
    <>
      {incomingState !== "none" && (
        <section className="card" id="open">
          <span className="pill">📩 Recipient — Open link (one-time)</span>
          {incomingState === "locked" && (
            <>
              <h2 style={{ marginTop: 12 }}>🔒 Enter the access key</h2>
              <p className="note">This message is locked with an access key the sender set. The key is not in the link — ask the sender for it. It can be opened <b>once</b>, before {incoming ? new Date(incoming.expiry).toLocaleString() : ""}.</p>
              <label>Access key (hidden while typing)</label>
              <input type="password" value={enterKey} onChange={(e) => { setEnterKey(e.target.value); setRecipientError(""); }} placeholder="Enter access key" autoComplete="off" />
              {recipientError && <div className="bad" role="alert" style={{ marginTop: 12 }}>{recipientError}</div>}
              <button className="btn green" onClick={() => incoming && void openIncoming(incoming, enterKey)}>🔓 Open link — decrypt message (one-time)</button>
            </>
          )}
          {incomingState === "shown" && (
            <>
              <h2 style={{ marginTop: 12 }}>✉️ Your one-time message</h2>
              <div className="ok" style={{ whiteSpace: "pre-wrap", fontSize: 19, lineHeight: 1.55 }}>{shown}</div>
              <p className="small" style={{ marginTop: 12 }}>🔥 This message is now burned in this browser — opening the same link again here will not show it. Screenshot/copy before burning cannot be stopped by any website, so read it, then burn it.</p>
              <button className="btn red" onClick={burn}>🔥 Burn / delete now</button>
            </>
          )}
          {incomingState === "burned" && <div className="bad" style={{ marginTop: 14 }}><b>🔥 Already burned.</b><p className="note">This one-time message was already opened in this browser, or you burned it. It cannot be shown again here. Ask the sender to seal a new message.</p></div>}
          {incomingState === "expired" && <div className="bad" style={{ marginTop: 14 }}><b>⏳ Expired.</b><p className="note">This sealed message passed its expiry time and will not open. Ask the sender to seal a new one.</p></div>}
          {incomingState === "error" && <div className="bad" role="alert" style={{ marginTop: 14 }}><b>❌ Could not decrypt.</b><p className="note">{recipientError || "The link is incomplete or was tampered with. AES-GCM decryption failed — no message is shown."}</p></div>}
          <button className="btn ghost" onClick={() => { history.replaceState(null, "", window.location.pathname); setIncomingState("none"); setShown(""); setRecipientError(""); setEnterKey(""); }}>Close</button>
        </section>
      )}

      <section className="card" id="send">
        <h2>✉️ Send a one-time sealed message</h2>
        <p className="note"><b>Simple idea:</b> your message is locked (encrypted) in your browser. Only the person with the key can unlock (decrypt) it — once. The server never sees the message or the key: everything after <b>#</b> in the link stays in the browser and is not sent to any server. There is no server copy to leak.</p>

        <label>Step 1 — Type your secret message</label>
        <textarea value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Type the message only one person should read once…" />

        <label>Step 2 — Choose how the other person unlocks it</label>
        <div className="grid">
          <button type="button" className={"scenario modecard" + (mode === "link" ? " modeon" : "")} onClick={() => setMode("link")}>
            <b>🔗 Key inside the link (easy)</b>
            <p className="small">App makes a random one-time key and puts it in the link. Other person just opens the link. Send link privately — anyone with full link can open it once.</p>
          </button>
          <button type="button" className={"scenario modecard" + (mode === "access" ? " modeon" : "")} onClick={() => setMode("access")}>
            <b>🔑 Access key (safer)</b>
            <p className="small">You set an access key. It is <b>not</b> in the link. Other person must type the key to decrypt. Send link and key separately.</p>
          </button>
        </div>

        {mode === "access" && (
          <>
            <label>Access key (minimum 8 characters, longer is safer)</label>
            <input type="password" value={accessKey} onChange={(e) => setAccessKey(e.target.value)} placeholder="Set access key — tell it to the receiver separately" autoComplete="off" />
          </>
        )}

        <label>Step 3 — Choose expiry, then seal</label>
        <select value={expiryMin} onChange={(e) => setExpiryMin(Number(e.target.value))}>
          <option value={10}>10 minutes</option>
          <option value={60}>1 hour</option>
          <option value={1440}>24 hours</option>
        </select>

        <button className="btn" onClick={() => void create()}>Step 3 — 🔐 Seal message (encrypt)</button>
        <button type="button" className="btn ghost" onClick={() => void testItYourself()}>▶️ Test it yourself — seal a sample &amp; open recipient view</button>
        <p className="small">Not sure it works? Tap “Test it yourself”: we seal a sample message and immediately open it as the recipient, so you see the one-time message. Then seal your real message above.</p>
        {note && <p className="note" style={{ marginTop: 12 }}>{note}</p>}

        {link && (
          <div className="qrbox">
            <h3>Step 4 — Copy link / send QR — opens once</h3>
            {qr && <img src={qr} alt="QR code for one-time sealed message link" width={280} height={280} />}
            <div className="mono">{link}</div>
            <button className="btn" onClick={() => { navigator.clipboard?.writeText(link); setNote("✅ Link copied. Send it privately" + (sealedMode === "access" ? " — and send the access key separately." : ".")); }}>Step 4 — Copy link</button>
            <a className="btn ghost" href={link} target="_blank" rel="noreferrer">Recipient: Open link (test)</a>
            <p className="small"><b>Honest limit:</b> one-time burn works in the receiver&apos;s browser. If someone copies the link before opening, or screenshots the message, no website can stop that — short expiry + access-key mode make misuse much harder.</p>
          </div>
        )}
      </section>

      <section className="card" id="receive">
        <h2>📥 Received a sealed link?</h2>
        <p className="note">Just open the link — this page decrypts it. If the link did not open correctly, paste the full link here:</p>
        <label>Paste full sealed link</label>
        <input value={paste} onChange={(e) => { setPaste(e.target.value); setPasteError(""); }} placeholder="https://…/message#msg=…" />
        <button className="btn green" onClick={() => {
          const hash = paste.includes("#") ? paste.slice(paste.indexOf("#")) : "";
          const inc = parseHash(hash);
          if (inc) { setPasteError(""); setRecipientError(""); void openIncoming(inc); window.scrollTo({ top: 0, behavior: "smooth" }); }
          else setPasteError("❌ That does not look like a sealed message link. Paste the full link, including the part after #.");
        }}>🔓 Recipient: Open link</button>
        {pasteError && <div className="bad" role="alert" style={{ marginTop: 12 }}>{pasteError}</div>}

        <div className="crypto">
          <h3>🔐 How the lock works</h3>
          <ul>
            <li><b>Encrypt:</b> message + key → locked code (AES-GCM, Web Crypto). Locked code alone cannot be read.</li>
            <li><b>Decrypt:</b> locked code + correct key → message. Wrong key = decryption fails, nothing shown.</li>
            <li><b>Key-in-link mode:</b> random one-time key travels in the link fragment (#…), which browsers never send to servers.</li>
            <li><b>Access-key mode:</b> your key becomes the encryption key via PBKDF2 (120,000 rounds); key never travels in the link.</li>
            <li><b>One-time:</b> after showing, the message ID is marked burned in that browser; expiry (10 min / 1 h / 24 h) also stops old links.</li>
          </ul>
        </div>
      </section>
    </>
  );
}
