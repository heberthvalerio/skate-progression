import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { catalog, families, skillsById } from '../../data/catalog';
import { calendarDate, progressSchema, today, type Practice, type Progress } from '../../domain/models';
import { migrateLegacy } from '../../domain/progress';
import { activityIndex, allReviews, calendarCells, dailyTotals, dayLabel, isActiveDay, monthStart, practiceDays, practiceFilter, practiceTotals, recentSeries, shiftMonth, type DayActivity, type Period, type ReviewDue, type Totals } from '../../domain/analytics';
import { addDays } from '../../domain/retention';
import { useProgress } from '../../storage/store';
import { SessionSummary } from '../SessionExperience';

const skillName=(id:string)=>skillsById.get(id)?.name??id;
const kindLabels:Record<Practice['kind'],string>={learning:'Aprendizaje',review:'Repaso',free:'Práctica libre',legacy:'V5'};
const percentage=(rate:number|null)=>rate===null?'—':Math.round(rate*100)+'%';
type View='calendario'|'estadisticas'|'historial';
const views:ReadonlyArray<[View,string]>=[['calendario','Calendario'],['estadisticas','Estadísticas'],['historial','Historial']];
function validDate(raw:string|null,fallback:string){return raw&&calendarDate.safeParse(raw).success?raw:fallback;}
function numberLabel(n:number,singular:string,plural:string){return n+' '+(n===1?singular:plural);}
function SeriesRow({r,showDate=true}:{r:Practice;showDate?:boolean}){
  const skill=skillsById.get(r.skillId),exercise=skill?.exercises.find(e=>e.id===r.exerciseId);
  return <div className="history-series"><div><strong>{skill?<Link to={'/truco/'+r.skillId}>{skill.name}</Link>:r.skillId}</strong><small>{showDate?dayLabel(r.date,{day:'numeric',month:'short',year:'numeric'})+' · ':''}{kindLabels[r.kind]}{exercise?' · '+exercise.title:''}</small>{r.note&&<p>{r.note}</p>}</div><div className="series-result"><strong>{r.clean}/{r.attempts}</strong><small>{percentage(r.clean/r.attempts)}</small></div></div>;
}
function Metrics({totals}:{totals:Totals}){
  return <div className="analytics-metrics"><div><strong>{percentage(totals.rate)}</strong><small>Aciertos</small></div><div><strong>{totals.clean}/{totals.attempts}</strong><small>Intentos limpios</small></div><div><strong>{totals.series}</strong><small>Series</small></div><div><strong>{totals.days}</strong><small>Días con series</small></div></div>;
}
function DueRow({item,date}:{item:ReviewDue;date:string}){
  const {skillId,review}=item,overdue=review.dueOn<date;
  return <div className="due-row"><div><Link className="skill-title" to={'/truco/'+skillId}>{skillName(skillId)}</Link><small>{overdue?'Vencido · ':''}{dayLabel(review.dueOn,{day:'numeric',month:'short',year:'numeric'})} · {review.lastRate===null?'Primer repaso':'Último: '+percentage(review.lastRate)}</small></div>{review.dueOn<=date?<Link className="review-action" to={'/entrenar?truco='+skillId+'&modo=repaso'}>Repasar →</Link>:<span className="state">Programado</span>}</div>;
}
export function ProgressDashboard({p}:{p:Progress}){
  const [params,setParams]=useSearchParams();
  const raw=params.get('vista'),view=views.some(([id])=>id===raw)?raw as View:'calendario';
  const now=today(),index=useMemo(()=>activityIndex(p),[p]),reviews=useMemo(()=>allReviews(p),[p]);
  const selected=validDate(params.get('fecha'),now),month=monthStart(selected);
  const skillParam=params.get('truco'),skillId=skillParam&&(
    skillsById.has(skillParam)||p.practices.some(r=>r.skillId===skillParam))?skillParam:null;
  const rawPeriod=params.get('periodo'),period:Period=rawPeriod==='7'||rawPeriod==='90'||rawPeriod==='all'?rawPeriod:'30';
  const exerciseParam=params.get('ejercicio'),exerciseId=skillId&&exerciseParam&&skillsById.get(skillId)?.exercises.some(e=>e.id===exerciseParam)?exerciseParam:null;
  function patch(values:Record<string,string|null>){
    const next=new URLSearchParams(params);
    Object.entries(values).forEach(([k,v])=>v===null?next.delete(k):next.set(k,v));setParams(next,{replace:true});
  }
  function chooseDate(date:string){patch({vista:'calendario',fecha:date});}
  function selectMonth(offset:number){const target=shiftMonth(month,offset);chooseDate(target===monthStart(now)?now:target);}
  const practiced=practiceDays(index,month,addDays(shiftMonth(month,1),-1));
  const due=reviews.filter(r=>r.review.dueOn<=now);
  return <>
    <div className="heading"><h1>Tu progreso</h1></div>
    <div className="stats progress-overview"><div className="panel"><strong>{Object.keys(p.mastered).length}</strong><small>Trucos dominados</small></div><div className="panel"><strong>{practiceDays(index,'0001-01-01',now)}</strong><small>Días de práctica</small></div></div>
    <div className="explore-tabs progress-tabs" aria-label="Vista de progreso">{views.map(([id,label])=><button key={id} aria-pressed={view===id} onClick={()=>patch({vista:id})}>{label}</button>)}</div>
    {view==='calendario'&&<>
      <section className="panel calendar-panel">
        <div className="calendar-header"><button className="calendar-nav" aria-label="Mes anterior" onClick={()=>selectMonth(-1)}>‹</button><h2>{dayLabel(month,{month:'long',year:'numeric'})}</h2><button className="calendar-nav" aria-label="Mes siguiente" onClick={()=>selectMonth(1)}>›</button></div>
        <div className="section-row calendar-month-meta"><span>{numberLabel(practiced,'día de práctica','días de práctica')}</span><button className="compact" onClick={()=>chooseDate(now)}>Hoy</button></div>
        <div className="calendar-weekdays" aria-hidden="true">{['L','M','X','J','V','S','D'].map((d,i)=><span key={i}>{d}</span>)}</div>
        <div className="calendar-grid" aria-label="Días del mes">{calendarCells(month).map(date=>{
          const entry=index.get(date),active=isActiveDay(entry),mastered=entry?.mastered.length??0,dueCount=date===now?due.length:entry?.reviews.length??0,session=Boolean(entry?.sessions.length);
          const parts=[active?'Práctica':null,mastered?numberLabel(mastered,'truco dominado','trucos dominados'):null,dueCount?numberLabel(dueCount,'repaso pendiente','repasos pendientes'):null,session&&!active?'Sesión registrada':null].filter(Boolean);
          return <button key={date} aria-label={dayLabel(date,{weekday:'long',day:'numeric',month:'long',year:'numeric'})+(parts.length?' · '+parts.join(' · '):'')} aria-pressed={selected===date} aria-current={now===date?'date':undefined} className={'calendar-day'+(monthStart(date)!==month?' outside':'')+(now===date?' today-day':'')+(active?' has-practice':'')} onClick={()=>chooseDate(date)}>
            <span>{Number(date.slice(-2))}</span><span className="calendar-marks" aria-hidden="true">{active&&<i className="mark practice-mark"/>}{mastered>0&&<i className="mark mastery-mark"/>}{dueCount>0&&<i className="mark review-mark"/>}{session&&!active&&<i className="mark session-mark"/>}</span>
          </button>;
        })}</div>
        <div className="calendar-legend"><span><i className="mark practice-mark"/> Práctica</span><span><i className="mark mastery-mark"/> Dominado</span><span><i className="mark review-mark"/> Repaso pendiente</span><span><i className="mark session-mark"/> Sesión sin práctica registrada</span></div>
      </section>
      <DayDetails p={p} entry={index.get(selected)} date={selected} now={now} due={selected===now?due:index.get(selected)?.reviews??[]}/>
      <section className="panel upcoming"><div className="section-row"><h2>Próximos repasos</h2>{due.length>0&&<button className="compact" onClick={()=>{chooseDate(now);document.querySelector('.day-details')?.scrollIntoView({behavior:'smooth',block:'start'});}}>{due.length} {due.length===1?'pendiente':'pendientes'} hoy</button>}</div>
        {reviews.filter(r=>r.review.dueOn>now).slice(0,5).map(r=><div className="due-row" key={r.skillId}><div><Link className="skill-title" to={'/truco/'+r.skillId}>{skillName(r.skillId)}</Link><small>Intervalo: {r.review.intervalDays} {r.review.intervalDays===1?'día':'días'}</small></div><button className="compact" onClick={()=>{chooseDate(r.review.dueOn);document.querySelector('.day-details')?.scrollIntoView({behavior:'smooth',block:'start'});}}>{dayLabel(r.review.dueOn,{day:'numeric',month:'short'})}</button></div>)}
        {!reviews.some(r=>r.review.dueOn>now)&&<p className="muted">{reviews.length?'No hay repasos futuros programados. Completa los pendientes para actualizar el calendario.':'Al marcar un truco como dominado aparecerá su próximo repaso aquí.'}</p>}
        <p className="muted">Las fechas se ajustan al registrar un repaso. El calendario muestra el vencimiento vigente, no fechas históricas reconstruidas.</p>
      </section>
      <button onClick={()=>patch({vista:'historial'})}>Ver historial completo →</button>
    </>}
    {view==='estadisticas'&&<Statistics p={p} now={now} skillId={skillId} exerciseId={exerciseId} period={period} onSkill={id=>patch({truco:id,ejercicio:null})} onExercise={id=>patch({ejercicio:id})} onPeriod={id=>patch({periodo:id})}/>}
    {view==='historial'&&<History p={p} onDate={chooseDate}/>}
  </>;
}

