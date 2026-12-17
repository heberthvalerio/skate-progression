import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { catalog, skillsById } from '../../data/catalog';
import type { Progress } from '../../domain/models';
import { today } from '../../domain/models';
import { arcadeModes, type ArcadeGame, type ArcadeMode, type ArcadeRound } from '../../domain/arcadeModels';
import { arcadeSuggestions, bossCandidates, currentRoundIndex, elapsed, endGame, failedLetters, gameTotals, modeInfo, openGame, personalBest, realGames, recordFreestyle, recordGameAttempt, records, remaining, setGamePaused, skateRules, startGame, skipGameRound, usableSkills, validateConfig, type GameConfig } from '../../domain/arcade';
import { dayLabel } from '../../domain/analytics';
import { nextExercise } from '../../domain/progress';
import { useProgress } from '../../storage/store';

const name=(id:string)=>skillsById.get(id)?.name??id;
const modeOrder:ArcadeMode[]=['skate','time','boss','freestyle','consistency','roulette','streak','bingo','line','comeback','personal','daily'];
const isMode=(v:string|null):v is ArcadeMode=>Boolean(v&&arcadeModes.includes(v as ArcadeMode));
function clock(ms:number){const sec=Math.ceil(ms/1000);return Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0');}
const outcomeLabel:Record<NonNullable<ArcadeGame['outcome']>,string>={won:'¡Desafío superado!',lost:'Fin del juego',completed:'Partida completada',time:'Tiempo terminado',stopped:'Partida finalizada'};
const categories={time:'Tiempo',skill:'Consistencia',challenge:'Desafío'};
export function Arcade({p}:{p:Progress}){
  const [params,setParams]=useSearchParams();
  const active=openGame(p),id=params.get('partida');
  const selected=p.arcadeGames.find(g=>g.id===id&&g.status==='finished');
  const modeRaw=params.get('juego'),mode=isMode(modeRaw)?modeRaw:null;
  const view=params.get('vista');
  const showGame=(gameId:string)=>setParams({partida:gameId},{replace:true});
  const menu=()=>setParams({},{replace:true});
  if(active)return <Play p={p} g={active} key={active.id} onResult={()=>showGame(active.id)}/>;
  if(selected)return <Result p={p} g={selected} onBack={menu} onAgain={()=>setParams({juego:selected.mode,demo:selected.demo?'1':'0'},{replace:true})}/>;
  if(mode)return <Setup p={p} mode={mode} initialDemo={params.get('demo')==='1'} key={mode+'-'+params.get('demo')} onBack={menu} onStart={showGame}/>;
  if(view==='historial')return <ArcadeHistory p={p} back={menu} inspect={showGame}/>;
  const games=realGames(p),totals=games.map(gameTotals);
  const mastered=usableSkills(p,'skate','all').length,suggestions=arcadeSuggestions(p,today());
  return <>
    <div className="heading arcade-heading"><h1>Arcade</h1><p>Juega, practica y supera tus propios récords.</p></div>
    <section className="arcade-hero"><div className="arcade-hero-art" aria-hidden="true">S K A T E</div><div><p className="eyebrow">Desafío destacado</p><h2>Daily Challenge</h2><p>Hasta cinco trucos para hoy. Un nuevo desafío cada día.</p></div><button className="primary" onClick={()=>setParams({juego:'daily'})}>Jugar desafío diario <span>→</span></button></section>
    <div className="arcade-overview"><div className="panel"><strong>{games.length}</strong><small>Partidas reales</small></div><div className="panel"><strong>{Math.max(0,...games.filter(g=>g.mode==='streak').map(g=>gameTotals(g).passed))}</strong><small>Mejor racha</small></div><div className="panel"><strong>{totals.reduce((n,t)=>n+t.clean,0)}</strong><small>Aciertos</small></div></div>
    {!mastered&&<section className="panel arcade-intro"><h2>Empieza con una demostración</h2><p>Aún no tienes trucos dominados incluidos. Puedes simular cualquier juego sin afectar tus estadísticas, o registrar una sesión real de Freestyle con tus habilidades disponibles.</p></section>}
    <div className="section-row"><h2 className="arcade-section-title">Elige un juego</h2><button className="compact" onClick={()=>setParams({vista:'historial'})}>Mis récords →</button></div>
    <div className="arcade-grid">{modeOrder.map(id=>{const m=modeInfo[id],r=records(p,id);return <button key={id} className={'arcade-card tile-'+id} onClick={()=>setParams({juego:id})}><span className="arcade-mark" aria-hidden="true">{m.mark}</span><span className="arcade-card-copy"><small>{categories[m.category]}</small><strong>{m.name}</strong><span>{m.description}</span>{r.games>0&&<small className="tile-record">{r.games} {r.games===1?'partida':'partidas'}</small>}</span><span className="arcade-arrow" aria-hidden="true">›</span></button>})}</div>
    {suggestions.length>0&&<section className="panel"><h2>Trucos para mantener</h2><p className="muted">Por tus resultados recientes en Arcade. No cambia tu dominio ni el calendario de repasos.</p>{suggestions.slice(0,3).map(s=><Link className="skill-row" key={s.id} to={'/entrenar?truco='+s.id}><div><strong>{name(s.id)}</strong><small>{s.clean}/{s.attempts} intentos limpios en juegos</small></div><span>Practicar →</span></Link>)}</section>}
  </>;
}
function Setup({p,mode,initialDemo,onBack,onStart}:{p:Progress;mode:ArcadeMode;initialDemo:boolean;onBack:()=>void;onStart:(id:string)=>void}){
  const {change,busy}=useProgress();
  const [surface,setSurface]=useState<GameConfig['surface']>('flat');
  const [demo,setDemo]=useState(initialDemo||usableSkills(p,mode,'flat').length===0);
  const [excluded,setExcluded]=useState<string[]>([]);
  const [minutes,setMinutes]=useState(5),[count,setCount]=useState(10),[groups,setGroups]=useState(3),[groupSize,setGroupSize]=useState(2);
  const [difficulty,setDifficulty]=useState<ArcadeGame['difficulty']>('normal'),[target,setTarget]=useState<string|null>(null),[bossTarget,setBossTarget]=useState<string|null>(null);
  const options=usableSkills(p,mode,surface,demo),pool=options.filter(s=>!excluded.includes(s.id)).map(s=>s.id);
  const bosses=bossCandidates(p,surface,demo);
  const skillId=target&&pool.includes(target)?target:pool[0]??null,bossId=bossTarget&&bosses.some(s=>s.id===bossTarget)?bossTarget:bosses[0]?.id??null;
  const config:GameConfig={mode,demo,pool,minutes,count,groups,groupSize,difficulty,skillId,bossId,surface};
  let issue='';try{validateConfig(p,config);}catch(e){issue=e instanceof Error?e.message:'No se puede iniciar';}
  const info=modeInfo[mode],rule=skateRules[difficulty];
  const total=mode==='skate'?(difficulty==='survival'?null:rule.count):mode==='boss'?groups*groupSize:mode==='bingo'?9:mode==='time'||mode==='roulette'?count:mode==='daily'?Math.min(5,pool.length):null;
  async function start(){const id=crypto.randomUUID();if(await change(x=>startGame(x,config,today(),Date.now(),id)))onStart(id);}
  return <>
    <button className="subtle back-arcade" onClick={onBack}>← Arcade</button>
    <div className="arcade-setup-head"><span className={'arcade-mark tile-'+mode} aria-hidden="true">{info.mark}</span><div className="heading"><h1>{info.name}</h1><p>{info.description}</p></div></div>
    <section className="panel arcade-settings"><h2>Configurar partida</h2>
      <label className="check demo-toggle"><input type="checkbox" checked={demo} onChange={e=>{setDemo(e.target.checked);setExcluded([]);}}/> Modo demostración</label>
      {demo?<p className="demo-note">Simulación con trucos de ejemplo. No practiques por obligación: los resultados de demostración no cuentan para tus récords ni progreso.</p>:<p className="muted">{mode==='freestyle'?'Trucos dominados y ejercicios disponibles.':'Solo trucos dominados que no has omitido.'}</p>}
      <label>Lugar<select aria-label="Lugar para jugar" value={surface} onChange={e=>{setSurface(e.target.value as GameConfig['surface']);setExcluded([]);}}><option value="flat">Suelo plano · sin grinds ni slides</option><option value="all">Skatepark · todas las familias</option></select></label>
      {(mode==='time'||mode==='freestyle')&&<label>Duración<select aria-label="Duración del juego" value={minutes} onChange={e=>setMinutes(+e.target.value)}>{[1,3,5,10,15,20,30].map(n=><option value={n} key={n}>{n} {n===1?'minuto':'minutos'}</option>)}</select></label>}
      {(mode==='time'||mode==='roulette'||mode==='comeback')&&<label>Trucos<select aria-label="Cantidad de trucos" value={count} onChange={e=>setCount(+e.target.value)}>{[3,5,10,15,20].map(n=><option value={n} key={n}>{n} trucos</option>)}</select></label>}
      {mode==='skate'&&<><label>Dificultad<select aria-label="Dificultad" value={difficulty} onChange={e=>setDifficulty(e.target.value as ArcadeGame['difficulty'])}><option value="easy">Fácil · 5 trucos / 3 intentos</option><option value="normal">Normal · 10 trucos / 2 intentos</option><option value="hard">Difícil · 15 trucos / 1 intento</option><option value="survival">Supervivencia · hasta 5 letras</option></select></label><p className="muted">Una letra por cada ronda fallida; no por cada intento. Pierdes con S.K.A.T.E. completo. Saltar un truco no cuesta letra.</p></>}
      {mode==='boss'&&<><div className="arcade-settings-grid"><label>Grupos<select aria-label="Cantidad de grupos" value={groups} onChange={e=>setGroups(+e.target.value)}>{[1,2,3,4,5].map(n=><option value={n} key={n}>{n}</option>)}</select></label><label>Trucos por grupo<select aria-label="Trucos por grupo" value={groupSize} onChange={e=>setGroupSize(+e.target.value)}>{[1,2,3,4,5].map(n=><option key={n} value={n}>{n}</option>)}</select></label></div><label>Reto final<select aria-label="Reto final" value={bossId??''} onChange={e=>setBossTarget(e.target.value)}>{!bosses.length&&<option value="">No hay retos disponibles</option>}{bosses.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>{bossId&&<p className="muted">Última ronda: {nextExercise(skillsById.get(bossId)!,p).title}. Puedes saltarla si no te sientes cómodo.</p>}</>}
      {(mode==='consistency'||mode==='personal')&&<label>Truco del desafío<select aria-label="Truco del desafío" value={skillId??''} onChange={e=>setTarget(e.target.value)}>{!pool.length&&<option value="">Sin trucos</option>}{pool.map(id=><option key={id} value={id}>{name(id)}</option>)}</select></label>}
      {mode==='personal'&&skillId&&<p className="muted">Récord anterior: {demo?'Modo demostración':personalBest(p,skillId)===null?'Sin récord todavía':personalBest(p,skillId)+'/10'}. Se comparan partidas completas de ese mismo truco.</p>}
      {mode==='line'&&<p className="muted">3 trucos distintos, 3 oportunidades de completar la línea entera. No se asignan fallos a trucos individuales.</p>}
      {mode==='bingo'&&<p className="muted">Elige cualquier casilla. Tienes dos intentos por casilla y ganas con una fila, columna o diagonal completa.</p>}
      {mode==='daily'&&<p className="muted">Selección estable para hoy con el grupo de trucos elegido. Cambia de un día a otro.</p>}
      <details className="pool-picker"><summary>{pool.length} trucos elegibles · personalizar</summary><div className="pool-actions"><button className="compact" onClick={()=>setExcluded([])}>Todos</button><button className="compact" onClick={()=>setExcluded(options.map(s=>s.id))}>Ninguno</button></div>{options.map(s=><label className="check pool-option" key={s.id}><input type="checkbox" checked={pool.includes(s.id)} onChange={e=>setExcluded(x=>e.target.checked?x.filter(id=>id!==s.id):[...x,s.id])}/>{s.name}</label>)}</details>
      {total!==null&&total>pool.length&&pool.length>0&&<p className="muted">Se repetirán algunos trucos para completar la cantidad seleccionada, sin repetir hasta agotar el grupo.</p>}
      {issue&&<p className="alert" role="status">{issue}. {demo?'Ajusta la selección.':'Puedes activar el modo demostración para probarlo.'}</p>}
      <button className="primary" disabled={busy||Boolean(issue)} onClick={()=>void start()}>{demo?'Iniciar demostración':'Empezar partida'} <span>→</span></button>
      <p className="muted">Calienta primero. El tiempo y los puntos son opcionales: pausa o salta cualquier truco cuando lo necesites.</p>
    </section>
  </>;
}
function Letters({g}:{g:ArcadeGame}){
  const n=failedLetters(g);return <div className="skate-letters" aria-label={n+' de 5 letras'}>{['S','K','A','T','E'].map((l,i)=><span key={l} className={i<n?'letter-lost':''}>{l}</span>)}</div>;
}
function Play({p,g,onResult}:{p:Progress;g:ArcadeGame;onResult:()=>void}){
  const {change,busy}=useProgress(),[now,setNow]=useState(Date.now()),[cell,setCell]=useState<number|null>(null);
  const expiredHandled=useRef(false);
  const [freestyleId,setFreestyleId]=useState(g.pool[0]!),[rating,setRating]=useState(3),[landed,setLanded]=useState(true);
  const totals=gameTotals(g),paused=g.status==='paused',timed=g.durationMs>0,ms=timed?remaining(g,now):0;
  const i=g.mode==='bingo'&&cell!==null&&g.rounds[cell]?.status==='pending'?cell:currentRoundIndex(g),r=g.rounds[i];
  const info=modeInfo[g.mode],disabled=busy||paused||timed&&ms===0;
  useEffect(()=>{if(paused||!timed)return;const timer=window.setInterval(()=>setNow(Date.now()),200);return()=>window.clearInterval(timer);},[paused,timed]);
  useEffect(()=>{if(timed&&!paused&&ms===0&&!busy&&!expiredHandled.current){expiredHandled.current=true;void change(x=>endGame(x,g.id,Date.now())).then(ok=>{if(ok)onResult();});}},[timed,paused,ms,busy,g.id,change,onResult]);
  async function mutate(fn:(x:Progress)=>Progress){
    if(await change(fn)){setNow(Date.now());const current=useProgress.getState().progress?.arcadeGames.find(x=>x.id===g.id);if(current?.status==='finished')onResult();}
  }
  function attempt(clean:boolean){void mutate(x=>recordGameAttempt(x,g.id,i,clean,Date.now()));}
  function skip(){void mutate(x=>skipGameRound(x,g.id,i,Date.now()));}
  const freeSkill=skillsById.get(freestyleId);
  return <>
    <div className="heading arcade-live-head"><div className="section-row"><div><p className="eyebrow">{g.demo?'Demostración · sin récords':'Partida activa'}</p><h1>{info.name}</h1></div><button className="compact" disabled={busy} onClick={()=>void mutate(x=>setGamePaused(x,g.id,!paused,Date.now()))}>{paused?'Retomar':'Pausar'}</button></div></div>
    {g.mode==='skate'&&<Letters g={g}/>}
    {timed&&<div className="arcade-timer"><small>{paused?'Pausado':'Tiempo restante'}</small><strong>{clock(ms)}</strong><div className="timer-track"><div style={{width:100*ms/g.durationMs+'%'}}/></div></div>}
    <section className="panel arcade-scoreboard"><div><strong>{totals.passed}</strong><small>{g.mode==='line'?'Líneas limpias':'Rondas completas'}</small></div><div><strong>{totals.clean}/{totals.attempts}</strong><small>Intentos limpios</small></div><div><strong>{g.mode==='skate'?5-failedLetters(g):g.mode==='streak'?totals.bestStreak:totals.failed}</strong><small>{g.mode==='skate'?'Letras restantes':g.mode==='streak'?'Racha actual':'Rondas fallidas'}</small></div></section>
    {paused&&<section className="panel"><h2>Partida pausada</h2><p>Tu progreso está guardado. Retoma cuando estés listo.</p></section>}
    {g.mode==='bingo'&&<section className="panel bingo-panel"><h2>Tablero de Bingo</h2><div className="bingo-grid">{g.rounds.map((r,j)=><button key={j} className={'bingo-cell bingo-'+r.status+(j===i?' bingo-selected':'')} disabled={disabled||r.status!=='pending'} onClick={()=>setCell(j)} aria-pressed={j===i}><span>{r.status==='passed'?'✓':r.status==='failed'?'×':r.status==='skipped'?'–':j+1}</span>{name(r.skillIds[0]!)}</button>)}</div><p className="muted">Selecciona una casilla pendiente para practicarla.</p></section>}
    {g.mode==='freestyle'?<section className="panel freestyle-panel"><h2>Tu próximo intento</h2><label>Truco<select value={freestyleId} aria-label="Truco libre" disabled={disabled} onChange={e=>setFreestyleId(e.target.value)}>{g.pool.map(id=><option key={id} value={id}>{name(id)}</option>)}</select></label>{freeSkill&&!p.mastered[freeSkill.id]&&!g.demo&&<p className="muted">Ejercicio recomendado: {nextExercise(freeSkill,p).title}. Practica a tu nivel.</p>}
      <label>Resultado</label><div className="attempt-actions"><button disabled={disabled} className={landed?'miss':'selected-outcome'} aria-pressed={!landed} onClick={()=>setLanded(false)}>Falló</button><button disabled={disabled} className={landed?'land':'miss'} aria-pressed={landed} onClick={()=>setLanded(true)}>Limpio</button></div>
      <label>Calidad de ejecución</label><div className="rating-picker">{[1,2,3,4,5].map(n=><button key={n} disabled={disabled} aria-pressed={n===rating} aria-label={'Calificación '+n+' de 5'} onClick={()=>setRating(n)}>{n}</button>)}</div><p className="muted">{rating===1?'Muy difícil':rating===2?'Irregular':rating===3?'Aceptable':rating===4?'Buena':'Excelente'}</p><button className="primary" disabled={disabled} onClick={()=>void mutate(x=>recordFreestyle(x,g.id,freestyleId,landed,rating,Date.now()))}>Registrar intento →</button>
      {g.rounds.length>0&&<details><summary>Intentos registrados ({g.rounds.length})</summary>{[...g.rounds].reverse().slice(0,15).map((r,j)=><div className="skill-row" key={j}><div><strong>{name(r.skillIds[0]!)}</strong><small>{r.results[0]?'Limpio':'Falló'}</small></div><strong>{r.rating}/5</strong></div>)}</details>}
    </section>:r&&<section className={'panel arcade-round '+(g.mode==='boss'&&r.exerciseId?'boss-round':'')}>
      <div className="section-row"><p className="eyebrow">{g.mode==='boss'?(r.exerciseId?'Reto final':'Grupo '+r.group):g.mode==='line'?'Secuencia completa':g.mode==='bingo'?'Casilla '+(i+1):'Ronda '+(i+1)+(g.endless?'':' de '+g.rounds.length)}</p><span className="arcade-attempt-tag">{r.limit-r.results.length} {r.limit-r.results.length===1?'intento':'intentos'}</span></div>
      {r.skillIds.length>1?<div className="line-sequence">{r.skillIds.map((id,j)=><div key={j}><span>{j+1}</span><strong>{name(id)}</strong></div>)}</div>:<h2>{name(r.skillIds[0]!)}</h2>}
      {r.exerciseId&&<div className="coaching"><h3>{skillsById.get(r.skillIds[0]!)?.exercises.find(e=>e.id===r.exerciseId)?.title}</h3><p>{skillsById.get(r.skillIds[0]!)?.exercises.find(e=>e.id===r.exerciseId)?.instruction}</p></div>}
      {g.mode==='personal'&&<p className="muted">Récord previo: {g.demo?'—':personalBest(p,r.skillIds[0]!,g.id)===null?'Sin marca':personalBest(p,r.skillIds[0]!,g.id)+'/10'}.</p>}
      <div className="round-pips" aria-label={r.results.filter(Boolean).length+' aciertos de '+r.results.length+' intentos'}>{Array.from({length:r.limit},(_,j)=><span key={j} className={r.results[j]===true?'pip-clean':r.results[j]===false?'pip-fail':''}>{r.results[j]===true?'✓':r.results[j]===false?'×':'·'}</span>)}</div>
      {(r.target>1)&&<p className="muted">{r.results.filter(Boolean).length}/{r.target} aciertos objetivo</p>}
      <div className="attempt-actions"><button className="miss" disabled={disabled} onClick={()=>attempt(false)}>Falló</button><button className="land" disabled={disabled} onClick={()=>attempt(true)}>{g.mode==='line'?'Línea limpia':'Limpio'}</button></div>
      <button className="subtle" disabled={disabled} onClick={skip}>Saltar {g.mode==='line'?'línea':'truco'}</button>
    </section>}
    {g.mode!=='freestyle'&&g.mode!=='bingo'&&<details className="panel arcade-rounds"><summary>Ver recorrido de partida</summary>{g.rounds.map((r,j)=><div key={j} className={'skill-row '+(j===i?'current-row':'')}><div><strong>{r.skillIds.map(name).join(' → ')}</strong><small>{r.exerciseId?'Reto de aprendizaje · ':''}{r.results.filter(Boolean).length}/{r.results.length} intentos registrados</small></div><span className="state">{r.status==='passed'?'✓ Completado':r.status==='failed'?'Falló':r.status==='skipped'?'Saltado':j===i?'Ahora':'Pendiente'}</span></div>)}</details>}
    <button className="subtle warning-text" disabled={busy} onClick={()=>{if(window.confirm('¿Finalizar la partida y conservar los resultados registrados?'))void mutate(x=>endGame(x,g.id,Date.now()));}}>Finalizar partida</button>
    <p className="muted arcade-footnote">{g.demo?'Simulación: no modifica tu progreso ni récords.':'Los resultados se guardan con cada intento. No modifican el dominio ni programan repasos.'}{timed&&!paused?' El temporizador continúa al salir de la pantalla; puedes pausarlo.':''}</p>
  </>;
}
function Result({p,g,onBack,onAgain}:{p:Progress;g:ArcadeGame;onBack:()=>void;onAgain:()=>void}){
  const t=gameTotals(g),info=modeInfo[g.mode],prior=g.mode==='personal'&&g.rounds[0]?personalBest(p,g.rounds[0].skillIds[0]!,g.id):null;
  const record=!g.demo&&g.mode==='personal'&&g.rounds[0]?.results.length===10&&(prior===null||t.clean>prior);
  return <>
    <div className="heading"><p className="eyebrow">{info.name}{g.demo?' · Demostración':''}</p><h1>{outcomeLabel[g.outcome!]}</h1></div>
    {g.mode==='skate'&&<Letters g={g}/>}
    {record&&<section className="arcade-hero record-hero"><p>★ Nuevo récord personal</p><h2>{t.clean}/10</h2><p>{prior===null?'Tu primera marca':'Marca anterior: '+prior+'/10'}</p></section>}
    <section className="panel"><h2>Resultados</h2><div className="analytics-metrics"><div><strong>{t.clean}/{t.attempts}</strong><small>Intentos limpios</small></div><div><strong>{t.attempts?Math.round(100*t.clean/t.attempts)+'%':'—'}</strong><small>Aciertos</small></div><div><strong>{t.passed}</strong><small>Rondas superadas</small></div><div><strong>{g.mode==='freestyle'?(t.rating===null?'—':t.rating.toFixed(1)+'/5'):clock(elapsed(g,Date.now()))}</strong><small>{g.mode==='freestyle'?'Calidad media':'Tiempo activo'}</small></div></div>
      {g.mode==='streak'&&<p>Mejor racha de esta partida: <strong>{t.bestStreak}</strong></p>}
      {g.mode==='skate'&&<p>{t.failed} letras · {t.skipped} rondas sin completar.</p>}
      <p className="muted">{g.demo?'Esta demostración no cuenta en tus récords reales.':'Partida guardada en el historial de Arcade. No se ha modificado el dominio de ningún truco.'}</p>
    </section>
    <section className="panel"><h2>Detalle de la partida</h2>{g.rounds.map((r,i)=><div className="skill-row" key={i}><div><strong>{r.skillIds.map(name).join(' → ')}</strong><small>{r.status==='passed'?'Completado':r.status==='failed'?'Falló':r.status==='skipped'?'Saltado o no completado':'Pendiente'}{r.rating!==null?' · '+r.rating+'/5':''}</small></div><strong>{r.results.filter(Boolean).length}/{r.results.length}</strong></div>)}{!g.rounds.length&&<p>No se registraron intentos.</p>}</section>
    <button className="primary" onClick={onAgain}>Jugar otra vez →</button><button onClick={onBack}>Volver a Arcade</button>
  </>;
}
function ArcadeHistory({p,back,inspect}:{p:Progress;back:()=>void;inspect:(id:string)=>void}){
  const [filter,setFilter]=useState<ArcadeMode|'all'>('all'),[showDemo,setShowDemo]=useState(false);
  const history=[...p.arcadeGames].reverse().filter(g=>g.status==='finished'&&(showDemo||!g.demo)&&(filter==='all'||g.mode===filter));
  return <>
    <button className="subtle back-arcade" onClick={back}>← Arcade</button><div className="heading"><h1>Mis récords</h1></div>
    <section className="panel"><h2>Por juego</h2>{modeOrder.map(id=>{const r=records(p,id);return <div className="skill-row" key={id}><div><strong>{modeInfo[id].name}</strong><small>{r.games} {r.games===1?'partida':'partidas'}{r.wins?' · '+r.wins+' victorias':''}</small></div><strong>{id==='streak'?r.streak+' racha':id==='personal'?'Por truco':r.best+' rondas'}</strong></div>})}{catalog.filter(s=>personalBest(p,s.id)!==null).map(s=><div key={s.id} className="skill-row"><div><strong>{s.name}</strong><small>Personal Best · 10 intentos</small></div><strong>{personalBest(p,s.id)}/10</strong></div>)}<p className="muted">Récords por modo, sin mezclar las demostraciones. Personal Best compara las diez repeticiones del mismo truco.</p></section>
    <section className="panel"><h2>Partidas</h2><label>Juego<select value={filter} onChange={e=>setFilter(e.target.value as ArcadeMode|'all')}><option value="all">Todos</option>{modeOrder.map(id=><option key={id} value={id}>{modeInfo[id].name}</option>)}</select></label><label className="check"><input type="checkbox" checked={showDemo} onChange={e=>setShowDemo(e.target.checked)}/> Mostrar demostraciones</label>{!history.length?<p className="muted">Todavía no hay partidas guardadas.</p>:history.map(g=>{const t=gameTotals(g);return <button className="arcade-history-row" key={g.id} onClick={()=>inspect(g.id)}><span><strong>{modeInfo[g.mode].name}</strong><small>{dayLabel(g.date,{day:'numeric',month:'short',year:'numeric'})} · {g.demo?'Demostración':outcomeLabel[g.outcome!]}</small></span><strong>{t.clean}/{t.attempts} ›</strong></button>})}</section>
  </>;
}
