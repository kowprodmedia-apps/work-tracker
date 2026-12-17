import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';
import { supabase } from './supabase';
import { AccountPreview } from './AccountPreview';

type Shift = { id: string; date: string; start: string; end?: string; breakMinutes: number; note: string; edits?: string[] };
type Trip = { id: string; date: string; purpose: string; miles: number; startOdo?: number; endOdo?: number; note: string; favorite?: boolean };
type Payment = { id: string; type: 'Wages' | 'Mileage'; date: string; amount: number; note: string };
type State = { shifts: Shift[]; trips: Trip[]; payments: Payment[]; mileageRate: number; hourlyRate?: number; name: string; employer: string; pinHash?: string; locked?: boolean; theme?: 'light' | 'dark'; palette?: 'classic' | 'warm' | 'fresh'; published?: boolean };
type Page = 'Home' | 'Hours' | 'Mileage' | 'Reports' | 'Payments' | 'Settings' | 'Employer portal';
const key = 'work-tracker-beta-v1';
const now = new Date();
const day = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return d.toISOString().slice(0,10); };
const initial: State = {
  name: 'Work Tracker user', employer: 'Northstar Home Services', mileageRate: 0.67,
  shifts: [
    { id:'s1',date:day(0),start:new Date(new Date().setHours(8,2,0,0)).toISOString(),end:new Date(new Date().setHours(16,34,0,0)).toISOString(),breakMinutes:30,note:'Service route' },
    { id:'s2',date:day(1),start:new Date(new Date(Date.now()-86400000).setHours(7,56,0,0)).toISOString(),end:new Date(new Date(Date.now()-86400000).setHours(16,18,0,0)).toISOString(),breakMinutes:30,note:'',edits:['Clock-out corrected by Work Tracker user � Dec 10, 4:21 PM'] },
    { id:'s3',date:day(2),start:new Date(new Date(Date.now()-172800000).setHours(8,11,0,0)).toISOString(),end:new Date(new Date(Date.now()-172800000).setHours(15,52,0,0)).toISOString(),breakMinutes:30,note:'' },
  ],
  trips: [
    {id:'t1',date:day(0),purpose:'Warehouse to client',miles:18.4,note:'',favorite:true},
    {id:'t2',date:day(1),purpose:'Client visit � Oak Street',miles:12.7,note:'Parts delivery'},
    {id:'t3',date:day(2),purpose:'Warehouse to client',miles:18.4,note:'',favorite:true},
  ],
  payments: [
    {id:'p1',type:'Wages',date:day(5),amount:1156.42,note:'Weekly direct deposit'},
    {id:'p2',type:'Mileage',date:day(5),amount:86.26,note:'Mileage reimbursement'},
  ],
};
const uid = () => Math.random().toString(36).slice(2,9);
const money = (n:number) => new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(n);
const formatDate = (s:string) => new Date(`${s}T12:00:00`).toLocaleDateString('en-US',{month:'short',day:'numeric'});
const hoursFor = (s:Shift) => s.end ? Math.max(0,(new Date(s.end).getTime()-new Date(s.start).getTime())/3600000-(s.breakMinutes||0)/60) : 0;
const hashPin = async (pin:string, salt=crypto.getRandomValues(new Uint8Array(16))) => { const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(`${Array.from(salt).join('.')}:${pin}`)); return `${Array.from(salt).join('.')}:${Array.from(new Uint8Array(bytes)).join('.')}`; };
function readState():State { try { const raw=localStorage.getItem(key); return raw?{...initial,...JSON.parse(raw)}:initial; } catch { return initial; } }
function App({ startingState, saveState, saveStatus, signOut, clearDevicePin }:  {
  startingState: State;
  saveState: (state: State, retry?: boolean) => void;
  saveStatus: string;
  signOut: () => Promise<void>;
  clearDevicePin: () => void;
}){
 const [state,setState]=useState<State>(startingState); const [page,setPage]=useState<Page>('Home'); const [modal,setModal]=useState<'trip'|'edit'|'payment'|'pin'|'auth'|null>(null);
 const [nowTick,setNowTick]=useState(Date.now()); const [range,setRange]=useState<'This week'|'Last week'|'This month'|'Custom'>('This week'); const [startDate,setStartDate]=useState(day(6)); const [endDate,setEndDate]=useState(day(0));
 const [tripPurpose,setTripPurpose]=useState(''); const [tripMiles,setTripMiles]=useState(''); const [tripDate,setTripDate]=useState(day(0)); const [tripNote,setTripNote]=useState(''); const [odoStart,setOdoStart]=useState(''); const [odoEnd,setOdoEnd]=useState(''); const [tripMethod,setTripMethod]=useState<'miles'|'odometer'>('miles');
 const [payType,setPayType]=useState<'Wages'|'Mileage'>('Wages'); const [payAmount,setPayAmount]=useState(''); const [payDate,setPayDate]=useState(day(0)); const [payNote,setPayNote]=useState('');
 const [pinDraft,setPinDraft]=useState(''); const [error,setError]=useState(''); const [toast,setToast]=useState(''); const [includeNotes,setIncludeNotes]=useState(false); const [reportType,setReportType]=useState('Mileage statement');
 useEffect(()=>{saveState(state);},[state,saveState]); useEffect(()=>{const id=setInterval(()=>setNowTick(Date.now()),1000);return()=>clearInterval(id)},[]);
 useEffect(()=>{document.documentElement.dataset.theme=state.theme==='dark'?'dark':'light';document.documentElement.dataset.palette=state.palette||'classic'},[state.theme,state.palette]);
 const shifts=[...state.shifts].sort((a,b)=>b.date.localeCompare(a.date)); const trips=[...state.trips].sort((a,b)=>b.date.localeCompare(a.date));
 const selectedRange=useMemo(()=>{let a=startDate,b=endDate;const d=new Date();if(range==='This week'){const wd=(d.getDay()+6)%7;const mon=new Date(d);mon.setDate(d.getDate()-wd);a=mon.toISOString().slice(0,10);b=day(0);}else if(range==='Last week'){const wd=(d.getDay()+6)%7;const mon=new Date(d);mon.setDate(d.getDate()-wd-7);a=mon.toISOString().slice(0,10);const sun=new Date(mon);sun.setDate(mon.getDate()+6);b=sun.toISOString().slice(0,10);}else if(range==='This month'){a=new Date(d.getFullYear(),d.getMonth(),1).toISOString().slice(0,10);b=day(0);}return {a,b}},[range,startDate,endDate]);
 const inRange=(date:string)=>date>=selectedRange.a&&date<=selectedRange.b;
 const reportShifts=shifts.filter(s=>inRange(s.date)&&s.end), reportTrips=trips.filter(t=>inRange(t.date));
 const loggedHours=shifts.reduce((a,s)=>a+hoursFor(s),0); const miles=trips.reduce((a,t)=>a+t.miles,0); const dueMiles=reportTrips.reduce((a,t)=>a+t.miles,0)*state.mileageRate;
 const live=state.shifts.find(s=>!s.end); const elapsed=live?Math.max(0,Math.floor((nowTick-new Date(live.start).getTime())/1000)):0;
 const say=(s:string)=>{setToast(s);setTimeout(()=>setToast(''),2600)};
 const closeShift=()=>{if(!live)return;setState(x=>({...x,shifts:x.shifts.map(s=>s.id===live.id?{...s,end:new Date().toISOString()}:s)}));say('Shift saved');};
 const saveTrip=(e:React.FormEvent)=>{e.preventDefault();const val=tripMethod==='odometer'?Number(odoEnd)-Number(odoStart):Number(tripMiles);if(!tripPurpose.trim()||!Number.isFinite(val)||val<=0){setError('Enter a trip purpose and a distance greater than zero.');return;}setState(x=>({...x,trips:[{id:uid(),date:tripDate,purpose:tripPurpose.trim(),miles:Math.round(val*100)/100,startOdo:tripMethod==='odometer'?Number(odoStart):undefined,endOdo:tripMethod==='odometer'?Number(odoEnd):undefined,note:tripNote.trim()},...x.trips]}));setModal(null);setTripPurpose('');setTripMiles('');setTripNote('');setOdoStart('');setOdoEnd('');setError('');say('Trip saved');};
 const savePayment=(e:React.FormEvent)=>{e.preventDefault();const amount=Number(payAmount);if(!Number.isFinite(amount)||amount<=0){setError('Enter an amount greater than zero.');return;}setState(x=>({...x,payments:[{id:uid(),type:payType,date:payDate,amount,note:payNote.trim()},...x.payments]}));setModal(null);setPayAmount('');setPayNote('');setError('');say('Payment recorded');};
 const savePin=async(e:React.FormEvent)=>{e.preventDefault();if(!/^(\d{4}|\d{6})$/.test(pinDraft)){setError('Choose a four- or six-digit PIN.');return;}const pinHash=await hashPin(pinDraft);setState(x=>({...x,pinHash,locked:false}));setPinDraft('');setError('');setModal(null);say('Quick unlock is on for this device');};
 const unlockWithPin=async()=>{if(state.pinHash){const [salt]=state.pinHash.split(':');const saltBytes=new Uint8Array(salt.split('.').map(Number));if(await hashPin(pinDraft,saltBytes)===state.pinHash){setState(x=>({...x,locked:false}));setModal(null);setError('');}else setError('That PIN didn’t match. Use your full account sign-in if you’ve forgotten it.');}};
 const reportTable = useRef<HTMLTableElement>(null);
 const [pdfError, setPdfError] = useState('');
 const downloadCsv=()=>{const rows = [
    ['Type','Date','Description','Hours','Miles','Amount','Notes'],
    ...(reportType === 'Mileage statement' ? [] : reportShifts.map(s => ['Shift', s.date, 'Work hours', hoursFor(s).toFixed(2), '', '', includeNotes ? s.note : ''])),
    ...(reportType === 'Timesheet' ? [] : reportTrips.map(t => ['Mileage', t.date, t.purpose, '', t.miles.toFixed(2), (t.miles * state.mileageRate).toFixed(2), includeNotes ? t.note : ''])),
  ];const csv=rows.map(r=>r.map(v=>`"${String(/^[\s]*[=+@-]|^[\t\r\n]/.test(v) ? "'" + v : v).replaceAll('"','""')}"`).join(',')).join('\r\n');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download=`work-tracker-${selectedRange.a}-to-${selectedRange.b}.csv`;a.click();URL.revokeObjectURL(a.href);};
 const exportPdf = () => {
   try {
     const table = reportTable.current;
     if (!table) throw new Error('Report table is unavailable');
     const pdf = new jsPDF({ unit: 'mm', format: 'letter' });
     const period = selectedRange.a + ' to ' + selectedRange.b;
     pdf.setProperties({ title: 'Work Tracker - ' + reportType, subject: period });
     pdf.setFontSize(19);
     pdf.text(reportType, 14, 18);
     pdf.setFontSize(11);
     pdf.text('Work Tracker | ' + period, 14, 26);
     autoTable(pdf, {
       html: table,
       includeHiddenHtml: true,
       startY: 33,
       showFoot: 'lastPage',
       styles: { overflow: 'linebreak' },
       headStyles: { fillColor: [43, 56, 71] },
       footStyles: { fillColor: [43, 56, 71] },
     });
     pdf.save('work-tracker-' + selectedRange.a + '-to-' + selectedRange.b + '.pdf');
     setPdfError('');
     say('PDF ready. Check your downloads.');
   } catch {
     setPdfError('Could not create the PDF. Please try again or use Export CSV.');
   }
 };
 const openQuickLock = () => {
   setError('');
   setPinDraft('');
   if (state.pinHash) setState(previous => ({ ...previous, locked: true }));
   setModal('pin');
 };
 const startShift=()=>{if(live){closeShift();return;}setState(x=>({...x,shifts:[{id:uid(),date:day(0),start:new Date().toISOString(),breakMinutes:0,note:''},...x.shifts]}));say('You’re on the clock');};
 const navItems:Page[]=['Home','Hours','Mileage','Reports','Payments','Settings'];
 const pageTitle=page==='Home'?'Overview':page==='Employer portal'?'Employer portal':page;
 if(state.locked) return <main className="lock-screen"><div className="brand-mark">WT</div><small>WORK TRACKER � THIS DEVICE</small><h1>Quick unlock</h1><p>Enter your PIN to continue. Full account sign-in remains available if you need it.</p><form onSubmit={e=>{e.preventDefault();void unlockWithPin()}}><input autoFocus type="password" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={pinDraft} onChange={e=>setPinDraft(e.target.value.replace(/\D/g,''))} placeholder=""/><button className="primary">Unlock</button></form><button className="text-button" onClick={()=>void signOut().then(()=>clearDevicePin()).catch(()=>setError('Could not sign out. Please try again.'))}>Sign out and reset this device’s PIN</button>{error&&<p className="error">{error}</p>}</main>;
 return <div className="app-shell">
  <aside className="sidebar"><div className="brand"><div className="brand-mark">WT</div><span>Work Tracker</span></div><div className="demo-chip"><span/> PRIVATE WORKSPACE</div><div className="side-label">YOUR WORK</div><nav className="side-nav">{navItems.map((n,i)=><button key={n} className={page===n?'active':''} onClick={()=>setPage(n)}><Icon name={['home','clock','route','file','wallet','settings'][i]}/>{n}{n==='Reports'&&<span className="nav-count">PDF</span>}</button>)}</nav><div className="sidebar-bottom"><div className="avatar">WT</div><div><strong>Work Tracker user</strong><small>Signed in</small></div><button className="icon-btn" title="Settings" onClick={()=>setPage('Settings')}><Icon name="more"/></button></div></aside>
  <div className="main-column"><header className="topbar"><div className="mobile-brand"><div className="brand-mark">WT</div> Work Tracker</div><div className="topbar-left"><div className="crumb">Workspace <span>/</span> <b>{page==='Home'?'Overview':page}</b></div></div><div className="topbar-right"><span className="demo-status"><i/> {saveStatus}</span><button className="icon-btn topbar-lock" aria-label={state.pinHash ? 'Lock this device' : 'Set up quick unlock'} onClick={openQuickLock}><Icon name="lock"/></button><button className="settings-shortcut" onClick={()=>setPage('Settings')} aria-label="Settings"><Icon name="settings"/><span>Settings</span></button></div></header>
  <main className="content"><div className="page-heading"><div><div className="eyebrow">{page==='Home'?new Date().toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'}).toUpperCase():page==='Employer portal'?'OPTIONAL WORKSPACE':`YOUR ${page.toUpperCase()}`}</div><h1>{pageTitle}</h1><p className="subhead">{page==='Home'?'A clear picture of the work you’ve done and what you’re owed.':page==='Hours'?'Track your shift with one tap. Adjustments stay visible in your history.':page==='Mileage'?'Log business miles in seconds. No location tracking, ever.':page==='Reports'?'Choose what to include and download a copy for your records.':page==='Payments'?'Keep tabs on wages and mileage reimbursements, separately.':page==='Settings'?'Make Work Tracker feel right for you.': 'Only statements you choose to share appear here.'}</p></div>{page==='Home'&&<button className="outline-btn" onClick={()=>setPage('Reports')}><Icon name="download"/> Export a report</button>}</div>
  {page==='Home'&&<>
    <section className={`clock-card ${live?'is-live':''}`}><div className="clock-copy"><div className="live-label"><span className="pulse"/>{live?'SHIFT IN PROGRESS':'READY WHEN YOU ARE'}</div><div className="clock-time">{live?[Math.floor(elapsed/3600),Math.floor(elapsed/60)%60,elapsed%60].map(n=>String(n).padStart(2,'0')).join(':'):'00:00:00'}</div><p>{live?`Started at ${new Date(live.start).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'})} � You’re doing great.`:'Clock in when you start. Your time is saved automatically.'}</p></div><button className={`clock-action ${live?'clock-out':''}`} onClick={startShift}><span className="clock-icon"><Icon name={live?'stop':'play'}/></span>{live?'Clock out':'Clock in'}</button><div className="clock-decoration">{live?'':'YOUR DAY, IN YOUR HANDS'}</div></section>
    <div className="stat-grid"><Stat icon="clock" label="Logged hours" value={`${loggedHours.toFixed(1)} hrs`} detail={state.hourlyRate == null ? `${state.shifts.filter(s=>s.end).length} shifts logged` : `${money(loggedHours * state.hourlyRate)} estimated gross pay`} tint="blue"/><Stat icon="route" label="Business miles" value={`${miles.toFixed(1)} mi`} detail={`${money(miles*state.mileageRate)} estimated`} tint="green"/><Stat icon="wallet" label="Payments tracked" value={money(state.payments.reduce((a,p)=>a+p.amount,0))} detail="Wages + mileage" tint="purple"/></div>
    <div className="section-heading"><div><h2>Your recent activity</h2><p>A quick look at your latest shifts and trips.</p></div><button className="link-button" onClick={()=>setPage('Hours')}>View history</button></div><section className="activity-card">{[...shifts.slice(0,2).map(s=>({kind:'shift' as const,id:s.id,date:s.date,label:'Work shift',detail:`${new Date(s.start).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'})}${s.end?` - ${new Date(s.end).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'})}`:' � In progress'}`,value:`${hoursFor(s).toFixed(1)} hrs`})),...trips.slice(0,2).map(t=>({kind:'trip' as const,id:t.id,date:t.date,label:t.purpose,detail:'Business mileage',value:`${t.miles.toFixed(1)} mi`}))].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,4).map(a=><Activity key={a.id} icon={a.kind==='shift'?'clock':'route'} title={a.label} detail={`${formatDate(a.date)} � ${a.detail}`} value={a.value}/>)}<div className="activity-foot"><span>Everything saved on this device</span><button className="link-button" onClick={()=>setPage('Mileage')}>Log a trip</button></div></section>
  </>}
  {page==='Hours'&&<><div className="hours-summary"><div><small>THIS WEEK</small><strong>{loggedHours.toFixed(2)} <i>hours</i></strong><span>{state.shifts.filter(s=>s.end).length} completed shifts</span></div><button className={live?'secondary-btn':'primary-btn'} onClick={startShift}><Icon name={live?'stop':'play'}/>{live?'Clock out':'Clock in'}</button></div><div className="section-heading"><div><h2>Shift history</h2><p>Tap a shift to review or correct it.</p></div><button className="link-button" onClick={()=>setPage('Reports')}>Make a timesheet</button></div><div className="record-list">{shifts.map(s=><button className="record-row" key={s.id} onClick={()=>{setSelectedShift(s.id);setModal('edit')}}><div className="record-icon blue-tint"><Icon name="clock"/></div><div className="record-main"><strong>{formatDate(s.date)} <span className="record-hours">{s.end?`${hoursFor(s).toFixed(2)} hrs`:'In progress'}</span></strong><span>{new Date(s.start).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'})}{s.end?` - ${new Date(s.end).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'})}`:''} � {s.breakMinutes} min break</span>{(s.edits?.length ?? 0)>0&&<em><Icon name="history"/> Corrected � audit history available</em>}</div><Icon name="chevron"/></button>)}</div><p className="privacy-note"><Icon name="shield"/> Breaks are never deducted automatically. You control each entry.</p></>}
  {page==='Mileage'&&<><div className="mileage-summary"><div><small>THIS WEEK</small><strong>{miles.toFixed(1)} <i>miles</i></strong><span>Estimated reimbursement � {money(miles*state.mileageRate)}</span></div><button className="primary-btn" onClick={()=>{setModal('trip');setError('')}}><Icon name="plus"/> Log a trip</button></div><div className="section-heading"><div><h2>Trip history</h2><p>Business travel only. Your commute stays private.</p></div><span className="small-pill">{trips.length} trips</span></div><div className="record-list">{trips.map(t=><div className="record-row static-row" key={t.id}><div className="record-icon green-tint"><Icon name="route"/></div><div className="record-main"><strong>{t.purpose}{t.favorite&&<span className="star"> ?</span>}</strong><span>{formatDate(t.date)}{t.note?` � ${t.note}`:''}</span></div><div className="mileage-value"><strong>{t.miles.toFixed(1)} mi</strong><small>{money(t.miles*state.mileageRate)}</small></div><button className="icon-btn row-menu" title="More options" onClick={()=>setState(x=>({...x,trips:x.trips.map(a=>a.id===t.id?{...a,favorite:!a.favorite}:a)}))}><Icon name="star"/></button></div>)}</div><p className="privacy-note"><Icon name="shield"/> Work Tracker never uses GPS or tracks your commute.</p></>}
  {page==='Reports'&&<><section className="report-builder"><div className="report-title"><div className="record-icon blue-tint"><Icon name="file"/></div><div><h2>Build your statement</h2><p>Choose a range and the records to include.</p></div></div><div className="builder-grid"><label>Report type<select value={reportType} onChange={e=>setReportType(e.target.value)}><option>Mileage statement</option><option>Timesheet</option><option>Combined statement</option></select></label><label>Date range<select value={range} onChange={e=>setRange(e.target.value as typeof range)}><option>This week</option><option>Last week</option><option>This month</option><option>Custom</option></select></label></div>{range==='Custom'&&<div className="builder-grid custom-dates"><label>From<input type="date" value={startDate} onChange={e=>setStartDate(e.target.value)}/></label><label>Through<input type="date" value={endDate} onChange={e=>setEndDate(e.target.value)}/></label></div>}<label className="checkbox-line"><input type="checkbox" checked={includeNotes} onChange={e=>setIncludeNotes(e.target.checked)}/> Include my notes in this export</label><div className="report-preview"><div><span>Period</span><strong>{formatDate(selectedRange.a)} - {formatDate(selectedRange.b)}</strong></div>{reportType!=='Timesheet'&&<div><span>Business miles</span><strong>{reportTrips.reduce((a,t)=>a+t.miles,0).toFixed(1)} mi <small>{money(dueMiles)}</small></strong></div>}{reportType!=='Mileage statement'&&<div><span>Hours worked</span><strong>{reportShifts.reduce((a,s)=>a+hoursFor(s),0).toFixed(2)} hrs</strong></div>}<div><span>Entries included</span><strong>{(reportType==='Mileage statement'?reportTrips.length:reportType==='Timesheet'?reportShifts.length:reportTrips.length+reportShifts.length)} records</strong></div></div><div className="print-rows"><h3>{reportType} � Itemized detail</h3><table ref={reportTable}><thead><tr><th>Date</th><th>Description</th><th>Hours</th><th>Miles</th><th>Amount</th>{includeNotes&&<th>Note</th>}</tr></thead><tbody>{reportType!=='Mileage statement'&&reportShifts.map(s=><tr key={s.id}><td>{formatDate(s.date)}</td><td>Work shift</td><td>{hoursFor(s).toFixed(2)}</td><td>-</td><td>-</td>{includeNotes&&<td>{s.note}</td>}</tr>)}{reportType!=='Timesheet'&&reportTrips.map(t=><tr key={t.id}><td>{formatDate(t.date)}</td><td>{t.purpose}</td><td>-</td><td>{t.miles.toFixed(1)}</td><td>{money(t.miles*state.mileageRate)}</td>{includeNotes&&<td>{t.note}</td>}</tr>)}</tbody><tfoot><tr><td colSpan={2}>Total</td><td>{reportType==='Mileage statement'?'-':reportShifts.reduce((a,s)=>a+hoursFor(s),0).toFixed(2)}</td><td>{reportType==='Timesheet'?'-':reportTrips.reduce((a,t)=>a+t.miles,0).toFixed(1)}</td><td>{reportType==='Timesheet'?'-':money(dueMiles)}</td>{includeNotes&&<td></td>}</tr></tfoot></table></div>{pdfError && <p role="alert">{pdfError}</p>}<div className="report-actions"><button className="primary-btn" onClick={exportPdf}><Icon name="download"/> Download PDF</button><button className="outline-btn" onClick={downloadCsv}><Icon name="sheet"/> Export CSV</button></div><div className="independent-note"><Icon name="lock"/><span><strong>Your report belongs to you.</strong> PDF export works on its own. Sharing with an employer is always optional.</span></div></section></>}
  {page==='Payments'&&<><div className="payment-hero"><div><small>RECEIVED SO FAR</small><strong>{money(state.payments.reduce((a,p)=>a+p.amount,0))}</strong><span>Payments you’ve marked as received</span></div><div className="payment-split"><div><span>Wages</span><strong>{money(state.payments.filter(p=>p.type==='Wages').reduce((a,p)=>a+p.amount,0))}</strong></div><div><span>Mileage</span><strong>{money(state.payments.filter(p=>p.type==='Mileage').reduce((a,p)=>a+p.amount,0))}</strong></div></div></div><div className="section-heading"><div><h2>Payment history</h2><p>Mark pay and mileage separately. Add a note if you’d like.</p></div><button className="primary-btn" onClick={()=>{setModal('payment');setError('')}}><Icon name="plus"/> Add payment</button></div><div className="record-list">{state.payments.map(p=><div className="record-row static-row" key={p.id}><div className={`record-icon ${p.type==='Wages'?'purple-tint':'green-tint'}`}><Icon name={p.type==='Wages'?'wallet':'route'}/></div><div className="record-main"><strong>{p.type} received</strong><span>{formatDate(p.date)}{p.note?` � ${p.note}`:''}</span></div><strong className="payment-amount">{money(p.amount)}</strong><button className="icon-btn row-menu" title="Remove payment" onClick={()=>setState(x=>({...x,payments:x.payments.filter(q=>q.id!==p.id)}))}><Icon name="close"/></button></div>)}</div><p className="privacy-note"><Icon name="shield"/> Payment notes are private and never shared in employer statements.</p></>}
  {page==='Settings'&&<><section className="settings-card"><div className="settings-heading"><div className="avatar profile-avatar">WT</div><div><h2>{state.name}</h2><p>Employee account � {state.employer}</p></div><button className="outline-btn" onClick={()=>void signOut().catch(()=>say('Could not sign out. Save your changes and try again.'))}>Sign out</button></div><div className="setting-row"><div><strong>Employer</strong><span>Used on your exported statements</span></div><input className="inline-input" value={state.employer} onChange={e=>setState(x=>({...x,employer:e.target.value}))}/></div><div className="setting-row">
  <div><strong>Hourly pay rate</strong><span>Optional. Used to estimate gross pay for logged hours.</span></div>
  <div className="rate-input">
    <span>$</span>
    <input aria-label="Hourly pay rate" type="number" inputMode="decimal" step="0.01" min="0"
      placeholder="Not set" value={state.hourlyRate ?? ''}
      onChange={e => {
        const { value, valueAsNumber } = e.currentTarget;
        if (value === '' || (Number.isFinite(valueAsNumber) && valueAsNumber >= 0)) {
          setState(previous => ({ ...previous, hourlyRate: value === '' ? undefined : valueAsNumber }));
        }
      }}/>
    <span>/ hour</span>
  </div>
</div><div className="setting-row"><div><strong>Mileage reimbursement rate</strong><span>Set the rate that applies to your work</span></div><div className="rate-input"><span>$</span><input aria-label="Mileage reimbursement rate" type="number" inputMode="decimal" step="0.001" min="0" value={state.mileageRate} onChange={e => {
        const { value, valueAsNumber } = e.currentTarget;
        if (value === '' || (Number.isFinite(valueAsNumber) && valueAsNumber >= 0)) {
          setState(previous => ({ ...previous, mileageRate: value === '' ? 0 : valueAsNumber }));
        }
      }}/><span>/ mile</span></div></div><div className="setting-row"><div><strong>Quick unlock PIN</strong><span>{state.pinHash?'On for this device':'Optional � 4 or 6 digits'}</span></div><div className="setting-actions">{state.pinHash&&<button className="outline-btn" onClick={()=>{setState(x=>({...x,locked:true}));setPinDraft('');setModal('pin')}}>Lock now</button>}<button className="outline-btn" onClick={()=>{setModal('pin');setError('')}}>{state.pinHash?'Change PIN':'Set up PIN'}</button></div></div><div className="setting-row"><div><strong>Appearance</strong><span>Choose a comfortable view</span></div><select aria-label="Appearance" value={state.theme||'light'} onChange={e=>setState(x=>({...x,theme:e.target.value as 'light'|'dark'}))}><option value="light">Light</option><option value="dark">Dark</option></select></div><div className="setting-row"><div><strong>Color theme</strong><span>Choose a background mood; coral stays as your highlight</span></div><select aria-label="Color theme" value={state.palette||'classic'} onChange={e=>setState(x=>({...x,palette:e.target.value as 'classic'|'warm'|'fresh'}))}><option value="classic">Classic</option><option value="warm">Warm</option><option value="fresh">Fresh</option></select></div><div className="setting-row"><div><strong>Export defaults</strong><span>Choose what new statements include</span></div><button className="outline-btn" onClick={()=>setIncludeNotes(!includeNotes)}>{includeNotes?'Notes included':'Notes excluded'}</button></div></section><section className="settings-card"><div className="setting-row"><div><strong>Account</strong><span role="status">{saveStatus}</span></div><button className="outline-btn" onClick={()=>void signOut().catch(()=>say('Could not sign out. Save your changes and try again.'))}>Sign out</button></div></section></>}
  {page==='Employer portal'&&<><section className="portal-banner"><div className="portal-art"><Icon name="building"/></div><div className="eyebrow">OPTIONAL EMPLOYER VIEW</div><h2>Your employer sees only what you share.</h2><p>Unpublished shifts, mileage, payment details, and private notes stay yours. Here’s the limited view an invited employer would get.</p><button className="primary-btn" onClick={()=>{setPage('Reports');say('Choose a statement to share')}}>Manage shared statements</button></section><div className="section-heading"><div><h2>Published statements</h2><p>A read-only copy of reports you choose to share.</p></div><span className="small-pill">{state.published?'1 shared':'0 shared'}</span></div>{state.published?<div className="record-list"><div className="record-row static-row"><div className="record-icon blue-tint"><Icon name="file"/></div><div className="record-main"><strong>Mileage statement � {formatDate(selectedRange.a)}-{formatDate(selectedRange.b)}</strong><span>{reportTrips.length} trips � {reportTrips.reduce((a,t)=>a+t.miles,0).toFixed(1)} business miles</span></div><button className="outline-btn" onClick={()=>setPage('Reports')}>View report</button></div></div>:<div className="empty-state"><div className="record-icon blue-tint"><Icon name="file"/></div><strong>No statements shared</strong><span>When you publish a statement, it will appear here.</span></div>}<div className="portal-boundary"><Icon name="shield"/><span><strong>Private by default</strong> Employers can’t see your live clock, unpublished entries, payment confirmations, or personal notes.</span></div></>}
  <footer className="app-footer"><span>Work Tracker</span><span role="status">{saveStatus}</span>{saveStatus.startsWith('Changes unsaved') && <button className="outline-btn" onClick={() => saveState(state, true)}>Retry save</button>}</footer>
  </main>
  <nav className="mobile-nav" aria-label="Work Tracker">
    <div className="mobile-nav-group">
      {(['Home', 'Hours'] as const).map((item, index) => <button key={item} aria-current={page === item ? 'page' : undefined} className={page === item ? 'selected' : ''} onClick={() => setPage(item)}><Icon name={['home', 'clock'][index]} /><span>{item}</span></button>)}
    </div>
    <button className="mobile-lock" aria-label={state.pinHash ? 'Lock this device' : 'Set up quick unlock PIN'} onClick={openQuickLock}>
      <Icon name="lock" /><span>{state.pinHash ? 'Lock' : 'Set PIN'}</span>
    </button>
    <div className="mobile-nav-group">
      {(['Mileage', 'Payments'] as const).map((item, index) => <button key={item} aria-current={page === item ? 'page' : undefined} className={page === item ? 'selected' : ''} onClick={() => setPage(item)}><Icon name={['route', 'wallet'][index]} /><span>{item}</span></button>)}
    </div>
  </nav>
  </div>
  {toast&&<div className="toast" role="status"><Icon name="check"/>{toast}</div>}
  {modal==='trip'&&<Modal title="Log business mileage" subtitle="A quick record of a work trip." onClose={()=>setModal(null)}><form onSubmit={saveTrip}><label>Trip purpose<input autoFocus required value={tripPurpose} onChange={e=>setTripPurpose(e.target.value)} placeholder="e.g. Warehouse to client"/></label><div className="form-two"><label>Date<input type="date" required value={tripDate} onChange={e=>setTripDate(e.target.value)}/></label><label>Distance method<select value={tripMethod} onChange={e=>setTripMethod(e.target.value as typeof tripMethod)}><option value="miles">Enter miles</option><option value="odometer">Start / end odometer</option></select></label></div>{tripMethod==='miles'?<label>Miles<input type="number" min="0.01" step="0.01" inputMode="decimal" required value={tripMiles} onChange={e=>setTripMiles(e.target.value)} placeholder="0.0"/></label>:<div className="form-two"><label>Starting odometer<input type="number" min="0" step="0.1" required value={odoStart} onChange={e=>setOdoStart(e.target.value)} placeholder="0"/></label><label>Ending odometer<input type="number" min="0" step="0.1" required value={odoEnd} onChange={e=>setOdoEnd(e.target.value)} placeholder="0"/></label></div>}<label>Note <span className="optional-word">optional � private</span><textarea value={tripNote} onChange={e=>setTripNote(e.target.value)} placeholder="Anything you’d like to remember" rows={2}/></label><div className="form-footnote"><Icon name="shield"/> No GPS or commute tracking.</div>{error&&<p className="error">{error}</p>}<div className="modal-actions"><button type="button" className="outline-btn" onClick={()=>setModal(null)}>Cancel</button><button className="primary-btn">Save trip</button></div></form></Modal>}
  {modal==='payment'&&<Modal title="Mark a payment received" subtitle="Track wages and mileage reimbursements separately." onClose={()=>setModal(null)}><form onSubmit={savePayment}><label>Payment type<select value={payType} onChange={e=>setPayType(e.target.value as typeof payType)}><option>Wages</option><option>Mileage</option></select></label><label>Amount received<input type="number" min="0.01" step="0.01" inputMode="decimal" required value={payAmount} onChange={e=>setPayAmount(e.target.value)} placeholder="$0.00"/></label><label>Date received<input type="date" value={payDate} onChange={e=>setPayDate(e.target.value)}/></label><label>Private note <span className="optional-word">optional</span><textarea value={payNote} onChange={e=>setPayNote(e.target.value)} rows={2} placeholder="e.g. Weekly direct deposit"/></label>{error&&<p className="error">{error}</p>}<div className="modal-actions"><button type="button" className="outline-btn" onClick={()=>setModal(null)}>Cancel</button><button className="primary-btn">Save payment</button></div></form></Modal>}
  {modal==='edit'&&selectedShift&&<ShiftEditor shift={state.shifts.find(s=>s.id===selectedShift)!} onClose={()=>setModal(null)} onSave={(updated)=>{setState(x=>({...x,shifts:x.shifts.map(s=>s.id===updated.id?updated:s)}));setModal(null);say('Shift updated � correction saved in history')}} onDelete={()=>{setState(x=>({...x,shifts:x.shifts.filter(s=>s.id!==selectedShift)}));setModal(null);say('Shift removed')}}/>}
  {modal==='pin'&&<Modal title={state.pinHash?'Change quick unlock PIN':'Set up quick unlock'} subtitle="An optional convenience lock for this device." onClose={()=>{setModal(null);setPinDraft('');setError('')}}><form onSubmit={savePin}><p className="modal-explainer">Your PIN only unlocks this browser after your account is signed in. It cannot be used to sign in remotely. For this fictional demo, a salted hash is stored locally; this is still only a convenience lock, not a secure authentication method.</p><label>New 4- or 6-digit PIN<input autoFocus type="password" inputMode="numeric" maxLength={6} autoComplete="new-password" value={pinDraft} onChange={e=>setPinDraft(e.target.value.replace(/\D/g,''))} placeholder=""/></label>{error&&<p className="error">{error}</p>}<div className="modal-actions">{state.pinHash&&<button type="button" className="danger-btn" onClick={()=>{setState(x=>({...x,pinHash:undefined}));setModal(null);say('PIN removed')}}>Remove PIN</button>}<button type="button" className="outline-btn" onClick={()=>setModal(null)}>Cancel</button><button className="primary-btn">{state.pinHash?'Save new PIN':'Set PIN'}</button></div></form></Modal>}
  {modal==='auth'&&<Modal title="Work Tracker account" subtitle="Try account creation or sign in with your email and password." onClose={()=>setModal(null)}>
    <a className="primary-btn full-width" href="?preview=account">Create an account or sign in</a>
    <button className="outline-btn full-width" onClick={()=>setModal(null)}>Back to demo</button>
  </Modal>}
  </div>;
}
let selectedShift='';
function setSelectedShift(id:string){selectedShift=id;}
function Stat({icon,label,value,detail,tint}:{icon:string,label:string,value:string,detail:string,tint:string}){return <section className="stat-card"><div className={`record-icon ${tint}-tint`}><Icon name={icon}/></div><span>{label}</span><strong>{value}</strong><small>{detail}</small></section>}
function Activity({icon,title,detail,value}:{icon:string,title:string,detail:string,value:string}){return <div className="activity-row"><div className={`record-icon ${icon==='clock'?'blue-tint':'green-tint'}`}><Icon name={icon}/></div><div className="activity-main"><strong>{title}</strong><span>{detail}</span></div><strong className="activity-value">{value}</strong></div>}
function Modal({title,subtitle,onClose,children}:{title:string,subtitle:string,onClose:()=>void,children:React.ReactNode}){return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}><section className="modal" role="dialog" aria-modal="true" aria-label={title}><div className="modal-head"><div><h2>{title}</h2><p>{subtitle}</p></div><button className="icon-btn" onClick={onClose} aria-label="Close"><Icon name="close"/></button></div>{children}</section></div>}
function ShiftEditor({shift,onClose,onSave,onDelete}:{shift:Shift,onClose:()=>void,onSave:(s:Shift)=>void,onDelete:()=>void}){const [s,setS]=useState(shift);return <Modal title="Review shift" subtitle={`${formatDate(shift.date)} � ${hoursFor(shift).toFixed(2)} hours`} onClose={onClose}><form onSubmit={e=>{e.preventDefault();const edit=`Corrected by Work Tracker user � ${new Date().toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})}`;onSave({...s,edits:[...(s.edits||[]),edit]})}}><div className="form-two"><label>Start<input type="datetime-local" value={s.start.slice(0,16)} onChange={e=>setS({...s,start:new Date(e.target.value).toISOString(),date:e.target.value.slice(0,10)})}/></label><label>End<input type="datetime-local" value={s.end?.slice(0,16)||''} onChange={e=>setS({...s,end:new Date(e.target.value).toISOString()})}/></label></div><label>Unpaid break minutes<input type="number" min="0" max="720" value={s.breakMinutes} onChange={e=>setS({...s,breakMinutes:Number(e.target.value)})}/></label><label>Note <span className="optional-word">private</span><textarea rows={2} value={s.note} onChange={e=>setS({...s,note:e.target.value})}/></label><div className="audit-box"><Icon name="history"/><div><strong>Correction history</strong>{(s.edits||[]).length?<ul>{s.edits!.map((x,i)=><li key={i}>{x}</li>)}</ul>:<span>No corrections yet. Changes are recorded here.</span>}</div></div><div className="modal-actions"><button type="button" className="danger-btn" onClick={onDelete}>Delete shift</button><button type="button" className="outline-btn" onClick={onClose}>Cancel</button><button className="primary-btn">Save correction</button></div></form></Modal>}
function Icon({name}:{name:string}){const paths:Record<string,React.ReactNode>={home:<><path d="m3 10 9-7 9 7"/><path d="M5 9v11h14V9M9 20v-7h6v7"/></>,clock:<><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,route:<><circle cx="6" cy="19" r="2"/><circle cx="18" cy="5" r="2"/><path d="M8 19h3a3 3 0 0 0 3-3v-2a3 3 0 0 1 3-3h1M16 5h-3a3 3 0 0 0-3 3v2a3 3 0 0 1-3 3H6"/></>,file:<><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h8"/></>,wallet:<><rect x="3" y="5" width="18" height="15" rx="2"/><path d="M3 9h18M16 14h2"/><path d="M5 5V4a2 2 0 0 1 2-2h11"/></>,settings:<><circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.6a8 8 0 0 1-1.5.9l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.6-.9l-1.7.6-1.4-2.4 1.4-1.1a7 7 0 0 1 0-1.8l-1.4-1.1 1.4-2.4 1.7.6a8 8 0 0 1 1.6-.9l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.5.9l1.7-.6 1.4 2.4-1.4 1.1a7 7 0 0 1-.1 1.7Z"/></>,building:<><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M9 21v-4h6v4M8 7h2M14 7h2M8 11h2M14 11h2"/></>,more:<><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></>,lock:<><rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/></>,download:<><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/></>,play:<><path d="m7 4 13 8-13 8z"/></>,stop:<><rect x="5" y="5" width="14" height="14" rx="2"/></>,plus:<><path d="M12 5v14M5 12h14"/></>,chevron:<><path d="m9 18 6-6-6-6"/></>,shield:<><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/><path d="m9 12 2 2 4-4"/></>,history:<><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/></>,star:<><path d="m12 3 2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/></>,sheet:<><path d="M4 4h16v16H4zM4 9h16M4 14h16M9 4v16M14 4v16"/></>,eye:<><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></>,close:<><path d="m18 6-12 12M6 6l12 12"/></>,check:<><path d="m5 12 4 4L19 6"/></>};return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{paths[name]||paths.file}</svg>}
const emptyWorkspace: State = { name: '', employer: '', mileageRate: 0, shifts: [], trips: [], payments: [] };

function CloudWorkspace({ userId, signOut }: { userId: string; signOut: () => Promise<void> }) {
  const [startingState, setStartingState] = useState<State>();
  const [status, setStatus] = useState('Loading your records…');
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const revision = useRef<string | null>(null);
  const saved = useRef('');
  const latest = useRef('');
  const queue = useRef(Promise.resolve());
  const pinKey = 'work-tracker-pin:' + userId;
  const saveState = useMemo(() => (state: State, retry = false) => {
    const { pinHash, locked, ...workspace } = state;
    try { localStorage.setItem(pinKey, JSON.stringify({ pinHash, locked })); } catch { /* cloud records are independent of device storage */ }
    const payload = JSON.stringify(workspace);
    if (!retry && payload === latest.current) return;
    latest.current = payload;
    setStatus('Saving…');
    queue.current = queue.current.then(async () => {
      if (payload !== latest.current || !supabase) return;
      if (payload === saved.current) { setStatus('Saved to your account'); return; }
      const nextRevision = crypto.randomUUID();
      try {
        const row = { workspace, revision: nextRevision };
        const result = revision.current
          ? await supabase.from('account_workspaces').update(row).eq('owner_id', userId).eq('revision', revision.current).select('revision').maybeSingle()
          : await supabase.from('account_workspaces').insert({ ...row, owner_id: userId }).select('revision').single();
        if (result.error || !result.data) throw result.error ?? new Error('Workspace changed');
        revision.current = result.data.revision;
        saved.current = payload;
        if (payload === latest.current) setStatus('Saved to your account');
      } catch {
        if (payload === latest.current) setStatus('Changes unsaved. Keep this tab open.');
      }
    });
  }, [userId, pinKey]);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        if (!supabase) throw new Error('Missing cloud configuration');
        const { data, error } = await supabase.from('account_workspaces').select('workspace,revision').eq('owner_id', userId).maybeSingle();
        if (error) throw error;
        if (!active) return;
        const workspace = { ...emptyWorkspace, ...data?.workspace };
        let devicePin = {};
        try { devicePin = JSON.parse(localStorage.getItem(pinKey) || '{}'); } catch { /* no device PIN */ }
        revision.current = data?.revision ?? null;
        latest.current = saved.current = JSON.stringify(workspace);
        setStartingState({ ...workspace, ...devicePin });
        setStatus('Saved to your account');
      } catch {
        if (active) setLoadFailed(true);
      }
    }
    void load();
    return () => { active = false; };
  }, [userId, attempt, pinKey]);

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (latest.current !== saved.current) event.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  if (!startingState) return <main className="lock-screen"><h1>Work Tracker</h1>
    <p role="status">{loadFailed ? 'Could not load your work records.' : status}</p>
    {loadFailed && <button className="primary-btn" onClick={() => { setLoadFailed(false); setAttempt(x => x + 1); }}>Try again</button>}
  </main>;

  return <App startingState={startingState} saveState={saveState} saveStatus={status} clearDevicePin={() => localStorage.removeItem(pinKey)} signOut={async () => {
    await queue.current;
    if (latest.current !== saved.current) throw new Error('Unsaved changes');
    await signOut();
  }} />;
}

createRoot(document.getElementById('root')!).render(
  <AccountPreview workspace={(userId, signOut) => <CloudWorkspace key={userId} userId={userId} signOut={signOut} />} />
);