function DayDetails({p,entry,date,now,due}:{p:Progress;entry:DayActivity|undefined;date:string;now:string;due:ReviewDue[]}){
  const rows=entry?.practices??[],sessions=entry?.sessions??[],mastered=entry?.mastered??[];
  const future=date>now;
  return <section className="panel day-details" aria-label="Actividad del día">
    <div className="section-row"><h2>{date===now?'Hoy · ':''}{dayLabel(date,{day:'numeric',month:'long'})}</h2>{date===now&&<Link className="plain-link" to="/">Entrenar →</Link>}</div>
    {mastered.length>0&&<div className="milestone-list"><h3>Trucos dominados</h3>{mastered.map(id=><Link key={id} to={'/truco/'+id}>✓ {skillName(id)} <span>Dominado</span></Link>)}</div>}
    {due.length>0&&<div className="day-reviews"><h3>{future?'Repasos programados':date===now?'Repasos pendientes':'Repasos aún pendientes de esta fecha'}</h3>{due.map(r=><DueRow item={r} date={now} key={r.skillId}/>)}</div>}
    {rows.length>0&&<div><h3>Series registradas</h3><div className="day-total"><strong>{percentage(practiceTotals(rows).rate)}</strong><span>{numberLabel(rows.length,'serie','series')} · {numberLabel(practiceTotals(rows).attempts,'intento','intentos')}</span></div>{rows.map(r=><SeriesRow key={r.id} r={r} showDate={false}/>)}</div>}
    {sessions.length>0&&<div className="day-sessions"><h3>Sesiones iniciadas en esta fecha</h3>{sessions.map(s=><SessionSummary key={s.id} p={p} s={s}/>)}</div>}
    {!rows.length&&!sessions.length&&!mastered.length&&!due.length&&<p className="muted">{future?'No hay repasos previstos para esta fecha.':'No hay actividad registrada para este día.'}</p>}
  </section>;
}

