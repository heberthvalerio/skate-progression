import { useEffect, useState, lazy, Suspense, type ReactNode } from 'react';
import { createHashRouter, RouterProvider, Outlet, Link, NavLink, Navigate, useBlocker, useParams, useSearchParams, useLocation } from 'react-router-dom';
import { catalog, families, skillsById } from '../data/catalog';
import { type Progress, type Skill, today } from '../domain/models';
import { available, canMaster, nextExercise, reviewsFor, savePractice, suggested } from '../domain/progress';
import { initialReview } from '../domain/retention';
import { SessionHome, SessionScreen } from './SessionExperience';
import { openSession, eligibleReview } from '../domain/session';
import { displayStatus, setGoal, toggleExcluded, routePlan } from '../domain/skillGraph';
import { useProgress } from '../storage/store';
import { arcadeSuggestions, openGame } from '../domain/arcade';
import { allReviews, dayLabel } from '../domain/analytics';

const Explore=lazy(()=>import('./explore/Explore').then(m=>({default:m.Explore})));

const ProgressDashboard=lazy(()=>import('./progress/ProgressDashboard').then(m=>({default:m.ProgressDashboard})));

const Arcade=lazy(()=>import('./arcade/Arcade').then(m=>({default:m.Arcade})));

const router=createHashRouter([{path:'/',element:<Shell/>,children:[
  {index:true,element:<Screen page="today"/>},
  {path:'explorar',element:<Screen page="explore"/>},
  {path:'truco/:id',element:<Screen page="trick"/>},
  {path:'entrenar',element:<Screen page="train"/>},
  {path:'sesion',element:<Screen page="session"/>},
  {path:'progreso',element:<Screen page="history"/>},
  {path:'arcade',element:<Screen page="arcade"/>},
  {path:'*',element:<Navigate to="/" replace/>},
]}]);
export function App(){return <RouterProvider router={router}/>;}
function Screen({page}:{page:'today'|'explore'|'trick'|'train'|'history'|'session'|'arcade'}){
  const p=useProgress(s=>s.progress);
  if(!p)return null;
  switch(page){case 'today':return <Today p={p}/>;case 'explore':return <Suspense fallback={<p role="status">Cargando mapa…</p>}><Explore p={p}/></Suspense>;case 'trick':return <Trick p={p}/>;case 'train':return <Train p={p}/>;case 'history':return <Suspense fallback={<p role="status">Cargando progreso…</p>}><ProgressDashboard p={p}/></Suspense>;case 'arcade':return <Suspense fallback={<p role="status">Cargando Arcade…</p>}><Arcade p={p}/></Suspense>;case 'session':return <SessionScreen p={p}/>;}
}
function Shell(){
  const {progress,busy,error,boot}=useProgress();
  const location=useLocation();
  const inSession=location.pathname==='/sesion';
  useEffect(()=>{window.scrollTo(0,0);},[location.pathname]);
  useEffect(()=>{void boot();},[boot]);
  useEffect(()=>{if(!busy||!progress)return;const warn=(e:BeforeUnloadEvent)=>e.preventDefault();window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);},[busy,progress]);
  if(!progress)return <main className="shell"><h1>Skate Lab</h1>{error?<section className="panel" role="alert"><h2>No se pudo abrir tu progreso</h2><p>No se ha reemplazado la base de datos anterior.</p><details><summary>Detalle técnico</summary>{error}</details><button onClick={()=>void boot()} disabled={busy}>Reintentar</button></section>:<p role="status">Abriendo tu progreso…</p>}</main>;
  return <>
    <header className={inSession?"top compact-top":"top"}><div className="brand">SKATE<span>LAB</span></div><span className="storage"> {busy?'Guardando…':error?'Error al guardar':import.meta.env.VITE_PREVIEW === 'true'?'Vista previa · datos locales':'Datos locales'}</span></header>
    <main className={inSession?"shell session-shell":"shell"}>
      {error&&<div className="alert" role="alert">No se guardó el cambio. {error}</div>}
      <Outlet/>
    </main>
    <nav className="nav" aria-label="Navegación principal">
      {[['/','Hoy'],['/explorar','Explorar'],['/entrenar','Entrenar'],['/arcade','Arcade'],['/progreso','Progreso']].map(([url,label])=><NavLink end={url==='/'} key={url} to={url==='/'?'/':url==='/entrenar'&&openSession(progress)?'/sesion':url!}>{label}</NavLink>)}
    </nav>
  </>;
}
function Heading({eyebrow,title,children}:{eyebrow?:string;title:string;children?:ReactNode}){
  return <div className="heading">{eyebrow&&<p className="eyebrow">{eyebrow}</p>}<h1>{title}</h1>{children}</div>;
}
function status(s:Skill,p:Progress){
  return displayStatus(s,p);
}
function SkillLink({s,p}:{s:Skill;p:Progress}){
  return <Link className="skill-row" to={'/truco/'+s.id}><div><strong>{s.name}</strong><small>{families[s.family]}</small></div><span className={'state '+(p.mastered[s.id]?'done':'')}>{status(s,p)}</span><span aria-hidden="true">›</span></Link>;
}
function Today({p}:{p:Progress}){
  const next=suggested(p), due=reviewsFor(p,today(),Number.MAX_SAFE_INTEGER);
  const route=p.goal?routePlan(p.goal,p):null;
  const arcadeTip=arcadeSuggestions(p,today())[0],game=openGame(p);
  const last=[...p.practices].reverse().sort((a,b)=>b.date.localeCompare(a.date))[0];
  return <>
    <Heading eyebrow={new Intl.DateTimeFormat('es',{weekday:'long',day:'numeric',month:'long'}).format(new Date())} title="Entrenamiento de hoy" />
    <SessionHome key={openSession(p)?.id??'builder'} p={p}/>
    {p.goal&&skillsById.has(p.goal)&&<section className="panel quick-next"><p className="eyebrow">Tu objetivo</p><h2>{skillsById.get(p.goal)?.name}</h2><p>{route?.targetMastered?'Dominado · continúa repasándolo':route?.targetReady?'Tienes las bases recomendadas':route?.omitted.length?'Tu ruta tiene bases omitidas':(route?.pendingBases.length??0)+' bases pendientes'}</p><Link className="plain-link" to={'/explorar?vista=ruta&truco='+p.goal}>Ver mi ruta →</Link></section>}
    {next&&<section className="panel quick-next"><div><p className="eyebrow">Siguiente ejercicio sugerido</p><h2>{next.name}</h2><p>{nextExercise(next,p).instruction}</p></div><Link className="plain-link" to={'/entrenar?truco='+next.id}>Practicar solo este truco →</Link></section>}
    <section className="panel"><h2>Repasos pendientes <span className="count">{due.length}</span></h2>{due.length?due.slice(0,3).map(({skillId,review})=><Link className="skill-row" key={skillId} to={'/entrenar?truco='+skillId+'&modo=repaso'}><div><strong>{skillsById.get(skillId)?.name}</strong><small>{review.lastRate===null?'Primer repaso':'Último resultado: '+Math.round(review.lastRate*100)+'%'}</small></div><span>Practicar →</span></Link>):<p className="muted">No hay repasos programados para hoy.</p>}{due.length>3&&<Link className="plain-link" to="/progreso?vista=calendario">Ver todos los repasos ({due.length}) →</Link>}</section>
    <section className="panel arcade-today"><div className="section-row"><div><h2>{game?'Partida pendiente':'Arcade'}</h2><p className="muted">{game?'Retoma donde quedaste.':'Juega con los trucos que ya dominas.'}</p></div><Link className="plain-link" to="/arcade">{game?'Continuar partida':'Jugar'} →</Link></div>{arcadeTip&&<p><strong>Para mantener:</strong> {skillsById.get(arcadeTip.id)?.name} · {arcadeTip.clean}/{arcadeTip.attempts} intentos limpios en Arcade. <Link className="plain-link" to={'/entrenar?truco='+arcadeTip.id}>Practicar →</Link></p>}</section>
    {last&&<section className="panel"><h2>Última práctica</h2><p>{skillsById.get(last.skillId)?.name??last.skillId} · {last.clean}/{last.attempts} · {last.date}</p><Link className="plain-link" to="/progreso?vista=historial">Ver historial</Link></section>}
  </>;
}
function Trick({p}:{p:Progress}){
  const {id}=useParams(),s=id?skillsById.get(id):undefined;
  const {change,busy}=useProgress();
  if(!s)return <Navigate to="/explorar" replace/>;
  const skipped=p.skipped.includes(s.id), mastered=Boolean(p.mastered[s.id]),review=allReviews(p).find(r=>r.skillId===s.id);
  return <><Link className="plain-link" to="/explorar">← Explorar</Link><Heading eyebrow={families[s.family]} title={s.name}><p>{status(s,p)}</p></Heading><Link className="route-banner" to={'/explorar?vista=ruta&truco='+s.id}>◎ Ver camino hacia {s.name} <span>→</span></Link><section className="panel trick-insights"><div className="section-row"><div><h2>Tu práctica</h2><p className="muted">{p.practices.filter(r=>r.skillId===s.id).length} series registradas</p></div><Link className="plain-link" to={'/progreso?vista=estadisticas&truco='+s.id}>Estadísticas →</Link></div>{review&&<p>Próximo repaso: <strong>{dayLabel(review.review.dueOn)}</strong>{review.review.dueOn<today()?' · vencido':''}</p>}{review&&review.review.dueOn<=today()&&<Link className="primary" to={'/entrenar?truco='+s.id+'&modo=repaso'}>Repasar ahora →</Link>}</section><section className="panel"><h2>Ejercicios progresivos</h2>{s.exercises.map((e,i)=><div className="exercise" key={e.id}><span>{i+1}</span><div><h3>{e.title}</h3><p>{e.instruction}</p><Link className="plain-link" to={'/entrenar?truco='+s.id+'&ejercicio='+e.id}>Practicar ejercicio →</Link></div></div>)}</section>
  <section className="panel"><h2>Bases recomendadas</h2>{s.dependencies.map(id=>skillsById.get(id)).map(dep=>dep&&<SkillLink key={dep.id} s={dep} p={p}/>)}{!s.dependencies.length&&<p>No requiere otros trucos.</p>}</section>
  <section className="panel"><h2>Tutoriales</h2>{s.videos.map((v,i)=><a key={i} className="skill-row" href={v.url} target="_blank" rel="noreferrer">{v.title} ↗</a>)}<a className="plain-link" href={'https://www.youtube.com/results?search_query='+encodeURIComponent(s.name+' skateboard tutorial')} target="_blank" rel="noreferrer">Buscar tutoriales en YouTube ↗</a></section>
  <section className="panel actions"><button disabled={busy||skipped||mastered||p.goal===s.id} onClick={()=>void change(x=>setGoal(x,s.id))}>{p.goal===s.id?'Objetivo actual':'Elegir como objetivo'}</button>{s.id!=='ride'&&<button disabled={busy} onClick={()=>void change(x=>toggleExcluded(x,s.id))}>{skipped?'Volver a incluir':'No me interesa por ahora'}</button>}{mastered?<p>Dominado el {p.mastered[s.id]}</p>:<button disabled={busy||!canMaster(s,p)} onClick={()=>void change(x=>({...x,mastered:{...x.mastered,[s.id]:today()},reviews:{...x.reviews,[s.id]:initialReview(today())}}))}>Marcar como dominado</button>}{!mastered&&<p className="muted">Disponible tras dos días de práctica con al menos 80% de aciertos en el ejercicio final y cinco intentos por serie.</p>}</section></>;
}
function Train({p}:{p:Progress}){
  const [params,setParams]=useSearchParams();
  if(openSession(p)&&!params.get('truco'))return <Navigate to="/sesion" replace/>;
  const s=skillsById.get(params.get('truco')??'')??suggested(p)??catalog[0]!;
  const review=params.get('modo')==='repaso'&&eligibleReview(p,s.id,today());
  const exercise=review?s.exercises.at(-1)!:s.exercises.find(e=>e.id===params.get('ejercicio'))??nextExercise(s,p);
  return <><Heading title="Entrenar"/><section className="panel filters"><label>Truco<select value={s.id} onChange={e=>setParams({truco:e.target.value})}>{catalog.filter(x=>!p.skipped.includes(x.id)||x.id===s.id).map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label><label>Ejercicio<select disabled={review} value={exercise.id} onChange={e=>setParams({truco:s.id,ejercicio:e.target.value})}>{s.exercises.map(x=><option key={x.id} value={x.id}>{x.title}</option>)}</select></label>{eligibleReview(p,s.id,today())&&<label className="check"><input type="checkbox" checked={review} onChange={e=>setParams({truco:s.id,ejercicio:exercise.id,...(e.target.checked?{modo:'repaso'}:{})})}/> Repaso programado</label>}</section><Attempt key={s.id+exercise.id} p={p} s={s} exercise={exercise} review={review}/></>;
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
  return <section className="panel"><p className="eyebrow">{review?'Repaso':exercise.title}</p><h2>{s.name}</h2>{!available(s,p)&&!p.mastered[s.id]&&<p className="alert">Este truco tiene bases pendientes. Prioriza practicar los fundamentos.</p>}<p>{exercise.instruction}</p><div className="score"><strong>{clean}<span> / {results.length}</span></strong><small>intentos limpios</small></div><div className="attempt-actions"><button className="miss" disabled={busy} onClick={()=>{setSaved(false);setResults(r=>[...r,false]);}}>Falló</button><button className="land" disabled={busy} onClick={()=>{setSaved(false);setResults(r=>[...r,true]);}}>Limpio</button></div><button className="subtle" disabled={!results.length||busy} onClick={()=>setResults(r=>r.slice(0,-1))}>Deshacer último intento</button><label>Notas<textarea value={note} placeholder="¿Qué quiero mejorar la próxima vez?" onChange={e=>setNote(e.target.value)}/></label>{review&&<p className="muted">Se necesitan al menos cinco intentos para ajustar el repaso.</p>}<button className="primary" disabled={!canSave||busy} onClick={()=>void save()}>Guardar serie</button>{saved&&<p role="status">Serie guardada.</p>}{saved&&p.mastered[s.id]&&p.reviews[s.id]?.lastReviewedOn===today()&&<p className="saved-message">Próximo repaso: {dayLabel(p.reviews[s.id]!.dueOn)}.</p>}</section>;
}
