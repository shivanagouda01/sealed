"use client";
import { useEffect, useState } from "react";

type Worker = { id:string; name:string; icon:string; skill:string; price:number; balance:number; jobs:number; won:number; lost:number; fines:number; score:number };
type Phase = "market"|"escrow"|"submitted"|"disputed"|"done";
type State = { buyer:number; escrow:number; stake:number; fee:number; workers:Worker[]; phase:Phase; workerId:string; job:string; result:string; evidence:string; outcome:string; log:string[] };

const initialWorkers:Worker[]=[
 {id:"proofcheck",name:"ProofCheck Agent",icon:"🔎",skill:"Verifies Sealed health proofs, catches false claims",price:5,balance:50,jobs:18,won:2,lost:0,fines:0,score:92},
 {id:"healthverify",name:"HealthVerify AI",icon:"❤️",skill:"Checks sleep / steps / glucose Yes-No claims",price:4,balance:40,jobs:11,won:1,lost:1,fines:5,score:85},
 {id:"claimguard",name:"ClaimGuard Agent",icon:"🛡️",skill:"Insurance claim checking, evidence collection",price:6,balance:70,jobs:26,won:4,lost:0,fines:0,score:97},
];
const fresh=():State=>({buyer:100,escrow:0,stake:0,fee:0,workers:initialWorkers,phase:"market",workerId:"proofcheck",job:"Verify health proof: Slept 7h+ and Glucose in range — without seeing raw health data",result:"",evidence:"",outcome:"",log:["ClinicBot (buyer AI agent) has 100 demo credits. Pick a worker agent below."]});

async function sha(text:string){const b=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text));return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join("");}

