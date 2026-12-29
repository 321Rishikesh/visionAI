import React, {useEffect,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {io} from 'socket.io-client';
import {ScanLine, Camera, Upload, Image as ImageIcon, Video, Activity, Clock3, Layers3, StopCircle, Play, RefreshCw, CircleAlert, Database, ChevronRight, Eye, Monitor, Network, Cpu, Server, RadioTower, FolderOpen, X, Search, LogOut, UserCircle, LockKeyhole} from 'lucide-react';
import './styles.css';
const API_BASE=import.meta.env.VITE_API_URL||'';
const api=(path:string)=>`${API_BASE}${path}`;

type Detection={label:string;confidence:number;box:number[]};
type User={id:string;fullName:string;email:string};
type Event={id:string;timestamp:string;source:string;width:number;height:number;model:string;latencyMs:number;count:number;counts:Record<string,number>;detections:Detection[]};
type Source='image'|'video'|'webcam';
const colors=['#40dba9','#7ba5ff','#f4ca67','#e8a0fa','#ff8d88'];
function mergeHistory(a:Event[],b:Event[]){return [...new Map([...a,...b].map(e=>[e.id,e])).values()].sort((a,b)=>Date.parse(b.timestamp)-Date.parse(a.timestamp)).slice(0,100);}
function draw(canvas:HTMLCanvasElement,frame:HTMLCanvasElement,event:Event){
  canvas.width=frame.width;canvas.height=frame.height;
  const ctx=canvas.getContext('2d')!;ctx.drawImage(frame,0,0);
  const labels=Object.entries(event.counts).sort((a,b)=>b[1]-a[1]).map(([label])=>label);
  for(const d of event.detections){
    const [x,y,x2,y2]=d.box.map((v,i)=>v*(i%2===0?canvas.width:canvas.height));
    const color=colors[Math.max(0,labels.indexOf(d.label))%colors.length];
    ctx.strokeStyle=color;ctx.lineWidth=Math.max(2,canvas.width/400);ctx.strokeRect(x,y,x2-x,y2-y);
    const font=Math.max(13,canvas.width/55);ctx.font=`600 ${font}px system-ui`;
    const label=`${d.label} ${Math.round(d.confidence*100)}%`;
    const w=ctx.measureText(label).width+10;const ly=Math.max(0,y-font-8);
    ctx.fillStyle=color;ctx.fillRect(x,ly,w,font+8);ctx.fillStyle='#102535';ctx.fillText(label,x+5,ly+font+1);
  }
}
function Dashboard({user,onLogout}:{user:User;onLogout:()=>void}){
  const [connected,setConnected]=useState(false),[history,setHistory]=useState<Event[]>([]);
  const [latest,setLatest]=useState<Event|null>(null),[source,setSource]=useState<Source|null>(null);
  const [active,setActive]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[name,setName]=useState('');
  const [section,setSection]=useState('monitor'),[historyQuery,setHistoryQuery]=useState('');
  const [historyError,setHistoryError]=useState(''),[preview,setPreview]=useState(false),[selected,setSelected]=useState<Event|null>(null);
  const videoRef=useRef<HTMLVideoElement>(null),canvasRef=useRef<HTMLCanvasElement>(null),inputRef=useRef<HTMLInputElement>(null);
  const media=useRef<MediaStream|null>(null),url=useRef(''),running=useRef(false),generation=useRef(0),abort=useRef<AbortController|null>(null),timer=useRef<number|undefined>(undefined);
  async function refresh(){
    try{const r=await fetch(api('/api/history?limit=100'),{credentials:'include'});if(!r.ok)throw Error();const rows:Event[]=await r.json();setHistory(prev=>mergeHistory(rows,prev));setHistoryError('');}
    catch{setHistoryError('History service unavailable. Retry after the backend starts.');}
  }
  function halt(){
    generation.current++;running.current=false;window.clearTimeout(timer.current);abort.current?.abort();videoRef.current?.pause();
    setActive(false);setBusy(false);
  }
  function release(){
    halt();media.current?.getTracks().forEach(t=>t.stop());media.current=null;
    if(videoRef.current){videoRef.current.srcObject=null;videoRef.current.removeAttribute('src');videoRef.current.load();}
    if(url.current){URL.revokeObjectURL(url.current);url.current='';}
  }
  useEffect(()=>{
    const socket=io(API_BASE||undefined,{reconnection:true,withCredentials:true});
    socket.on('connect',()=>{setConnected(true);void refresh();});
    socket.on('disconnect',()=>setConnected(false));
    socket.on('detection',(event:Event)=>setHistory(prev=>mergeHistory([event],prev)));
    void refresh();
    return ()=>{socket.disconnect();running.current=false;generation.current++;window.clearTimeout(timer.current);abort.current?.abort();media.current?.getTracks().forEach(t=>t.stop());if(url.current)URL.revokeObjectURL(url.current);};
  },[]);
  async function analyze(element:HTMLVideoElement|HTMLImageElement,kind:Source,token:number){
    const width=element instanceof HTMLVideoElement?element.videoWidth:element.naturalWidth;
    const height=element instanceof HTMLVideoElement?element.videoHeight:element.naturalHeight;
    if(!width||!height)return;
    const scale=Math.min(1,960/Math.max(width,height));
    const frame=document.createElement('canvas');frame.width=Math.max(1,Math.round(width*scale));frame.height=Math.max(1,Math.round(height*scale));
    frame.getContext('2d')!.drawImage(element,0,0,frame.width,frame.height);
    const blob=await new Promise<Blob|null>(resolve=>frame.toBlob(resolve,'image/jpeg',.85));
    if(!blob||token!==generation.current)return;
    const controller=new AbortController();abort.current=controller;
    setBusy(true);
    try{
      const csrf=await fetch(api('/api/auth/csrf'),{credentials:'include'}).then(r=>r.json());
      const response=await fetch(api('/api/detect?source='+kind),{method:'POST',credentials:'include',headers:{'Content-Type':'image/jpeg','X-CSRF-Token':csrf.csrfToken},body:blob,signal:controller.signal});
      if(!response.ok){const payload=await response.json().catch(()=>({message:'Detection service unavailable'}));throw Error(payload.message||'Detection failed');}
      const event:Event=await response.json();
      if(token!==generation.current)return;
      if(canvasRef.current)draw(canvasRef.current,frame,event);
      setPreview(true);setLatest(event);setError('');
    }catch(e){if(token===generation.current){setError(e instanceof Error?e.message:'Detection failed');halt();}}
    finally{if(token===generation.current)setBusy(false);}
  }
  function loop(kind:Source){
    running.current=true;setActive(true);const token=generation.current;
    const tick=async()=>{
      const v=videoRef.current;if(!running.current||token!==generation.current||!v)return;
      if(v.ended){halt();return;}
      if(v.readyState>=2&&!v.paused)await analyze(v,kind,token);
      if(running.current&&token===generation.current)timer.current=window.setTimeout(tick,350);
    };
    void tick();
  }
  async function webcam(){
    release();setSource('webcam');setName('Webcam');setError('');setLatest(null);setPreview(false);
    const token=generation.current;
    try{
      if(!navigator.mediaDevices?.getUserMedia)throw Error('Camera requires localhost or HTTPS.');
      const stream=await navigator.mediaDevices.getUserMedia({video:{width:{ideal:960}},audio:false});
      if(token!==generation.current){stream.getTracks().forEach(t=>t.stop());return;}
      media.current=stream;const v=videoRef.current!;v.srcObject=stream;await v.play();
      if(token===generation.current)loop('webcam');
    }catch(e){if(token===generation.current){release();setSource(null);setError(e instanceof Error?e.message:'Camera is unavailable');}}
  }
  async function file(file:File){
    release();setLatest(null);setPreview(false);setError('');setName(file.name);
    const token=generation.current;url.current=URL.createObjectURL(file);
    if(file.type.startsWith('image/')){
      setSource('image');const img=new window.Image();
      try{img.src=url.current;await img.decode();if(token===generation.current)await analyze(img,'image',token);}
      catch{if(token===generation.current)setError('Unable to open the image.');}
    }else if(file.type.startsWith('video/')){
      setSource('video');
      try{const v=videoRef.current!;v.src=url.current;await v.play();if(token===generation.current)loop('video');}
      catch{if(token===generation.current)setError('Video cannot be played. Try MP4 with H.264 or WebM.');}
    }else{setSource(null);setError('Choose an image or video file.');}
  }
  async function resume(){
    if(source==='webcam'&&!media.current){await webcam();return;}
    if(source==='video'||source==='webcam'){setError('');try{const v=videoRef.current!;if(v.ended)v.currentTime=0;await v.play();loop(source);}catch{setError('Unable to start playback.');}}
  }
  const counts=Object.entries(latest?.counts||{}).sort((a,b)=>b[1]-a[1]);
  const filteredHistory=history.filter(e=>[e.source,e.model,...Object.keys(e.counts)].join(' ').toLowerCase().includes(historyQuery.trim().toLowerCase()));
  const pipeline=[{label:'Browser',detail:'Frame capture',icon:Monitor},{label:'NestJS',detail:'API & live updates',icon:Server},{label:'YOLO',detail:'Python inference',icon:Cpu},{label:'Kafka',detail:'Event streaming',icon:RadioTower},{label:'MongoDB',detail:'Event storage',icon:Database}];
  return <div className="shell">
    <aside className="sidebar">
      <a href="#top" className="brand" onClick={()=>setSection('monitor')}><span className="brand-icon"><ScanLine size={25}/></span><div>VisionTrack<span> AI</span><small>Monitoring console</small></div></a>
      <nav aria-label="Main navigation">{[{id:'monitor',title:'Overview',icon:Eye},{id:'history',title:'Detection history',icon:Database},{id:'pipeline',title:'System pipeline',icon:Network}].map(item=><a key={item.id} href={'#'+item.id} onClick={()=>setSection(item.id)} className={section===item.id?'nav-active':''} aria-current={section===item.id?'location':undefined}><item.icon size={19}/>{item.title}{section===item.id&&<ChevronRight className="nav-chevron" size={15}/>}</a>)}</nav>
      <div className="sidebar-bottom"><div className="workspace-icon"><Monitor size={17}/></div><div><b>Local workspace</b><small><span className={connected?'dot online':'dot'}/>{connected?'Event stream online':'Event stream offline'}</small></div></div>
    </aside>
    <main id="top">
      <div className="topbar"><div className="breadcrumb">Workspace <ChevronRight size={14}/> <b>Monitoring</b></div><div className="topbar-right"><span className={'status '+(connected?'good':'')}><span className={connected?'dot online':'dot'}/>{connected?'Event stream connected':'Event stream disconnected'}</span><details className="profile"><summary><UserCircle size={18}/><span>{user.fullName}</span></summary><div className="profile-menu"><b>{user.fullName}</b><small>{user.email}</small><button onClick={onLogout}><LogOut size={15}/> Log out</button></div></details></div></div>
      <header><div><h1>Object monitoring</h1><p className="sub">Inspect object detections from images, videos and live camera feeds.</p></div><button className="header-action" onClick={()=>inputRef.current?.click()}><Upload size={17}/> New analysis</button></header>
      <section className="stats">
        {[{label:'Objects in last frame',value:latest?.count??'—',icon:ScanLine,detail:'Per analyzed frame'},{label:'Distinct classes',value:latest?counts.length:'—',icon:Layers3,detail:'In the latest frame'},{label:'Inference latency',value:latest?`${latest.latencyMs} ms`:'—',icon:Clock3,detail:'Model prediction time'},{label:'Recent stored events',value:history.length,icon:Activity,detail:'Last 100 stored frames'}].map(s=><article className="stat" key={s.label}><div className="stat-top"><p>{s.label}</p><span className="stat-icon"><s.icon size={19}/></span></div><strong>{s.value}</strong><small>{s.detail}</small></article>)}
      </section>
      <section className="monitor-grid" id="monitor">
        <article className="panel monitor"><div className="panel-head"><div><h2>Detection preview</h2><p>{name||'Choose a source to start detection'}</p></div><span className={'chip '+(active?'chip-active':'')}><span className="chip-dot"/>{busy?'Analyzing…':active?'Running':latest?'Last frame':'Ready'}</span></div>
          <div className={'viewer '+(preview?'viewer-media':'')}><canvas ref={canvasRef} className={preview?'visible':'hidden'}/>{!preview&&<div className="empty"><div className="scan"><FolderOpen size={34} strokeWidth={1.6}/></div><h3>{busy?'Analyzing your media…':'Ready for detection'}</h3><p>{busy?'The initial model load may take several minutes.':'Upload an image or video, or turn on your webcam to begin.'}</p></div>}</div>
          <div className="controls"><button className="primary" onClick={()=>inputRef.current?.click()}><Upload size={17}/> Upload media</button><button onClick={webcam}><Camera size={17}/> Webcam</button><input ref={inputRef} type="file" accept="image/*,video/*" hidden onChange={e=>{const f=e.target.files?.[0];if(f)void file(f);e.target.value='';}}/>
          {(source==='video'||source==='webcam')&&(active?<button onClick={halt}><StopCircle size={17}/> Pause</button>:<button onClick={resume}><Play size={17}/> Resume</button>)}
          {source&&<button onClick={()=>{release();setSource(null);setName('');setLatest(null);setPreview(false);setError('');}}>Clear</button>}</div>
          {error&&<div role="alert" className="alert"><CircleAlert size={18}/>{error}</div>}
          <div className="source-preview" hidden={source!=='webcam'&&source!=='video'}><video ref={videoRef} muted playsInline/><div><b>Input stream</b><p>Sampled frames are sent one at a time. Bounding boxes appear on the processed preview.</p></div></div>
          <div className="footnote"><ImageIcon size={14}/> JPG, PNG <span>·</span> <Video size={14}/> Browser-compatible video <span>·</span> CPU inference</div>
        </article>
        <article className="panel summary"><div className="panel-head"><div><h2>Detected objects</h2><p>Class distribution · latest frame</p></div><span className="section-icon"><Layers3 size={20}/></span></div>
          {counts.length? <div className="class-list">{counts.map(([label,count],i)=><div key={label}><div className="class-row"><span><i style={{background:colors[i%colors.length]}}/>{label}</span><b>{count}</b></div><div className="bar"><div style={{width:`${count/latest!.count*100}%`,background:colors[i%colors.length]}}/></div></div>)}</div>:<div className="small-empty"><div className="mini-chart"><span/><span/><span/><span/></div><p>{latest?'No objects found above threshold.':'Class counts will appear here.'}</p></div>}
          <div className="details"><h3>Inference details</h3><dl><dt>Model</dt><dd>{latest?.model||'—'}</dd><dt>Frame size</dt><dd>{latest?`${latest.width} × ${latest.height}`:'—'}</dd><dt>Avg. confidence</dt><dd>{latest?.count?`${Math.round(latest.detections.reduce((n,d)=>n+d.confidence,0)/latest.count*100)}%`:'—'}</dd><dt>Source</dt><dd>{source||'—'}</dd></dl></div>
        </article>
      </section>
      <section className="panel history" id="history"><div className="panel-head history-head"><div><h2>Detection history</h2><p>Recent events persisted via Kafka and MongoDB.</p></div><div className="history-actions"><label className="search"><Search size={16}/><input value={historyQuery} onChange={e=>setHistoryQuery(e.target.value)} placeholder="Filter events" aria-label="Filter events by source, class or model"/>{historyQuery&&<button className="search-clear" aria-label="Clear filter" onClick={()=>setHistoryQuery('')}><X size={14}/></button>}</label><button onClick={refresh}><RefreshCw size={15}/> Refresh</button></div></div>
        {historyError&&<div className="alert" role="alert">{historyError}</div>}
        <div className="table-scroll"><table><thead><tr><th>Time</th><th>Source</th><th>Detected classes</th><th>Objects</th><th>Latency</th><th>Details</th></tr></thead><tbody>{filteredHistory.map(e=><tr key={e.id}><td>{new Date(e.timestamp).toLocaleString()}</td><td><span className={'tag tag-'+e.source}>{e.source==='webcam'?<Camera size={13}/>:e.source==='video'?<Video size={13}/>:<ImageIcon size={13}/>} {e.source}</span></td><td>{Object.keys(e.counts).join(', ')||'None'}</td><td>{e.count}</td><td>{e.latencyMs} ms</td><td><button className="icon-btn" aria-label="View event details" onClick={()=>setSelected(e)}><ChevronRight size={18}/></button></td></tr>)}
        {!filteredHistory.length&&<tr><td colSpan={6} className="no-history"><Database size={22}/><span>{history.length?'No events match your filter.':'No detections yet. Start an analysis to see results here.'}</span></td></tr>}</tbody></table></div>
      </section>
      <section className="panel pipeline" id="pipeline"><div className="panel-head"><div><h2>System pipeline</h2><p>Event-driven architecture</p></div></div><div className="pipeline-flow">{pipeline.map((s,i)=><React.Fragment key={s.label}><div className="pipeline-step"><span className="pipeline-icon"><s.icon size={18}/></span><div><b>{s.label}</b><small>{s.detail}</small></div></div>{i<4&&<ChevronRight className="pipeline-arrow" size={18}/>}</React.Fragment>)}</div></section>
      <footer>VisionTrack AI · No image or video files stored in the database.</footer>
    </main>
    {selected&&<div className="modal-bg" onClick={()=>setSelected(null)}><article className="panel modal" role="dialog" aria-modal="true" aria-label="Event details" onClick={e=>e.stopPropagation()}><div className="panel-head"><h2>Event details</h2><button onClick={()=>setSelected(null)}>Close</button></div><p>{new Date(selected.timestamp).toLocaleString()} · {selected.model}</p><p>{selected.count} objects · {selected.latencyMs} ms</p><div className="table-scroll"><table><thead><tr><th>Class</th><th>Confidence</th><th>Normalized box</th></tr></thead><tbody>{selected.detections.map((d,i)=><tr key={i}><td>{d.label}</td><td>{Math.round(d.confidence*100)}%</td><td>{d.box.map(x=>x.toFixed(2)).join(', ')}</td></tr>)}</tbody></table></div></article></div>}
  </div>;
}
function AuthPage({mode,onSuccess}:{mode:'login'|'register';onSuccess:(user:User)=>void}){
  const [register,setRegister]=useState(mode==='register'),[fullName,setFullName]=useState(''),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[confirm,setConfirm]=useState(''),[show,setShow]=useState(false),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  async function submit(e:React.FormEvent){e.preventDefault();setError('');if(register&&password!==confirm){setError('Passwords do not match');return}setBusy(true);try{const csrf=await fetch(api('/api/auth/csrf'),{credentials:'include'}).then(r=>r.json());const response=await fetch(api(register?'/api/auth/register':'/api/auth/login'),{method:'POST',credentials:'include',headers:{'Content-Type':'application/json','X-CSRF-Token':csrf.csrfToken},body:JSON.stringify(register?{fullName,email,password,confirmPassword:confirm}:{email,password})});const data=await response.json();if(!response.ok)throw Error(data.message||'Authentication failed');onSuccess(data.user)}catch(e){setError(e instanceof Error?e.message:'Authentication failed')}finally{setBusy(false)}}
  return <main className="auth-shell"><section className="auth-card"><div className="auth-brand"><span className="brand-icon"><ScanLine size={25}/></span><div>VisionTrack<span> AI</span><small>Real-time monitoring system</small></div></div><div className="auth-copy"><h1>{register?'Create your account':'Welcome back'}</h1><p>{register?'Set up your secure monitoring workspace.':'Sign in to access your object monitoring workspace.'}</p></div><form onSubmit={submit}>{register&&<label>Full name<input required value={fullName} onChange={e=>setFullName(e.target.value)} autoComplete="name" placeholder="Your full name"/></label>}<label>Email address<input required type="email" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="email" placeholder="you@example.com"/></label><label>Password<div className="password-field"><input required type={show?'text':'password'} minLength={8} value={password} onChange={e=>setPassword(e.target.value)} autoComplete={register?'new-password':'current-password'} placeholder="At least 8 characters"/><button type="button" onClick={()=>setShow(!show)}>{show?'Hide':'Show'}</button></div></label>{register&&<label>Confirm password<input required type={show?'text':'password'} minLength={8} value={confirm} onChange={e=>setConfirm(e.target.value)} autoComplete="new-password" placeholder="Repeat your password"/></label>}{error&&<div className="auth-error" role="alert"><CircleAlert size={16}/>{error}</div>}<button className="auth-submit" disabled={busy}>{busy?'Please wait…':register?'Create account':'Sign in'}</button></form><button className="auth-switch" onClick={()=>{setRegister(!register);setError('')}}>{register?'Already have an account? Sign in':'New to VisionTrack AI? Create an account'}</button><small className="auth-note"><LockKeyhole size={13}/> Your session is protected with an HTTP-only cookie.</small></section></main>;
}
function App(){
  const [user,setUser]=useState<User|null>(null),[checking,setChecking]=useState(true);
  useEffect(()=>{fetch(api('/api/auth/me'),{credentials:'include'}).then(async r=>r.ok?setUser((await r.json()).user):undefined).finally(()=>setChecking(false))},[]);
  async function logout(){const csrf=await fetch(api('/api/auth/csrf'),{credentials:'include'}).then(r=>r.json());await fetch(api('/api/auth/logout'),{method:'POST',credentials:'include',headers:{'X-CSRF-Token':csrf.csrfToken}});setUser(null)}
  if(checking)return <main className="auth-shell"><div className="auth-loading">Loading VisionTrack AI…</div></main>;
  return user?<Dashboard user={user} onLogout={()=>void logout()}/>:<AuthPage mode="login" onSuccess={setUser}/>;
}
createRoot(document.getElementById('root')!).render(<App/>);
