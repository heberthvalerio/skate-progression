import { useEffect, useState } from 'react';
import { Link, useNavigate, useBlocker } from 'react-router-dom';
import { skillsById } from '../data/catalog';
import { type Progress, type Session, type SessionBlock, type BlockKind, today } from '../domain/models';
import { blockLabels, blockColors, totalMinutes, openSession, currentBlock, countClosed, completedMinutes, draftDirty, eligibleReview, makeBlock, suggestedBlocks, changeBlockSkill, startSession, setSessionStatus, recordAttempt, undoAttempt, setDraftNote, discardDraft, editCurrent, appendBlock, practiceKind, saveSessionSeries, closeBlock, endSession, blockOptions, prereqsPending } from '../domain/session';
import { canMaster, nextExercise } from '../domain/progress';
import { initialReview } from '../domain/retention';
import { useProgress } from '../storage/store';

const isoNow=()=>new Date().toISOString();
const blockTitle=(block:SessionBlock)=>block.skillId?skillsById.get(block.skillId)?.name??block.skillId:block.kind==='warmup'?'Rodar y calentar':block.kind==='free'?'A tu elección':'Elegir truco';
const blockExercise=(b:SessionBlock)=>b.skillId?skillsById.get(b.skillId)?.exercises.find(e=>e.id===b.exerciseId):undefined;
const currentMinutes=(s:Session)=>totalMinutes(s.blocks.filter(b=>b.status==='pending'));
const counts=(p:Progress,id:string)=>p.practices.filter(r=>r.sessionId===id).reduce((a,r)=>({attempts:a.attempts+r.attempts,clean:a.clean+r.clean,series:a.series+1}),{attempts:0,clean:0,series:0});

function BlockIndicator({b}:{b:SessionBlock}){
  return <span className={'block-indicator '+(b.status==='done'?'is-done':b.status==='skipped'?'is-skipped':'')} style={{'--block-color':blockColors[b.kind]} as React.CSSProperties}>{b.status==='done'?'✓':b.status==='skipped'?'–':<span/>}</span>;
}
function SessionMeter({blocks}:{blocks:SessionBlock[]}){
  return <div className="session-meter" aria-hidden="true">{blocks.map(b=><div key={b.id} style={{flex:b.minutes,background:blockColors[b.kind],opacity:b.status==='skipped'?.25:1}}/>)}</div>;
}

export function SessionHome({p}:{p:Progress}){
  const active=openSession(p);
  if(active){
    const b=currentBlock(active);
    return <section className="hero session-hero"><p className="eyebrow">{active.status==='paused'?'Sesión pausada':'Sesión en curso'} · {countClosed(active)}/{active.blocks.length} bloques</p><h2>{b?blockTitle(b):'Tu entrenamiento'}</h2><p>{b?blockExercise(b)?.instruction??blockLabels[b.kind]:'Tu sesión está guardada.'}</p><p className="hero-stage">{currentMinutes(active)} min pendientes del plan {b?.draft.results.length? ' · '+b.draft.results.length+' intentos guardados como borrador':''}</p><SessionMeter blocks={active.blocks}/><Link className="primary" to="/sesion">Continuar sesión <span aria-hidden="true">→</span></Link></section>;
  }
  return <SessionBuilder p={p}/>;
}