function Statistics({p,now,skillId,exerciseId,period,onSkill,onExercise,onPeriod}:{p:Progress;now:string;skillId:string|null;exerciseId:string|null;period:Period;onSkill:(id:string|null)=>void;onExercise:(id:string|null)=>void;onPeriod:(id:Period)=>void}){
  const skill=skillId?skillsById.get(skillId):undefined,rows=useMemo(()=>practiceFilter(p.practices,period,now,skillId,exerciseId),[p.practices,period,now,skillId,exerciseId]);
  const totals=practiceTotals(rows),days=dailyTotals(rows),recent=days.slice(-12);
  const review=skillId?allReviews(p).find(r=>r.skillId===skillId):undefined;
  const practicedSkills=[...new Set(rows.map(r=>r.skillId))].map(id=>({id,...practiceTotals(rows.filter(r=>r.skillId===id))})).sort((a,b)=>b.attempts-a.attempts||a.id.localeCompare(b.id));
  const unknown=[...new Set(p.practices.map(r=>r.skillId))].filter(id=>!skillsById.has(id));
  return <>
    <section className="panel stats-filter"><label>Truco<select aria-label="Truco de estadísticas" value={skillId??''} onChange={e=>onSkill(e.target.value||null)}><option value="">Todos los trucos</option>{Object.entries(families).map(([id,label])=><optgroup key={id} label={label}>{catalog.filter(s=>s.family===id).map(s=><option value={s.id} key={s.id}>{s.name}</option>)}</optgroup>)}{unknown.map(id=><option value={id} key={id}>{id}</option>)}</select></label>
      {skill&&<label>Ejercicio<select aria-label="Ejercicio de estadísticas" value={exerciseId??''} onChange={e=>onExercise(e.target.value||null)}><option value="">Todos los ejercicios</option>{skill.exercises.map(e=><option value={e.id} key={e.id}>{e.title}</option>)}</select></label>}
      <div className="period-picker" aria-label="Período de estadísticas">{([['7','7 días'],['30','30 días'],['90','90 días'],['all','Todo']] as const).map(([id,label])=><button key={id} aria-pressed={period===id} onClick={()=>onPeriod(id)}>{label}</button>)}</div>
    </section>
    {skillId&&p.mastered[skillId]&&<section className="panel skill-review-summary"><div className="section-row"><h2>{skillName(skillId)}</h2><span className="state done">✓ Dominado</span></div><p>Desde el {dayLabel(p.mastered[skillId]!)}</p>{review?<><p>Próximo repaso: <strong>{dayLabel(review.review.dueOn)}{review.review.dueOn<now?' · vencido':''}</strong></p>{review.review.dueOn<=now&&<Link className="primary" to={'/entrenar?truco='+skillId+'&modo=repaso'}>Repasar ahora →</Link>}</>:p.skipped.includes(skillId)?<p className="muted">Repasos suspendidos porque el truco está omitido.</p>:null}<Link className="plain-link" to={'/truco/'+skillId}>Ver ejercicios y videos →</Link></section>}
    <section className="panel"><h2>{skillId&&!p.mastered[skillId]?skillName(skillId):'Resumen de práctica'}</h2><Metrics totals={totals}/><p className="muted">Aciertos = intentos limpios ÷ intentos registrados. Los ejercicios de distintas dificultades pueden tener resultados diferentes.</p></section>
    <section className="panel trend-panel"><h2>Evolución de aciertos</h2>{recent.length?<><p className="muted">{numberLabel(recent.length,'día','días')} con series{days.length>recent.length?' más recientes':''} · cada barra usa todos los intentos del día.</p><div className="trend-list">{recent.map(d=><div className="trend-row" key={d.date}><span>{dayLabel(d.date,{day:'numeric',month:'short'})}</span><div className="trend-track" role="meter" aria-label={dayLabel(d.date)} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((d.rate??0)*100)}><i style={{width:(d.rate??0)*100+'%'}}/></div><div><strong>{percentage(d.rate)}</strong><small>{d.clean}/{d.attempts}</small></div></div>)}</div></>:<p className="muted">Aún no hay series con esos filtros. Registra tus intentos para empezar a ver tu evolución.</p>}</section>
    {!skillId&&practicedSkills.length>0&&<section className="panel"><h2>Por truco</h2>{practicedSkills.map(s=><button className="analytics-skill-row" key={s.id} onClick={()=>onSkill(s.id)}><span><strong>{skillName(s.id)}</strong><small>{numberLabel(s.attempts,'intento','intentos')}</small></span><strong>{percentage(s.rate)} ›</strong></button>)}</section>}
    {skill&&<section className="panel"><h2>Por ejercicio</h2>{skill.exercises.map(e=>{const total=practiceTotals(practiceFilter(p.practices,period,now,skill.id,e.id));return <button key={e.id} className="analytics-skill-row" aria-pressed={exerciseId===e.id} onClick={()=>onExercise(exerciseId===e.id?null:e.id)}><span><strong>{e.title}</strong><small>{total.series?numberLabel(total.attempts,'intento','intentos'):'Sin series'}</small></span><strong>{percentage(total.rate)} ›</strong></button>})}</section>}
    {rows.length>0&&<section className="panel"><h2>Últimas series</h2>{recentSeries(rows).slice(0,5).map(r=><SeriesRow r={r} key={r.id}/>)}</section>}
  </>;
}

