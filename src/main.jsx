import React,{useState,useEffect} from 'react';
import {createRoot} from 'react-dom/client';
import {slots,todayIST} from '../server/domain.js';
import './styles.css';

async function request(path,{token,method='GET',body,signal}={}){
  const response=await fetch('/api'+path,{method,signal,headers:{
    ...(body?{'Content-Type':'application/json'}:{}),...(token?{Authorization:'Bearer '+token}:{})
  },...(body?{body:JSON.stringify(body)}:{})});
  const result=response.status===204?null:await response.json().catch(()=>({error:'Could not reach the server.'}));
  if(!response.ok){const error=new Error(result?.error||'Request failed.');error.status=response.status;throw error;}
  return result;
}
function Auth({onLogin}){
  const [signup,setSignup]=useState(false),[form,setForm]=useState({name:'',email:'',password:''}),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const change=e=>setForm({...form,[e.target.name]:e.target.value});
  async function submit(e){
    e.preventDefault();setBusy(true);setError('');
    try{onLogin(await request(signup?'/signup':'/login',{method:'POST',body:form}));}
    catch(e){setError(e.message);}finally{setBusy(false);}
  }
  return <main className="auth"><div className="brand"><span className="mark">S</span> Sweety</div><section className="login-card">
    <span className="eyebrow">YOUR GLUCOSE JOURNAL</span><h1>{signup?'Create your account':'Welcome back'}</h1>
    <p>Keep a clear, personal record of your daily blood glucose readings.</p>
    <form onSubmit={submit}>
      {signup&&<label>Name<input name="name" value={form.name} onChange={change} required autoComplete="name"/></label>}
      <label>Email<input name="email" type="email" value={form.email} onChange={change} required autoComplete="email"/></label>
      <label>Password<input name="password" type="password" value={form.password} onChange={change} required autoComplete={signup?'new-password':'current-password'}/></label>
      {error&&<p role="alert" className="error">{error}</p>}
      <button className="primary wide" disabled={busy}>{busy?'Please wait…':signup?'Create account':'Log in'}</button>
    </form><p className="swap">{signup?'Already registered?':'New to Sweety?'} <button className="link" onClick={()=>{setSignup(!signup);setError('')}}>{signup?'Log in':'Create an account'}</button></p>
  </section><p className="fine">A personal record, not medical advice. Use demo data for this reference app.</p></main>
}
function Report({title,report}){
  if(!report)return <section className="report"><h3>{title}</h3><p>Loading…</p></section>;
  return <section className="report"><div className="report-top"><h3>{title}</h3><span className="badge">{report.count} readings</span></div>
    <p className="range">{report.from===report.to?report.from:report.from+' – '+report.to}</p>
    {report.count?<div className="metrics"><div><small>Average</small><strong>{report.average.toFixed(1)}</strong></div><div><small>Lowest</small><strong>{report.lowest}</strong></div><div><small>Highest</small><strong>{report.highest}</strong></div></div>:<p className="empty">No readings in this period yet.</p>}
  </section>;
}
function Dashboard({session,onLogout}){
  const [date,setDate]=useState(todayIST()),[reports,setReports]=useState(null),[status,setStatus]=useState(''),[error,setError]=useState(''),[fetchError,setFetchError]=useState(''),[busy,setBusy]=useState(false);
  const [entry,setEntry]=useState({date:todayIST(),slot:slots[0],value:''}),[editId,setEditId]=useState(null),[deleteId,setDeleteId]=useState(null),[refresh,setRefresh]=useState(0);
  const token=session.token;
  function handleError(e,setter=setError){if(e.status===401){onLogout();return;}setter(e.message);}
  useEffect(()=>{
    const ctrl=new AbortController();
    setReports(null);setFetchError('');
    request('/reports?date='+encodeURIComponent(date),{token,signal:ctrl.signal}).then(setReports).catch(e=>{if(e.name!=='AbortError')handleError(e,setFetchError);});
    return ()=>ctrl.abort();
  },[date,refresh,token]);
  function selectDate(value){
    if(!value)return;setDate(value);setEditId(null);setDeleteId(null);setEntry({date:value,slot:slots[0],value:''});setStatus('');setError('');
  }
  function reset(nextDate=date){setEditId(null);setEntry({date:nextDate,slot:slots[0],value:''});}
  async function save(e){
    e.preventDefault();setError('');setStatus('');
    if(!entry.value.trim()){setError('Please enter a glucose value.');return;}
    const n=Number(entry.value);
    if(!Number.isInteger(n)||n<40||n>600){setError('Value must be between 40 and 600 mg/dl as a whole number.');return;}
    setBusy(true);
    try{
      await request('/readings'+(editId?'/'+editId:''),{token,method:editId?'PUT':'POST',body:{...entry,value:n}});
      const target=entry.date;setStatus(editId?'Reading updated.':'Reading saved.');setDate(target);reset(target);setRefresh(r=>r+1);
    }catch(e){handleError(e);}finally{setBusy(false);}
  }
  function edit(reading){setEditId(reading.id);setEntry({date:reading.date,slot:reading.slot,value:String(reading.value)});setError('');setStatus('');}
  async function remove(id){
    setBusy(true);setError('');setStatus('');
    try{await request('/readings/'+id,{token,method:'DELETE'});setDeleteId(null);if(editId===id)reset();setStatus('Reading deleted.');setRefresh(r=>r+1);}
    catch(e){handleError(e);}finally{setBusy(false);}
  }
  const rows=reports?.daily?.readings||[];
  return <><header><div className="brand"><span className="mark">S</span> Sweety <span className="separator">/</span> <span className="header-sub">Glucose journal</span></div><button className="secondary" onClick={onLogout}>Log out</button></header>
    <main className="dashboard"><section className="hero"><div><span className="eyebrow">PERSONAL DASHBOARD</span><h1>Hi, {session.user.name}.</h1><p>Record your readings and understand your daily and monthly patterns.</p></div>
      <label className="date-picker">Selected date<input aria-label="Selected date" type="date" value={date} max={todayIST()} onChange={e=>selectDate(e.target.value)}/></label></section>
    {fetchError&&<p role="alert" className="error">{fetchError} <button className="link" onClick={()=>setRefresh(r=>r+1)}>Retry</button></p>}
    <div className="report-grid"><Report title="Daily" report={reports?.daily}/><Report title="Month-to-date" report={reports?.monthToDate}/><Report title="Previous month" report={reports?.previousMonth}/></div>
    <div className="work-grid"><section className="panel"><div className="panel-title"><h2>{editId?'Edit reading':'Add a reading'}</h2><span className="badge">mg/dl</span></div>
    <form noValidate onSubmit={save}>
      <label>Date<input type="date" value={entry.date} max={todayIST()} onChange={e=>setEntry({...entry,date:e.target.value})}/></label>
      <label>Time slot<select value={entry.slot} onChange={e=>setEntry({...entry,slot:e.target.value})}>{slots.map(slot=><option key={slot}>{slot}</option>)}</select></label>
      <label>Glucose value<input type="number" inputMode="numeric" placeholder="e.g. 112" min="40" max="600" step="1" value={entry.value} onChange={e=>setEntry({...entry,value:e.target.value})}/><small>Whole number between 40 and 600 mg/dl.</small></label>
      {error&&<p role="alert" className="error">{error}</p>}{status&&<p role="status" className="success">{status}</p>}
      <div className="form-buttons"><button className="primary" disabled={busy}>{editId?'Save changes':'Save reading'}</button>{editId&&<button type="button" className="secondary" onClick={()=>{reset();setError('')}}>Cancel</button>}</div>
    </form></section>
    <section className="panel"><div className="panel-title"><h2>Daily readings</h2><span className="badge">{rows.length}/4 slots</span></div><p className="range">{date}</p>
      {!reports?<p className="empty">Loading readings…</p>:<div className="slot-list">{slots.map(slot=>{
        const reading=rows.find(r=>r.slot===slot);
        return <div key={slot} className="slot-row"><div><small>{slot}</small><strong>{reading?reading.value:'—'} {reading&&<small>mg/dl</small>}</strong></div>
        {reading?(deleteId===reading.id?<div className="row-actions"><button disabled={busy} className="danger" onClick={()=>remove(reading.id)}>Confirm delete</button><button className="secondary" onClick={()=>setDeleteId(null)}>Cancel</button></div>:<div className="row-actions"><button className="secondary" onClick={()=>edit(reading)}>Edit</button><button className="link danger-text" onClick={()=>setDeleteId(reading.id)}>Delete</button></div>):<span className="muted">Not recorded</span>}</div>
      })}</div>}
    </section></div><footer>Only your account sees your readings. All dates use India Standard Time. Sweety does not provide diagnosis or treatment recommendations.</footer>
    </main></>;
}
function App(){
  // Session storage limits token persistence to this tab. Clear on logout.
  const [session,setSession]=useState(()=>{try{return JSON.parse(sessionStorage.getItem('sweety-session'));}catch{return null;}});
  function login(value){sessionStorage.setItem('sweety-session',JSON.stringify(value));setSession(value);}
  function logout(){sessionStorage.removeItem('sweety-session');setSession(null);}
  return session?<Dashboard session={session} onLogout={logout}/>:<Auth onLogin={login}/>;
}
createRoot(document.getElementById('root')).render(<App/>);
