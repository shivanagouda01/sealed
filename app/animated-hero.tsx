"use client";
import { useEffect, useState } from "react";
function useCount(target:number,ms=1400){const [v,setV]=useState(0);useEffect(()=>{if(window.matchMedia("(prefers-reduced-motion: reduce)").matches){setV(target);return}let raf=0;const t0=performance.now();const tick=(t:number)=>{const p=Math.min(1,(t-t0)/ms);setV(Math.round(target*(1-Math.pow(1-p,3))));if(p<1)raf=requestAnimationFrame(tick)};raf=requestAnimationFrame(tick);return()=>cancelAnimationFrame(raf)},[target,ms]);return v}
export default function AnimatedHero(){
 const score=useCount(92),raw=useCount(35),fixed=useCount(4);
 return <section className="hero judge-hero anim-hero">
  <div className="orb orb-a"/><div className="orb orb-b"/><div className="orb orb-c"/>
  <div className="anim-grid">
   <div className="reveal r1">
    <span className="badge pulse-badge">PRIVACY &amp; DATA SOVEREIGNTY · + KLEROS</span>
    <h1 className="anim-title"><span>Share the</span> <span className="grad-word">answer.</span><br/><span>Not the</span> <span className="strike-word">data.</span></h1>
    <p className="problem reveal r2"><b>Problem:</b> Sharing health data means giving raw sleep, steps, HRV and glucose copies others keep forever.</p>
    <p className="solution reveal r3"><b>Solution:</b> Sealed encrypts on your device. You share only approved <b>Yes / No answers</b> — never the raw data.</p>
    <div className="hero-actions reveal r4">
      <a className="btn green" href="/demo">▶ Judge Demo</a>
      <a className="btn" href="/health">❤️ Health Vault</a>
      <a className="btn ghost" href="/message">✉️ One-Time Message</a>
    </div>
    <p className="small hero-links">Live: <a href="https://sealed-mu.vercel.app/">sealed-mu.vercel.app</a> · Code: <a href="https://github.com/shivanagouda01/sealed" target="_blank" rel="noreferrer">github.com/shivanagouda01/sealed</a></p>
    <div className="hero-counters reveal r4" aria-label="Privacy counters">
      <div><b>{score}</b><span>/100 Privacy Score*</span></div>
      <div><b>{raw}</b><span>raw values NOT shared</span></div>
      <div><b>0</b><span>raw fields in link</span></div>
      <div><b>{fixed}</b><span>fixed Yes/No questions</span></div>
    </div>
   </div>
   <div className="shield-stage reveal r2" aria-hidden="true">
    <div className="shield-ring ring1"/><div className="shield-ring ring2"/>
    <svg className="shield-svg" viewBox="0 0 200 230"><defs><linearGradient id="sg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#6366f1"/><stop offset="1" stopColor="#12805c"/></linearGradient></defs><path className="shield-path" d="M100 8 L172 34 V104 C172 160 140 198 100 222 C60 198 28 160 28 104 V34 Z" fill="url(#sg)"/><path d="M100 24 L156 44 V104 C156 148 132 180 100 200 C68 180 44 148 44 104 V44 Z" fill="rgba(255,255,255,.14)"/><g className="lock-g"><path d="M76 102 V82 a24 24 0 0 1 48 0 v20" fill="none" stroke="#fff" strokeWidth="11" strokeLinecap="round"/><rect x="64" y="100" width="72" height="58" rx="14" fill="#fff"/><circle cx="100" cy="124" r="10" fill="#3730a3"/><rect x="95" y="128" width="10" height="18" rx="5" fill="#3730a3"/></g><path className="check-path" d="M58 178 l18 16 l34-34" fill="none" stroke="#6ee7b7" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" opacity="0"/></svg>
    <div className="float-card fc-yes"><span>Slept 7h+?</span><b>YES ✓</b></div>
    <div className="float-card fc-no"><span>Steps 8,000+?</span><b>YES ✓</b></div>
    <div className="float-card fc-hrv"><span>HRV healthy?</span><b>YES ✓</b></div>
    <div className="blocked-chip bc1">🚫 sleep 7.42h</div>
    <div className="blocked-chip bc2">🚫 glucose 118</div>
    <div className="blocked-chip bc3">🚫 HRV 54ms</div>
    <div className="shield-caption">Raw data stays on your phone 🔐</div>
   </div>
  </div>
 </section>
}
