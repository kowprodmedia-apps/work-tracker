import React,{useState,useEffect} from 'react';
import {createRoot} from 'react-dom/client';
import './style.css';
type Shift={start:number,end:number};
type Trip={purpose:string,miles:number};
function App(){
const [start,setStart]=useState<number|null>(null);
const [shifts,setShifts]=useState<Shift[]>([]);
const [trips,setTrips]=useState<Trip[]>([]);
const [now,setNow]=useState(Date.now());
const [tab,setTab]=useState('Home');
const [purpose,setPurpose]=useState('');
const [distance,setDistance]=useState('');
useEffect(()=>{const id=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(id)},[]);
const elapsed=start===null?0:Math.max(0,Math.floor((now-start)/1000));
const timer=[Math.floor(elapsed/3600),Math.floor(elapsed/60)%60,elapsed%60].map(n=>String(n).padStart(2,'0')).join(':');
const hours=shifts.reduce((a,s)=>a+(s.end-s.start)/3600000,0);
const miles=trips.reduce((a,t)=>a+t.miles,0);
return <main><header><small>PRIVATE BETA · DEMO ONLY</small><h1>Work Tracker</h1><p>Your work. Your records.</p></header><nav>{['Home','Hours','Mileage'].map(t=><button key={t} aria-pressed={tab===t} onClick={()=>setTab(t)}>{t}</button>)}</nav>
{tab==='Home'&&<><section><small>{start===null?'Ready to work?':'Shift in progress'}</small><h2 className="timer">{timer}</h2><button className="primary" onClick={()=>{const t=Date.now();if(start===null){setStart(t);setNow(t)}else{setShifts(s=>[...s,{start,end:t}]);setStart(null)}}}>{start===null?'Clock in':'Clock out'}</button></section><div className="stats"><section><small>Logged hours</small><h2>{hours.toFixed(2)}</h2></section><section><small>Work miles</small><h2>{miles.toFixed(1)}</h2></section></div><button className="primary" onClick={()=>setTab('Mileage')}>Log a trip</button></>}
{tab==='Hours'&&<section><h2>Shift history</h2>{shifts.length===0?<p>No completed shifts yet.</p>:shifts.map((s,i)=><p key={i}>{new Date(s.start).toLocaleString()} – {new Date(s.end).toLocaleTimeString()} · {((s.end-s.start)/3600000).toFixed(2)} hrs</p>)}</section>}
{tab==='Mileage'&&<><section><h2>Log work mileage</h2><form onSubmit={e=>{e.preventDefault();const m=Number(distance);if(!purpose.trim()||!Number.isFinite(m)||m<=0)return;setTrips(t=>[...t,{purpose:purpose.trim(),miles:m}]);setPurpose('');setDistance('')}}><label>Trip purpose<input required value={purpose} onChange={e=>setPurpose(e.target.value)}/></label><label>Miles<input required type="number" min="0.01" step="any" inputMode="decimal" value={distance} onChange={e=>setDistance(e.target.value)}/></label><button className="primary">Save trip</button></form></section><section><h2>Trip history</h2>{trips.length===0?<p>No trips yet.</p>:trips.map((t,i)=><p key={i}>{t.purpose} · {t.miles} mi</p>)}</section></>}
<footer>Prototype only. Records reset on refresh. Do not enter real employment information.</footer></main>
}
createRoot(document.getElementById('root')!).render(<App/>);