function SessionBuilder({p}:{p:Progress}){
  const [duration,setDuration]=useState(60);
  const [blocks,setBlocks]=useState(()=>suggestedBlocks(p,60,today()));
  const [editing,setEditing]=useState<string|null>(null);
  const [custom,setCustom]=useState(false);
  const {change,busy}=useProgress();
  const navigate=useNavigate();
  const total=totalMinutes(blocks);
  const invalid=blocks.length===0||total>240||blocks.some(b=>b.kind!=='warmup'&&b.kind!=='free'&&!b.skillId)||blocks.some(b=>b.kind==='review'&&(!b.skillId||!eligibleReview(p,b.skillId,today())));
  function reset(minutes:number){
    if(custom&&!window.confirm('¿Reemplazar el plan personalizado por uno sugerido?'))return;
    setDuration(minutes);setBlocks(suggestedBlocks(p,minutes,today()));setEditing(null);setCustom(false);
  }
  function edit(id:string,fn:(b:SessionBlock)=>SessionBlock){setCustom(true);setBlocks(xs=>xs.map(b=>b.id===id?fn(b):b));}
  function move(id:string,offset:number){
    setCustom(true);setBlocks(xs=>{const i=xs.findIndex(b=>b.id===id),j=i+offset;if(i<0||j<0||j>=xs.length)return xs;const next=[...xs];[next[i],next[j]]=[next[j]!,next[i]!];return next;});
  }
  async function start(){
    if(await change(x=>startSession(x,blocks,today(),isoNow())))navigate('/sesion');
  }
  return <section className="panel plan-builder">
    <div className="section-row"><h2>Plan de hoy</h2><strong className="duration-total">{total} min</strong></div>
    <label>Tiempo disponible<select aria-label="Duración de entrenamiento" value={duration} onChange={e=>reset(Number(e.target.value))}>{[20,30,45,60,90,120].map(m=><option key={m} value={m}>{m} minutos</option>)}</select></label>
    <SessionMeter blocks={blocks}/>
    <button className="primary" disabled={busy||invalid} onClick={()=>void start()}>Empezar entrenamiento <span aria-hidden="true">→</span></button>
    <div className="plan-list">
      {blocks.map((b,i)=><div className="plan-block" key={b.id}>
        <div className="block-row"><BlockIndicator b={b}/><div className="block-info"><span className="block-kind">{blockLabels[b.kind]}</span><strong>{blockTitle(b)}</strong>{blockExercise(b)&&<small>{blockExercise(b)?.title}</small>}{prereqsPending(p,b)&&<small className="warning-text">Bases pendientes</small>}</div><strong className="block-minutes">{b.minutes} min</strong><button className="icon-action edit-button" aria-label={'Editar bloque '+(i+1)+' · '+blockTitle(b)} aria-expanded={editing===b.id} onClick={()=>setEditing(editing===b.id?null:b.id)}>{editing===b.id?'Cerrar':'Editar'}</button></div>
        {editing===b.id&&<div className="block-editor">
          <label>Tipo<select value={b.kind} onChange={e=>{const kind=e.target.value as BlockKind;edit(b.id,x=>{const id=kind==='warmup'?'ride':kind==='review'?Object.keys(p.mastered).find(id=>eligibleReview(p,id,today())&&skillsById.has(id))??null:x.skillId;return makeBlock(p,kind,x.minutes,id,x.id);});}}>{Object.entries(blockLabels).map(([kind,label])=><option key={kind} value={kind}>{label}</option>)}</select></label>
          <label>Truco<select aria-label={'Truco del bloque '+(i+1)} value={b.skillId??''} onChange={e=>{const id=e.target.value||null;edit(b.id,x=>changeBlockSkill(p,x,id));}}><option value="">Elegir después</option>{blockOptions(p,b).filter(s=>b.kind!=='review'||eligibleReview(p,s.id,today())).map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
          <label>Minutos<input aria-label={'Minutos del bloque '+(i+1)} type="number" min="1" max="240" value={b.minutes} onChange={e=>{const minutes=Math.max(1,Math.min(240,Math.round(Number(e.target.value)||1)));edit(b.id,x=>({...x,minutes}));}}/></label>
          <div className="block-controls"><button disabled={i===0} onClick={()=>move(b.id,-1)} aria-label="Mover arriba">↑</button><button disabled={i===blocks.length-1} onClick={()=>move(b.id,1)} aria-label="Mover abajo">↓</button><button disabled={blocks.length===1} onClick={()=>{setCustom(true);setBlocks(xs=>xs.filter(x=>x.id!==b.id));setEditing(null);}}>Quitar</button></div>
        </div>}
      </div>)}
    </div>
    <button className="subtle add-block" disabled={blocks.length>=24||total>=240} onClick={()=>{const b=makeBlock(p,'free',Math.min(10,240-total));setBlocks(xs=>[...xs,b]);setEditing(b.id);setCustom(true);}}>+ Agregar bloque</button>
    {invalid&&<p className="alert" role="alert">Completa los trucos de progresión y repaso y mantén el total por debajo de 240 minutos. Los repasos ya realizados no se incluyen de nuevo.</p>}
    <p className="muted">El orden y los minutos son orientativos. Puedes cambiar de truco o saltar bloques durante la sesión.</p>
  </section>;
}

export function SessionScreen({p}:{p:Progress}){
  const session=openSession(p);
  const last=[...p.sessions].reverse().find(s=>s.status==='finished');
  const {change,busy}=useProgress();
  if(!session)return last?<><div className="heading"><p className="eyebrow">Sesión terminada</p><h1>¡Buen trabajo!</h1></div><SessionSummary p={p} s={last}/><Link className="primary" to="/">Volver al inicio</Link></>:<><div className="heading"><h1>Tu sesión</h1></div><SessionBuilder p={p}/></>;
  if(session.status==='paused')return <><div className="heading"><h1>Sesión pausada</h1><p>Tu avance y borrador están guardados.</p></div><SessionOutline p={p} s={session}/><button className="primary" disabled={busy} onClick={()=>void change(x=>setSessionStatus(x,session.id,'active'))}>Retomar sesión →</button><Link className="plain-link" to="/">Volver a Hoy</Link></>;
  const block=currentBlock(session);
  if(!block)return <p role="alert">No hay un bloque pendiente.</p>;
  return <SessionRunner key={session.id+':'+block.id} p={p} s={session} b={block}/>;
}

function SessionRunner({p,s,b}:{p:Progress;s:Session;b:SessionBlock}){
  const {change,busy}=useProgress();
  const [note,setNote]=useState(b.draft.note);
  const [saved,setSaved]=useState(false);
  const [editing,setEditing]=useState(false);
  useEffect(()=>{window.scrollTo(0,0);},[]);
  const noteDirty=note!==b.draft.note;
  // Counters are persisted immediately; notes are debounced and also flushed on save or pause.
  useEffect(()=>{
    if(!noteDirty||busy)return;
    const t=setTimeout(()=>void change(x=>setDraftNote(x,s.id,b.id,note)),350);
    return ()=>clearTimeout(t);
  },[noteDirty,busy,note,change,s.id,b.id]);
  const blocker=useBlocker(noteDirty);
  useEffect(()=>{
    if(blocker.state==='blocked'){
      if(window.confirm('La nota todavía no se ha guardado. ¿Salir de todos modos?'))blocker.proceed();
      else blocker.reset();
    }
  },[blocker]);
  useEffect(()=>{
    if(!noteDirty)return;
    const warn=(e:BeforeUnloadEvent)=>e.preventDefault();
    window.addEventListener('beforeunload',warn);
    return ()=>window.removeEventListener('beforeunload',warn);
  },[noteDirty]);
  const exercise=blockExercise(b),skill=b.skillId?skillsById.get(b.skillId):undefined;
  const dirty=draftDirty(b)||note.trim().length>0;
  const clean=b.draft.results.filter(Boolean).length,attempts=b.draft.results.length,review=practiceKind(p,b,today())==='review';
  const recommendation=skill&&b.kind==='learning'&&!p.mastered[skill.id]?nextExercise(skill,p):undefined;
  const stats=counts(p,s.id);
  const blockSeries=p.practices.filter(r=>r.sessionId===s.id&&r.blockId===b.id);
  const blockTotal=blockSeries.reduce((n,r)=>n+r.attempts,0);
  async function save(asFree=false){
    const success=await change(x=>saveSessionSeries(setDraftNote(x,s.id,b.id,note),s.id,b.id,today(),asFree));
    if(success){setNote('');setSaved(true);}
  }
  async function pause(){
    await change(x=>setSessionStatus(setDraftNote(x,s.id,b.id,note),s.id,'paused'));
  }
  async function discard(){
    if(window.confirm('¿Descartar solo los intentos y la nota de esta serie aún no registrada?')){
      if(await change(x=>discardDraft(x,s.id,b.id))){setNote('');setSaved(false);}
    }
  }
  async function finish(status:'done'|'skipped'){
    if(dirty)return;
    await change(x=>closeBlock(x,s.id,b.id,status,isoNow()));
  }
  return <>
    <div className="heading"><div className="section-row"><p className="eyebrow">Bloque {s.blocks.findIndex(x=>x.id===b.id)+1} de {s.blocks.length} · {b.minutes} min previstos</p><button className="compact" disabled={busy} onClick={()=>void pause()}>Pausar</button></div><h1>{blockLabels[b.kind]}</h1><div className="session-progress"><SessionMeter blocks={s.blocks}/><small>{countClosed(s)}/{s.blocks.length} bloques cerrados · {stats.attempts} intentos registrados</small></div></div>
    <section className="panel session-current">
      <div className="section-row"><div><p className="eyebrow" style={{color:blockColors[b.kind]}}>{exercise?.title??'A tu ritmo'}</p><h2>{blockTitle(b)}</h2></div><button className="compact" disabled={busy||dirty} aria-expanded={editing} onClick={()=>setEditing(v=>!v)}>{editing?'Cerrar':'Cambiar'}</button></div>
      {editing&&<div className="block-editor">
        <label>Truco<select aria-label="Cambiar truco" value={b.skillId??''} disabled={busy||dirty} onChange={e=>{const skillId=e.target.value||null;setSaved(false);void change(x=>editCurrent(x,s.id,b.id,{skillId}));}}><option value="">Sin truco específico</option>{blockOptions(p,b).map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        {skill&&b.kind!=='review'&&<label>Ejercicio<select aria-label="Cambiar ejercicio" disabled={busy||dirty} value={b.exerciseId??''} onChange={e=>{const exerciseId=e.target.value;setSaved(false);void change(x=>editCurrent(x,s.id,b.id,{exerciseId}));}}>{skill.exercises.map(e=><option key={e.id} value={e.id}>{e.title}</option>)}</select></label>}
        <label>Minutos previstos<input aria-label="Cambiar minutos" type="number" min="1" max={240-totalMinutes(s.blocks)+b.minutes} disabled={busy||dirty} value={b.minutes} onChange={e=>{const minutes=Math.max(1,Math.min(240-totalMinutes(s.blocks)+b.minutes,Math.round(Number(e.target.value)||1)));void change(x=>editCurrent(x,s.id,b.id,{minutes}));}}/></label>
      </div>}
      {prereqsPending(p,b)&&<p className="alert">Tiene bases pendientes. Practica los fundamentos antes de aumentar la dificultad.</p>}
      {!exercise&&<p>{b.kind==='warmup'?'Rueda, gira, frena y recupera el equilibrio a tu ritmo.':'Elige un truco o patina sin contar intentos.'}</p>}
      {b.kind==='review'&&!review&&<p className="muted">El repaso de hoy ya está registrado o no es elegible. Puedes seguir practicándolo libremente.</p>}
      {skill&&exercise&&<><div className="score session-score"><strong>{clean}<span> / {attempts}</span></strong><small>aciertos en esta serie</small></div><div className="attempt-actions"><button className="miss" disabled={busy} onClick={()=>{setSaved(false);void change(x=>recordAttempt(x,s.id,b.id,false));}}>Falló</button><button className="land" disabled={busy} onClick={()=>{setSaved(false);void change(x=>recordAttempt(x,s.id,b.id,true));}}>Limpio</button></div><div className="section-row"><button className="subtle" disabled={!attempts||busy} onClick={()=>void change(x=>undoAttempt(x,s.id,b.id))}>Deshacer último</button><span className="muted">{busy?'Guardando…':review?'Repaso · mín. 5 intentos':'Borrador guardado'}</span></div>
        <div className="coaching"><h3>Consejo del ejercicio</h3><p className="instruction">{exercise.instruction}</p></div>
        <label>Nota de la serie<textarea value={note} onChange={e=>setNote(e.target.value)} placeholder="¿Qué quieres mejorar?"/></label>
        <button className="primary" disabled={busy||attempts<(review?5:1)} onClick={()=>void save()}>Registrar serie {attempts>0?'· '+attempts+' intentos':''}</button>
        {review&&attempts>0&&attempts<5&&<button disabled={busy} onClick={()=>void save(true)}>Guardar como práctica libre</button>}
        {dirty&&<button className="subtle warning-text" disabled={busy} onClick={()=>void discard()}>Descartar borrador</button>}
        {saved&&<p role="status" className="saved-message">✓ Serie registrada</p>}
        {recommendation&&recommendation.id!==b.exerciseId&&saved&&!dirty&&<button disabled={busy} onClick={()=>{setSaved(false);void change(x=>editCurrent(x,s.id,b.id,{exerciseId:recommendation.id}));}}>Siguiente ejercicio: {recommendation.title} →</button>}
        {b.kind==='review'&&p.reviews[skill.id]?.lastReviewedOn===today()&&<p className="saved-message">Próximo repaso: {p.reviews[skill.id]?.dueOn}.</p>}
        {blockTotal>0&&<p className="muted">{blockSeries.length} {blockSeries.length===1?'serie registrada':'series registradas'} · {blockTotal} intentos en este bloque</p>}
        {canMaster(skill,p)&&!p.mastered[skill.id]&&<button disabled={busy} onClick={()=>void change(x=>({...x,mastered:{...x.mastered,[skill.id]:today()},reviews:{...x.reviews,[skill.id]:initialReview(today())}}))}>Marcar {skill.name} como dominado</button>}
        {skill.videos.length>0&&<a className="plain-link" href={skill.videos[0]!.url} target="_blank" rel="noreferrer">Ver tutorial ↗</a>}
      </>}
      <div className="block-end-actions"><button className="complete-block" disabled={busy||dirty} onClick={()=>void finish('done')}>Completar bloque →</button><button className="subtle" disabled={busy||dirty} onClick={()=>void finish('skipped')}>Saltar bloque</button></div>
      {dirty&&<p className="muted">Registra o descarta la serie antes de avanzar al siguiente bloque. Puedes pausar en cualquier momento.</p>}
    </section>
    <SessionOutline p={p} s={s}/>
    <button disabled={busy||dirty||s.blocks.length>=24||totalMinutes(s.blocks)>=240} onClick={()=>void change(x=>appendBlock(x,s.id,makeBlock(x,'free',Math.min(10,240-totalMinutes(s.blocks)))))}>+ Agregar práctica libre al final</button>
    <button className="subtle warning-text" disabled={busy||dirty} onClick={()=>{if(window.confirm('¿Finalizar la sesión? Los bloques pendientes quedarán como saltados.'))void change(x=>endSession(x,s.id,isoNow()));}}>Finalizar sesión ahora</button>
  </>;
}

function SessionOutline({p,s}:{p:Progress;s:Session}){
  const active=currentBlock(s);
  return <section className="panel"><div className="section-row"><h2>Tu sesión</h2><strong>{totalMinutes(s.blocks)} min previstos</strong></div>{s.blocks.map(b=><div key={b.id} className={'outline-row '+(b.id===active?.id?'current-row':'')}><BlockIndicator b={b}/><div className="block-info"><span className="block-kind">{blockLabels[b.kind]}</span><strong>{blockTitle(b)}</strong><small>{b.status==='done'?'Completado':b.status==='skipped'?'Saltado':b.id===active?.id?'Bloque actual':'Pendiente'}{p.practices.filter(x=>x.sessionId===s.id&&x.blockId===b.id).length?' · '+p.practices.filter(x=>x.sessionId===s.id&&x.blockId===b.id).length+(p.practices.filter(x=>x.sessionId===s.id&&x.blockId===b.id).length===1?' serie':' series'):''}</small></div><strong>{b.minutes} min</strong></div>)}</section>;
}
export function SessionSummary({p,s}:{p:Progress;s:Session}){
  const r=counts(p,s.id),done=s.blocks.filter(b=>b.status==='done').length,skipped=s.blocks.filter(b=>b.status==='skipped').length;
  return <section className="panel"><div className="section-row"><h2>{s.date}</h2><span className="state done">{s.status==='finished'?'Terminada':s.status==='paused'?'Pausada':'En curso'}</span></div><div className="session-stats"><div><strong>{done}/{s.blocks.length}</strong><small>bloques completos</small></div><div><strong>{r.attempts}</strong><small>intentos</small></div><div><strong>{r.attempts?Math.round(100*r.clean/r.attempts)+'%':'—'}</strong><small>aciertos</small></div></div><p className="muted">{completedMinutes(s)} de {totalMinutes(s.blocks)} minutos planificados correspondientes a bloques completados{skipped?' · '+skipped+' saltados':''}. No es una medición del tiempo real.</p></section>;
}