function History({p,onDate}:{p:Progress;onDate:(date:string)=>void}){
  const rows=useMemo(()=>recentSeries(p.practices),[p.practices]),sessions=[...p.sessions].reverse().sort((a,b)=>b.date.localeCompare(a.date)),mastered=Object.entries(p.mastered).sort(([,a],[,b])=>b.localeCompare(a));
  const [visible,setVisible]=useState(20),[sessionVisible,setSessionVisible]=useState(5);
  return <>
    {mastered.length>0&&<section className="panel"><h2>Logros <span className="count">{mastered.length}</span></h2>{mastered.map(([id,date])=><div className="due-row" key={id}><div><Link className="skill-title" to={skillsById.has(id)?'/truco/'+id:'/explorar'}>✓ {skillName(id)}</Link><small>Dominado</small></div><button className="compact" onClick={()=>onDate(date)}>{dayLabel(date,{day:'numeric',month:'short',year:'numeric'})}</button></div>)}</section>}
    <section className="panel"><h2>Historial de series <span className="count">{rows.length}</span></h2>{!rows.length&&<p className="muted">Aún no has registrado series.</p>}{rows.slice(0,visible).map(r=><SeriesRow key={r.id} r={r}/>)}{rows.length>visible&&<button onClick={()=>setVisible(n=>n+20)}>Ver más series ({rows.length-visible})</button>}</section>
    {sessions.length>0&&<section className="session-history"><h2>Sesiones</h2>{sessions.slice(0,sessionVisible).map(s=><SessionSummary key={s.id} p={p} s={s}/>)}{sessions.length>sessionVisible&&<button onClick={()=>setSessionVisible(n=>n+5)}>Ver más sesiones ({sessions.length-sessionVisible})</button>}</section>}
    <Backup p={p}/>
  </>;
}
function Backup({p}:{p:Progress}){
  const {change,busy}=useProgress(),[importError,setImportError]=useState('');
  function download(){
    const url=URL.createObjectURL(new Blob([JSON.stringify(p,null,2)],{type:'application/json'}));
    const a=document.createElement('a');a.href=url;a.download='skate-lab-v6-'+today()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  async function upload(file:File|undefined){
    if(!file)return;setImportError('');
    try{
      const raw:unknown=JSON.parse(await file.text());
      if(raw===null||typeof raw!=='object')throw new Error('Archivo inválido');
      const restored='version' in raw?progressSchema.parse(raw):migrateLegacy(raw);
      if(!window.confirm('¿Reemplazar el progreso de V6 con esta copia? La base de V5 no se modifica.'))return;
      if(!await change(()=>restored))setImportError('No se pudo guardar la copia.');
    }catch{setImportError('Archivo inválido. No se reemplazaron tus datos.');}
  }
  return <section className="panel"><h2>Copias de seguridad</h2><p className="muted">Los datos se guardan en este dispositivo. Exporta copias para evitar pérdidas o cambiar de dispositivo.</p><button onClick={download}>Exportar JSON</button><label>Importar copia JSON<input disabled={busy} type="file" accept=".json,application/json" onChange={e=>{void upload(e.target.files?.[0]);e.target.value='';}}/></label>{importError&&<p role="alert">{importError}</p>}</section>;
}
