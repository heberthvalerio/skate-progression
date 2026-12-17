import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { createHashRouter, RouterProvider, Outlet, Link, NavLink, Navigate, useBlocker, useParams, useSearchParams } from 'react-router-dom';
import { catalog, families, skillsById } from '../data/catalog';
import { type Progress, type Skill, today, progressSchema } from '../domain/models';
import { available, canMaster, nextExercise, reviewsFor, savePractice, suggested, migrateLegacy } from '../domain/progress';
import { initialReview, planMinutes } from '../domain/retention';
import { useProgress } from '../storage/store';

const router=createHashRouter([{path:'/',element:<Shell/>,children:[
  {index:true,element:<Screen page="today"/>},
  {path:'explorar',element:<Screen page="explore"/>},
  {path:'truco/:id',element:<Screen page="trick"/>},
  {path:'entrenar',element:<Screen page="train"/>},
  {path:'progreso',element:<Screen page="history"/>},
  {path:'*',element:<Navigate to="/" replace/>},
]}]);
export function App(){return <RouterProvider router={router}/>;}
function Screen({page}:{page:'today'|'explore'|'trick'|'train'|'history'}){
  const p=useProgress(s=>s.progress);
  if(!p)return null;
  switch(page){case 'today':return <Today p={p}/>;case 'explore':return <Explore p={p}/>;case 'trick':return <Trick p={p}/>;case 'train':return <Train p={p}/>;case 'history':return <History p={p}/>;}
}
function Shell(){
  const {progress,busy,error,boot}=useProgress();
  useEffect(()=>{void boot();},[boot]);
  if(!progress)return <main className="shell"><h1>Skate Lab</h1>{error?<section className="panel" role="alert"><h2>No se pudo abrir tu progreso</h2><p>No se ha reemplazado la base de datos anterior.</p><details><summary>Detalle técnico</summary>{error}</details><button onClick={()=>void boot()} disabled={busy}>Reintentar</button></section>:<p role="status">Abriendo tu progreso…</p>}</main>;
  return <>
    <header className="top"><div className="brand">SKATE<span>LAB</span></div><span className="storage"> {busy?'Guardando…':error?'Error al guardar':import.meta.env.VITE_PREVIEW === 'true'?'Vista previa · datos locales':'Datos locales'}</span></header>
    <main className="shell">
      {error&&<div className="alert" role="alert">No se guardó el cambio. {error}</div>}
      <Outlet/>
    </main>
    <nav className="nav" aria-label="Navegación principal">
      {[['/','Hoy'],['/explorar','Explorar'],['/entrenar','Entrenar'],['/progreso','Progreso']].map(([url,label])=><NavLink end={url==='/'} key={url} to={url!}>{label}</NavLink>)}
    </nav>
  </>;
}
function Heading({eyebrow,title,children}:{eyebrow?:string;title:string;children?:ReactNode}){
  return <div className="heading">{eyebrow&&<p className="eyebrow">{eyebrow}</p>}<h1>{title}</h1>{children}</div>;
}
function status(s:Skill,p:Progress){
  return p.skipped.includes(s.id)?'Omitido':p.mastered[s.id]?'Dominado':!available(s,p)?'Bases pendientes':p.practices.some(x=>x.skillId===s.id)?'Practicando':'Disponible';
}
function SkillLink({s,p}:{s:Skill;p:Progress}){
  return <Link className="skill-row" to={'/truco/'+s.id}><div><strong>{s.name}</strong><small>{families[s.family]}</small></div><span className={'state '+(p.mastered[s.id]?'done':'')}>{status(s,p)}</span><span aria-hidden="true">›</span></Link>;
}
function Today({p}:{p:Progress}){
  const [minutes,setMinutes]=useState(60);
  const next=suggested(p), due=reviewsFor(p,today()), plan=planMinutes(minutes,.3,due.length>0,Boolean(next));
  const last=[...p.practices].reverse().sort((a,b)=>b.date.localeCompare(a.date))[0];
  return <>
    <Heading eyebrow={new Intl.DateTimeFormat('es',{weekday:'long',day:'numeric',month:'long'}).format(new Date())} title="A patinar." />
    {next?<section className="hero"><p className="eyebrow">Tu siguiente ejercicio</p><h2>{next.name}</h2><p className="hero-stage">{nextExercise(next,p).title}</p><p>{nextExercise(next,p).instruction}</p><Link className="primary" to={'/entrenar?truco='+next.id}>Empezar entrenamiento <span aria-hidden="true">→</span></Link><Link className="plain-link" to={'/truco/'+next.id}>Ver todos los ejercicios</Link></section>:<section className="panel"><h2>Elige qué practicar</h2><p>No tienes trucos pendientes disponibles.</p><Link className="primary" to="/explorar">Explorar trucos</Link></section>}
    <section className="panel"><div className="section-row"><h2>Plan de hoy</h2><select aria-label="Duración de entrenamiento" value={minutes} onChange={e=>setMinutes(Number(e.target.value))}>{[20,30,45,60,90,120].map(m=><option key={m}>{m}</option>)}</select></div>
      <div className="plan-bar" aria-hidden="true">{Object.values(plan).map((m,i)=><div key={i} style={{flex:m,background:['#8b8e85','#52815f','#e9612b','#6d6b9b'][i]}}/>)}</div>
      {[['Calentamiento',plan.warmup],['Repaso',plan.review],['Progresión',plan.learning],['Práctica libre',plan.free]].map(([name,m])=><div className="plan-row" key={name}><span>{name}</span><strong>{m} min</strong></div>)}
      <p className="muted">Rodar y frenar antes de empezar. Ajusta los tiempos a tu ritmo.</p>
    </section>
    <section className="panel"><h2>Repasos pendientes <span className="count">{due.length}</span></h2>{due.length?due.map(({skillId,review})=><Link className="skill-row" key={skillId} to={'/entrenar?truco='+skillId+'&modo=repaso'}><div><strong>{skillsById.get(skillId)?.name}</strong><small>{review.lastRate===null?'Primer repaso':'Último resultado: '+Math.round(review.lastRate*100)+'%'}</small></div><span>Practicar →</span></Link>):<p className="muted">No hay repasos programados para hoy.</p>}</section>
    {last&&<section className="panel"><h2>Última práctica</h2><p>{skillsById.get(last.skillId)?.name??last.skillId} · {last.clean}/{last.attempts} · {last.date}</p><Link className="plain-link" to="/progreso">Ver historial</Link></section>}
  </>;
}
function Explore({p}:{p:Progress}){
  const [query,setQuery]=useState(''),[family,setFamily]=useState('all'),[includeSkipped,setIncludeSkipped]=useState(false);
  const filtered=catalog.filter(s=>(family==='all'||family===s.family)&&(includeSkipped||!p.skipped.includes(s.id))&&s.name.toLowerCase().includes(query.toLowerCase()));
  return <><Heading title="Explorar"><p>Elige lo que quieras aprender.</p></Heading><section className="panel filters"><input aria-label="Buscar truco" placeholder="Buscar truco…" value={query} onChange={e=>setQuery(e.target.value)}/><select aria-label="Familia" value={family} onChange={e=>setFamily(e.target.value)}><option value="all">Todas las familias</option>{Object.entries(families).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select><label className="check"><input type="checkbox" checked={includeSkipped} onChange={e=>setIncludeSkipped(e.target.checked)}/> Incluir omitidos</label></section><section className="panel"><h2>{filtered.length} trucos</h2>{filtered.map(s=><SkillLink key={s.id} s={s} p={p}/>)}{!filtered.length&&<p>No encontramos trucos.</p>}</section></>;
}
function Trick({p}:{p:Progress}){
  const {id}=useParams(),s=id?skillsById.get(id):undefined;
  const {change,busy}=useProgress();
  if(!s)return <Navigate to="/explorar" replace/>;
  const skipped=p.skipped.includes(s.id), mastered=Boolean(p.mastered[s.id]);
  return <><Link className="plain-link" to="/explorar">← Explorar</Link><Heading eyebrow={families[s.family]} title={s.name}><p>{status(s,p)}</p></Heading><section className="panel"><h2>Ejercicios progresivos</h2>{s.exercises.map((e,i)=><div className="exercise" key={e.id}><span>{i+1}</span><div><h3>{e.title}</h3><p>{e.instruction}</p><Link className="plain-link" to={'/entrenar?truco='+s.id+'&ejercicio='+e.id}>Practicar ejercicio →</Link></div></div>)}</section>
  <section className="panel"><h2>Bases recomendadas</h2>{s.dependencies.map(id=>skillsById.get(id)).map(dep=>dep&&<SkillLink key={dep.id} s={dep} p={p}/>)}{!s.dependencies.length&&<p>No requiere otros trucos.</p>}</section>
  <section className="panel"><h2>Tutoriales</h2>{s.videos.map((v,i)=><a key={i} className="skill-row" href={v.url} target="_blank" rel="noreferrer">{v.title} ↗</a>)}<a className="plain-link" href={'https://www.youtube.com/results?search_query='+encodeURIComponent(s.name+' skateboard tutorial')} target="_blank" rel="noreferrer">Buscar tutoriales en YouTube ↗</a></section>
  <section className="panel actions"><button disabled={busy||skipped||mastered||p.goal===s.id} onClick={()=>void change(x=>({...x,goal:s.id}))}>{p.goal===s.id?'Objetivo actual':'Elegir como objetivo'}</button>{s.id!=='ride'&&<button disabled={busy} onClick={()=>void change(x=>({...x,skipped:skipped?x.skipped.filter(id=>id!==s.id):[...x.skipped,s.id],goal:!skipped&&x.goal===s.id?null:x.goal}))}>{skipped?'Volver a incluir':'No me interesa por ahora'}</button>}{mastered?<p>Dominado el {p.mastered[s.id]}</p>:<button disabled={busy||!canMaster(s,p)} onClick={()=>void change(x=>({...x,mastered:{...x.mastered,[s.id]:today()},reviews:{...x.reviews,[s.id]:initialReview(today())}}))}>Marcar como dominado</button>}{!mastered&&<p className="muted">Disponible tras dos días de práctica con al menos 80% de aciertos en el ejercicio final y cinco intentos por serie.</p>}</section></>;
}
function Train({p}:{p:Progress}){
  const [params,setParams]=useSearchParams();
  const s=skillsById.get(params.get('truco')??'')??suggested(p)??catalog[0]!;
  const review=params.get('modo')==='repaso'&&Boolean(p.mastered[s.id])&&p.reviews[s.id]?.lastReviewedOn!==today();
  const exercise=review?s.exercises.at(-1)!:s.exercises.find(e=>e.id===params.get('ejercicio'))??nextExercise(s,p);
  return <><Heading title="Entrenar"/><section className="panel filters"><label>Truco<select value={s.id} onChange={e=>setParams({truco:e.target.value})}>{catalog.filter(x=>!p.skipped.includes(x.id)||x.id===s.id).map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label><label>Ejercicio<select disabled={review} value={exercise.id} onChange={e=>setParams({truco:s.id,ejercicio:e.target.value})}>{s.exercises.map(x=><option key={x.id} value={x.id}>{x.title}</option>)}</select></label>{p.mastered[s.id]&&p.reviews[s.id]?.lastReviewedOn!==today()&&<label className="check"><input type="checkbox" checked={review} onChange={e=>setParams({truco:s.id,ejercicio:exercise.id,...(e.target.checked?{modo:'repaso'}:{})})}/> Repaso programado</label>}</section><Attempt key={s.id+exercise.id+String(review)} p={p} s={s} exercise={exercise} review={review}/></>;
}
function Attempt({p,s,exercise,review}:{p:Progress;s:Skill;exercise:Skill['exercises'][number];review:boolean}){
  const [results,setResults]=useState<boolean[]>([]),[note,setNote]=useState(''),[saved,setSaved]=useState(false);
  const {change,busy}=useProgress();
  const blocker=useBlocker(results.length>0||note.trim().length>0);
  useEffect(()=>{
    if(blocker.state==='blocked'){
      if(window.confirm('¿Salir sin guardar la serie?'))blocker.proceed();
      else blocker.reset();
    }
  },[blocker]);
  const clean=results.filter(Boolean).length;
  const canSave=results.length>=(review?5:1);
  useEffect(()=>{
    if(!results.length&&!note.trim())return;
    const warn=(e:BeforeUnloadEvent)=>e.preventDefault();
    window.addEventListener('beforeunload',warn);
    return ()=>window.removeEventListener('beforeunload',warn);
  },[results.length,note]);
  async function save(){
    const success=await change(x=>savePractice(x,{id:crypto.randomUUID(),skillId:s.id,exerciseId:exercise.id,date:today(),kind:review?'review':p.mastered[s.id]?'free':'learning',attempts:results.length,clean,results,note:note.trim()}));
    if(success){setResults([]);setNote('');setSaved(true);}
  }
  return <section className="panel"><p className="eyebrow">{review?'Repaso':exercise.title}</p><h2>{s.name}</h2>{!available(s,p)&&!p.mastered[s.id]&&<p className="alert">Este truco tiene bases pendientes. Prioriza practicar los fundamentos.</p>}<p>{exercise.instruction}</p><div className="score"><strong>{clean}<span> / {results.length}</span></strong><small>intentos limpios</small></div><div className="attempt-actions"><button className="miss" disabled={busy} onClick={()=>{setSaved(false);setResults(r=>[...r,false]);}}>Falló</button><button className="land" disabled={busy} onClick={()=>{setSaved(false);setResults(r=>[...r,true]);}}>Limpio</button></div><button className="subtle" disabled={!results.length||busy} onClick={()=>setResults(r=>r.slice(0,-1))}>Deshacer último intento</button><label>Notas<textarea value={note} placeholder="¿Qué quiero mejorar la próxima vez?" onChange={e=>setNote(e.target.value)}/></label>{review&&<p className="muted">Se necesitan al menos cinco intentos para ajustar el repaso.</p>}<button className="primary" disabled={!canSave||busy} onClick={()=>void save()}>Guardar serie</button>{saved&&<p role="status">Serie guardada.</p>}</section>;
}
function History({p}:{p:Progress}){
  const {change,busy}=useProgress();
  const [importError,setImportError]=useState('');
  const rows=useMemo(()=>[...p.practices].reverse().sort((a,b)=>b.date.localeCompare(a.date)),[p.practices]);
  function download(){
    const url=URL.createObjectURL(new Blob([JSON.stringify(p,null,2)],{type:'application/json'}));
    const a=document.createElement('a');a.href=url;a.download='skate-lab-v6-'+today()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  async function upload(file:File|undefined){
    if(!file)return;
    setImportError('');
    try{
      const raw:unknown=JSON.parse(await file.text());
      const isV6=typeof raw==='object'&&raw!==null&&'version' in raw;
      if(raw===null||typeof raw!=='object')throw new Error('Archivo inválido');
      const restored=isV6?progressSchema.parse(raw):migrateLegacy(raw);
      if(!window.confirm('¿Reemplazar el progreso de V6 con esta copia? La base de V5 no se modifica.'))return;
      await change(()=>restored);
    }catch{setImportError('Archivo inválido. No se reemplazaron tus datos.');}
  }
  return <><Heading title="Tu progreso"/><div className="stats"><div className="panel"><strong>{Object.keys(p.mastered).length}</strong><small>Dominados</small></div><div className="panel"><strong>{new Set(rows.map(r=>r.date)).size}</strong><small>Días de práctica</small></div></div><section className="panel"><h2>Historial <span className="count">{rows.length}</span></h2>{!rows.length&&<p>Aún no has registrado sesiones.</p>}{rows.map(r=><div key={r.id} className="skill-row"><div><strong>{skillsById.get(r.skillId)?.name??r.skillId}</strong><small>{r.date} · {r.kind==='legacy'?'V5':r.kind==='review'?'Repaso':'Práctica'}</small>{r.note&&<p>{r.note}</p>}</div><strong>{r.clean}/{r.attempts}</strong></div>)}</section><section className="panel"><h2>Copias de seguridad</h2><p className="muted">Los datos se guardan en este dispositivo. Exporta copias para evitar pérdidas o cambiar de dispositivo.</p><button onClick={download}>Exportar JSON</button><label>Importar copia JSON<input disabled={busy} type="file" accept=".json,application/json" onChange={e=>{void upload(e.target.files?.[0]);e.target.value='';}}/></label>{importError&&<p role="alert">{importError}</p>}</section></>;
}