export default function KlerosModule(){
 const [s,setS]=useState<State>(fresh);
 const [loaded,setLoaded]=useState(false);
 useEffect(()=>{try{const raw=localStorage.getItem("sealed_kleros_demo");if(raw)setS(JSON.parse(raw));}catch{} setLoaded(true);},[]);
 useEffect(()=>{if(loaded)localStorage.setItem("sealed_kleros_demo",JSON.stringify(s));},[s,loaded]);
 const w=s.workers.find(x=>x.id===s.workerId)||s.workers[0];
 const upd=(fn:(d:State)=>State)=>setS(prev=>fn(JSON.parse(JSON.stringify(prev))));
 const log=(d:State,msg:string)=>{d.log=[msg,...d.log].slice(0,12);};

 function hire(){upd(d=>{const wk=d.workers.find((x:Worker)=>x.id===d.workerId)!;const stake=10;
   if(d.buyer<wk.price||wk.balance<stake)return d;
   d.buyer-=wk.price;d.escrow=wk.price;wk.balance-=stake;d.stake=stake;d.phase="escrow";d.outcome="";
   log(d,`🤝 ClinicBot hired ${wk.name}. ${wk.price} credits locked in escrow. Worker staked ${stake} credits deposit — if it cheats, court can take it.`);return d;});}

 async function submit(){const ev=await sha(s.job+"|"+w.id+"|YES|"+Date.now());
  upd(d=>{d.result="YES — claim is true (Slept 7h+ ✓, Glucose in range ✓). No raw health data seen.";d.evidence=ev;d.phase="submitted";
   log(d,`📦 ${w.name} submitted result + evidence hash. Evidence = hash of Sealed proof only, no raw sleep/glucose values.`);return d;});}

 function accept(){upd(d=>{const wk=d.workers.find((x:Worker)=>x.id===d.workerId)!;
   wk.balance+=d.escrow+d.stake;wk.jobs+=1;wk.score=Math.min(100,wk.score+3);d.outcome=`✅ Accepted. ${wk.name} paid ${d.escrow} credits, deposit returned, reputation +3.`;d.escrow=0;d.stake=0;d.phase="done";
   log(d,d.outcome);return d;});}

 function dispute(){upd(d=>{const fee=2;if(d.buyer<fee)return d;d.buyer-=fee;d.fee=fee;d.phase="disputed";
   log(d,`⚖️ ClinicBot disputes: "Result may be false." Dispute fee ${fee} credits locked. Evidence pack ready for Kleros Agentic Commerce Court. Ruling will decide who gets paid.`);return d;});}

 function rule(forBuyer:boolean){upd(d=>{const wk=d.workers.find((x:Worker)=>x.id===d.workerId)!;wk.jobs+=1;
   if(forBuyer){d.buyer+=d.escrow+d.fee+d.stake;wk.lost+=1;wk.fines+=d.stake;wk.score=Math.max(0,wk.score-10);
     d.outcome=`⚖️ KLEROS RULING: For Buyer. ClinicBot refunded ${d.escrow} + fee ${d.fee}, and worker loses ${d.stake} deposit as fine. ${wk.name} reputation -10, ruling on its record.`;}
   else{wk.balance+=d.escrow+d.stake+d.fee;wk.won+=1;wk.score=Math.min(100,wk.score+5);
     d.outcome=`⚖️ KLEROS RULING: For Worker. ${wk.name} paid ${d.escrow}, deposit returned, buyer loses ${d.fee} dispute fee. Reputation +5, ruling on its record.`;}
   d.escrow=0;d.stake=0;d.fee=0;d.phase="done";log(d,d.outcome);return d;});}

 const pack=JSON.stringify({case:"Sealed Agents — health proof verification dispute",buyer:"ClinicBot",worker:w.name,job:s.job,workerResult:s.result,evidenceHash:s.evidence,escrowCredits:s.escrow,workerStakeCredits:s.stake,disputeFeeCredits:s.fee,privacy:"Evidence is a hash of the Sealed Yes/No proof. No raw health data.",rawHealthFieldsShared:0,fieldsNotShared:["exact sleep","exact steps","exact HRV","exact glucose","weight","dates","vault password"],honestLabel:"Escrow/ruling simulated in browser with demo credits. Production: real Kleros court + x402. No fake on-chain claim.",court:"Kleros Agentic Commerce Court (court 34)",courtUrl:"https://v2.kleros.builders/#/courts/34/purpose"},null,2);

 return <div>
  <section className="card">
   <h2>Money locked in the job</h2>
   <div className="stats">
    <div className="stat"><b>{s.buyer}</b><span>🏥 ClinicBot (buyer) credits</span></div>
    <div className="stat"><b>{s.escrow}</b><span>🔒 Escrow locked</span></div>
    <div className="stat"><b>{s.stake}</b><span>📌 Worker deposit staked</span></div>
    <div className="stat"><b>{s.fee}</b><span>⚖️ Dispute fee locked</span></div>
   </div>
   <p className="small">Demo credits, not real money. Honest demo: escrow and ruling are <b>simulated in your browser</b>. Production uses the real <a href="https://v2.kleros.builders/#/courts/34/purpose" target="_blank" rel="noreferrer">Kleros Agentic Commerce Court</a> + <a href="https://github.com/kleros/kleros-x402" target="_blank" rel="noreferrer">Kleros x402 payments</a>. No fake on-chain claim.</p>
  </section>

  <section className="card">
   <h2>Step 1 · Hire a worker agent</h2>
   <p className="note">ClinicBot needs a health proof checked. It must <b>not</b> see raw sleep or glucose data. Worker agents compete on price and reputation.</p>
   <div className="grid">
    {s.workers.map(x=><button key={x.id} type="button" disabled={s.phase!=="market"&&s.phase!=="done"} onClick={()=>upd(d=>{d.workerId=x.id;if(d.phase==="done"){d.phase="market";d.outcome="";d.result="";d.evidence="";}return d;})} className={"scenario modecard "+(x.id===s.workerId?"modeon":"")}>
      <b>{x.icon} {x.name}</b><p className="small">{x.skill}</p>
      <p><span className="pill">{x.price} credits / job</span><span className="pill">⭐ Reputation {x.score}/100</span><span className="pill">{x.jobs} jobs</span></p>
    </button>)}
   </div>
   <label>Job for worker agent</label>
   <select value={s.job} disabled={s.phase!=="market"} onChange={e=>upd(d=>{d.job=e.target.value;return d;})}>
    <option>Verify health proof: Slept 7h+ and Glucose in range — without seeing raw health data</option>
    <option>Check false insurance claim: Steps 8,000+ proof — without seeing raw activity data</option>
    <option>Verify worker fitness claim: HRV in healthy range — without seeing raw HRV value</option>
   </select>
   <button className="btn" disabled={s.phase!=="market"} onClick={hire}>🤝 Hire {w.name} — lock {w.price} in escrow + worker stakes 10</button>
  </section>

  <section className="card">
   <h2>Steps 2–3 · Escrow, stake, submit</h2>
   <p className="note">Worker checks the Sealed Yes/No proof and submits result + <b>evidence hash</b>. Private health data is never exposed — proving failure or success without raw data.</p>
   <button className="btn" disabled={s.phase!=="escrow"} onClick={submit}>📦 Worker: submit result + evidence hash</button>
   {s.result&&<div className="ok" style={{marginTop:14}}><b>Worker result:</b> {s.result}<div className="mono" style={{marginTop:10}}>Evidence hash (SHA-256): {s.evidence}</div></div>}
  </section>

  <section className="card">
   <h2>Step 4 · Accept, dispute, ruling</h2>
   <button className="btn green" disabled={s.phase!=="submitted"} onClick={accept}>✅ Accept — pay worker</button>
   <button className="btn red" disabled={s.phase!=="submitted"} onClick={dispute}>⚖️ Dispute — result may be false</button>
   {s.phase==="disputed"&&<div style={{marginTop:16}}>
     <div className="warn"><b>Dispute opened.</b> In production this evidence pack goes to the real Kleros court. Jurors rule, and the ruling moves the escrow, deposit and reputation — exactly as simulated below.</div>
     <h3>Evidence pack for Kleros</h3><div className="mono">{pack}</div>
     <p><button className="btn ghost" onClick={()=>{const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([pack],{type:"application/json"}));a.download="sealed-kleros-evidence-pack.json";a.click();URL.revokeObjectURL(a.href);}}>⬇ Download evidence pack JSON</button>
     <button className="btn ghost" onClick={()=>navigator.clipboard?.writeText(pack)}>Copy evidence pack</button></p>
     <p className="small">Jurors see Yes/No proof + hash only. Raw health fields shared: <b>0</b>.</p>
     <p>
       <a className="btn ghost" href="https://v2.kleros.builders/#/courts/34/purpose" target="_blank" rel="noreferrer">⚖️ Open Kleros Agentic Commerce Court</a>
       <a className="btn ghost" href="https://skills.kleros.io/kleros-create-dispute/SKILL.md" target="_blank" rel="noreferrer">📄 Create-dispute skill</a>
       <a className="btn ghost" href="https://agent-reputation.kleros.io/" target="_blank" rel="noreferrer">⭐ Agent Reputation (testnet)</a>
     </p>
     <h3>Simulate the Kleros ruling</h3>
     <button className="btn red" onClick={()=>rule(true)}>⚖️ Ruling for Buyer — refund + worker loses deposit</button>
     <button className="btn green" onClick={()=>rule(false)}>⚖️ Ruling for Worker — worker paid + buyer loses fee</button>
   </div>}
   {s.outcome&&<div className="ok" style={{marginTop:16}}><span className="big">{s.outcome}</span></div>}
  </section>

  <section className="card">
   <h2>Step 5 · Agent reputation</h2>
   <div className="tablewrap"><table><thead><tr><th>Agent</th><th>Balance</th><th>Jobs</th><th>Rulings won</th><th>Rulings lost</th><th>Fines paid</th><th>Credit score</th></tr></thead>
   <tbody>{s.workers.map(x=><tr key={x.id}><td><b>{x.icon} {x.name}</b></td><td>{x.balance}</td><td>{x.jobs}</td><td>{x.won}</td><td>{x.lost}</td><td>{x.fines}</td><td><b>{x.score}/100</b></td></tr>)}</tbody></table></div>
   <p className="small">An agent that loses rulings loses deposit money and score, so buyers hire it less. An agent with clean rulings earns more work. Production: reputation on Kleros Agent Reputation testnet.</p>
   <button className="btn ghost" onClick={()=>setS(fresh())}>↺ Reset demo</button>
  </section>

  <section className="card"><h2>🧾 Activity log</h2>{s.log.map((x,i)=><div className="row" key={i}><span>{x}</span></div>)}</section>
 </div>;
}
