import { useMemo, useState, type CSSProperties } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { catalog, families, skillsById } from '../../data/catalog';
import type { Progress, Skill } from '../../domain/models';
import { familyColors, graphStatus, statusLabels, displayStatus, type Family, type GraphStatus, searchSkills, mapGraph, routePlan, routeLevels, directSuccessors, toggleExcluded, setGoal } from '../../domain/skillGraph';
import { suggested, nextExercise } from '../../domain/progress';
import { useProgress } from '../../storage/store';
import { GraphView } from './GraphView';

type View='mapa'|'ruta'|'lista';
const validView=(v:string|null): v is View=>v==='mapa'||v==='ruta'||v==='lista';
const validFamily=(v:string|null): v is Family|'all'=>v==='all'||Boolean(v&&Object.hasOwn(families,v));
const icons:Record<GraphStatus,string>={mastered:'✓',ready:'→',learning:'●',pending:'○',skipped:'–'};
const getName=(id:string)=>skillsById.get(id)?.name??id;
function Status({skill,p}:{skill:Skill;p:Progress}){
  const status=graphStatus(skill,p);
  return <span className={'graph-status status-'+status}><span aria-hidden="true">{icons[status]}</span> {displayStatus(skill,p)}</span>;
}
function FamilyDot({family}:{family:Family}){return <span className="family-dot" style={{background:familyColors[family]}} aria-hidden="true"/>;}
function SkillButton({skill,p,select,active=false,hint}:{skill:Skill;p:Progress;select:(id:string)=>void;active?:boolean;hint?:string}){
  return <button className={'skill-list-button '+(active?'chosen-skill':'')} aria-pressed={active} onClick={()=>select(skill.id)}>
    <FamilyDot family={skill.family}/><div><strong>{skill.name}</strong><small>{hint??families[skill.family]}</small></div><Status skill={skill} p={p}/><span aria-hidden="true">›</span>
  </button>;
}
function Legend(){
  return <div className="graph-legend" aria-label="Estados de los trucos">{(Object.keys(statusLabels) as GraphStatus[]).map(s=><span key={s} className={'graph-status status-'+s}><span aria-hidden="true">{icons[s]}</span> {statusLabels[s]}</span>)}</div>;
}

export function Explore({p}:{p:Progress}){
  const [params,setParams]=useSearchParams();
  const rawView=params.get('vista'),view=validView(rawView)?rawView:'mapa';
  const fallback=p.goal&&skillsById.has(p.goal)?p.goal:suggested(p)?.id??'ride';
  const target=skillsById.has(params.get('truco')??'')?params.get('truco')!:fallback;
  const targetSkill=skillsById.get(target)!;
  const rawFamily=params.get('familia'),family=validFamily(rawFamily)?rawFamily:targetSkill.family;
  const rawSelected=params.get('nodo'),selected=view==='ruta'&&rawSelected&&skillsById.has(rawSelected)?rawSelected:target;
  const selectedSkill=skillsById.get(selected)!;
  const [query,setQuery]=useState('');
  const [includeSkipped,setIncludeSkipped]=useState(false);
  const {change,busy}=useProgress();
  const plan=useMemo(()=>routePlan(target,p),[target,p]);
  const graph=useMemo(()=>mapGraph(p,family,includeSkipped,target),[p,family,includeSkipped,target]);
  const search=useMemo(()=>searchSkills(query),[query]);
  const list=search.filter(s=>(query.trim()||family==='all'||s.family===family)&&(includeSkipped||!p.skipped.includes(s.id)));
  function patch(values:Record<string,string|null>){
    const next=new URLSearchParams(params);Object.entries(values).forEach(([k,v])=>v===null?next.delete(k):next.set(k,v));setParams(next,{replace:true});
  }
  function switchView(next:View){
    setQuery('');patch({vista:next,truco:target,familia:family,nodo:null});
  }
  function chooseTarget(id:string,nextView:View=view){
    const skill=skillsById.get(id);if(!skill)return;
    setQuery('');
    patch({vista:nextView,truco:id,familia:family==='all'?'all':skill.family,nodo:null});
  }
  function inspect(id:string){
    if(view==='ruta'){patch({nodo:id});}else patch({truco:id,nodo:null,familia:family});
  }
  function changeFamily(value:Family|'all'){
    const nextSkill=value==='all'?targetSkill:catalog.find(s=>s.family===value&&!p.skipped.includes(s.id))??catalog.find(s=>s.family===value);
    patch({familia:value,truco:nextSkill?.id??target,nodo:null});
  }
  async function goal(id:string){
    if(await change(x=>setGoal(x,id)))chooseTarget(id,'ruta');
  }
  const routeSelected=plan.graph.skills.some(s=>s.id===selected)?selected:target;
  const listSkill=view==='ruta'?skillsById.get(routeSelected)!:selectedSkill;
  return <>
    <div className="heading explore-heading"><h1>Explorar trucos</h1></div>
    <div className="explore-tabs" aria-label="Vista de exploración">{([['mapa','Mapa'],['ruta','Ruta'],['lista','Lista']] as const).map(([id,label])=><button key={id} aria-pressed={view===id} onClick={()=>switchView(id)}>{label}</button>)}</div>
    {p.goal&&skillsById.has(p.goal)&&<div className="goal-strip"><span aria-hidden="true">◎</span><div><small>Tu objetivo</small><strong>{getName(p.goal)}</strong></div><button className="compact" onClick={()=>chooseTarget(p.goal!,'ruta')}>Ver ruta</button><button className="subtle compact" disabled={busy} aria-label="Quitar objetivo actual" onClick={()=>void change(x=>setGoal(x,null))}>×</button></div>}
    <section className="panel explore-filter">
      <label>Buscar truco<input type="search" value={query} placeholder="Ej. Kickflip, 50-50, Hardflip…" aria-label="Buscar truco" onChange={e=>setQuery(e.target.value)}/></label>
      {view!=='lista'&&query.trim()&&<div className="search-results">{search.length?search.slice(0,10).map(s=><SkillButton key={s.id} skill={s} p={p} select={id=>chooseTarget(id,view)}/>):<p>No encontramos trucos.</p>}{search.length>10&&<p className="muted">Escribe un nombre más específico para ver más resultados.</p>}</div>}
      {view!=='ruta'&&<><fieldset className="family-filters"><legend>Familia</legend><div className="family-grid"><button className="family-chip" aria-pressed={family==='all'} onClick={()=>changeFamily('all')}><span>Todas</span><small>{catalog.length}</small></button>{Object.entries(families).map(([id,name])=>{const all=catalog.filter(s=>s.family===id);return <button key={id} className="family-chip" style={{'--family-color':familyColors[id as Family]} as CSSProperties} aria-pressed={family===id} onClick={()=>changeFamily(id as Family)}><FamilyDot family={id as Family}/><span>{name}</span><small>{all.filter(s=>p.mastered[s.id]).length}/{all.length}</small></button>})}</div></fieldset>
      <label className="check"><input type="checkbox" checked={includeSkipped} onChange={e=>setIncludeSkipped(e.target.checked)}/> Mostrar todos los omitidos</label></>}
      {view==='ruta'&&<label>Truco al que quieres llegar<select aria-label="Seleccionar objetivo de ruta" value={target} onChange={e=>chooseTarget(e.target.value,'ruta')}>{Object.entries(families).map(([id,name])=><optgroup key={id} label={name}>{catalog.filter(s=>s.family===id).map(s=><option key={s.id} value={s.id}>{s.name}{p.skipped.includes(s.id)?' (omitido)':''}</option>)}</optgroup>)}</select></label>}
    </section>
    {view==='mapa'&&<>
      <Legend/>
      <GraphView p={p} graph={graph} selected={selected} target={target} onSelect={inspect} route={false}/>
      <SelectedSkill p={p} s={listSkill} onRoute={()=>chooseTarget(listSkill.id,'ruta')} onGoal={()=>void goal(listSkill.id)} onInspect={id=>{const skill=skillsById.get(id)!;patch({truco:id,familia:family==='all'?'all':skill.family,nodo:null});}}/>
      <details className="panel visible-list"><summary>Trucos del mapa ({graph.skills.length})</summary>{graph.skills.map(s=><SkillButton key={s.id} skill={s} p={p} select={inspect} active={selected===s.id}/>)}</details>
    </>}
    {view==='ruta'&&<>
      <RouteSummary p={p} target={targetSkill} plan={plan} onGoal={()=>void goal(target)} onInspect={id=>{inspect(id);document.querySelector('.graph-card')?.scrollIntoView({behavior:'smooth',block:'start'});}} />
      <Legend/>
      <GraphView p={p} graph={plan.graph} selected={routeSelected} target={target} onSelect={inspect} route/>
      <SelectedSkill p={p} s={listSkill} onRoute={()=>chooseTarget(listSkill.id,'ruta')} onGoal={()=>void goal(listSkill.id)} onInspect={id=>{if(plan.graph.skills.some(s=>s.id===id))inspect(id);else chooseTarget(id,'ruta');}}/>
      <section className="panel route-steps"><h2>Camino completo</h2><p className="muted">Los trucos de un mismo grupo pueden practicarse en paralelo si sus propias bases están dominadas.</p>{routeLevels(plan.graph).map((level,i)=><div className="route-step" key={i}><div className="route-level"><span>{i+1}</span><strong>{level.some(s=>s.id===target)?'Destino':i===0?'Fundamentos':'Siguiente nivel'}</strong></div><div>{level.map(s=><SkillButton key={s.id} skill={s} p={p} select={inspect} active={s.id===routeSelected} hint={plan.optionalCovered.some(x=>x.id===s.id)?'Base cubierta por un truco ya dominado':s.id===target?'Truco elegido':undefined}/>)}</div></div>)}</section>
    </>}
    {view==='lista'&&<section className="panel"><div className="section-row"><h2>{list.length} trucos</h2><button className="compact subtle" onClick={()=>{setQuery('');changeFamily('all');}}>Ver todos</button></div>{list.map(s=><div className="library-row" key={s.id}><Link to={'/truco/'+s.id} className="skill-row"><FamilyDot family={s.family}/><div><strong>{s.name}</strong><small>{families[s.family]}</small></div><Status skill={s} p={p}/></Link><button className="compact" aria-label={'Ver ruta a '+s.name} onClick={()=>chooseTarget(s.id,'ruta')}>Ruta</button></div>)}{!list.length&&<p>No encontramos trucos con estos filtros.</p>}</section>}
  </>;
}

type SelectedProps={p:Progress;s:Skill;onRoute:()=>void;onGoal:()=>void;onInspect:(id:string)=>void};
function SelectedSkill({p,s,onRoute,onGoal,onInspect}:SelectedProps){
  const {change,busy}=useProgress();
  const omitted=p.skipped.includes(s.id),mastered=Boolean(p.mastered[s.id]),next=nextExercise(s,p);
  const unlocked=directSuccessors(s.id);
  return <section id="selected-trick" className="panel selected-skill" aria-label="Truco seleccionado" style={{'--family-color':familyColors[s.family]} as CSSProperties}>
    <div className="section-row"><p className="eyebrow"><FamilyDot family={s.family}/> {families[s.family]}</p><Status skill={s} p={p}/></div>
    <h2>{s.name}</h2>
    <p className="muted">{mastered?'Ejercicio de repaso':next.title}</p><p>{next.instruction}</p>
    <div className="selected-actions"><Link className="primary" to={'/entrenar?truco='+s.id}>Practicar →</Link><Link className="secondary-link" to={'/truco/'+s.id}>Ejercicios y videos</Link></div>
    <div className="section-row selected-secondary"><button onClick={onRoute}>Ver ruta</button><button disabled={busy||omitted||mastered||p.goal===s.id} onClick={onGoal}>{p.goal===s.id?'Objetivo actual':'Elegir como objetivo'}</button></div>
    {s.id!=='ride'&&<button className="subtle" disabled={busy} onClick={()=>void change(x=>toggleExcluded(x,s.id))}>{omitted?'Volver a incluir':'No me interesa por ahora'}</button>}
    {omitted&&<p className="muted">Este truco no se sugiere automáticamente. Sus conexiones se conservan si otra habilidad lo necesita.</p>}
    <div className="selected-relations"><h3>Bases directas</h3>{s.dependencies.length?s.dependencies.map(id=>{const base=skillsById.get(id)!;return <SkillButton key={id} skill={base} p={p} select={onInspect}/>;}):<p className="muted">No requiere otros trucos.</p>}</div>
    {unlocked.length>0&&<details className="selected-relations"><summary>Te ayuda a avanzar hacia {unlocked.length} {unlocked.length===1?'truco':'trucos'}</summary>{unlocked.map(child=><SkillButton key={child.id} skill={child} p={p} select={onInspect}/>)}</details>}
  </section>;
}

function RouteSummary({p,target,plan,onGoal,onInspect}:{p:Progress;target:Skill;plan:ReturnType<typeof routePlan>;onGoal:()=>void;onInspect:(id:string)=>void}){
  const {change,busy}=useProgress(),mastered=plan.targetMastered;
  const baseCount=plan.graph.skills.length-1,done=plan.masteredBases.length,pending=plan.pendingBases.length;
  return <section className="panel route-summary">
    <div className="section-row"><p className="eyebrow">Ruta de aprendizaje</p><Status skill={target} p={p}/></div>
    <h2>{target.name}</h2>
    <div className="route-numbers"><div><strong>{done}/{baseCount}</strong><small>bases dominadas</small></div><div><strong>{pending}</strong><small>bases pendientes en tu camino</small></div></div>
    <div className="route-meter" role="progressbar" aria-label="Bases dominadas" aria-valuemin={0} aria-valuemax={baseCount||1} aria-valuenow={baseCount?done:1}><span style={{width:(baseCount?100*done/baseCount:100)+'%'}}/></div>
    {mastered?<p className="route-callout">Ya dominaste este truco. Puedes seguir practicándolo para mantenerlo.</p>:plan.targetReady?<p className="route-callout">Ya tienes las bases recomendadas para practicar {target.name}.</p>:plan.next?<div className="route-next"><p className="eyebrow">Puedes practicar ahora</p><h3>{plan.next.name}</h3><p>{nextExercise(plan.next,p).instruction}</p><Link className="primary" to={'/entrenar?truco='+plan.next.id}>Practicar esta base →</Link><button className="subtle" onClick={()=>onInspect(plan.next!.id)}>Localizar en el árbol</button></div>:<p className="route-callout">No hay bases disponibles en esta ruta. Revisa los trucos omitidos o elige otro objetivo.</p>}
    {plan.omitted.length>0&&<div className="omitted-warning"><strong>Hay trucos omitidos en esta ruta</strong><p>Puedes conservarlos omitidos y elegir otro camino. Si quieres seguir esta recomendación, puedes volver a incluirlos.</p>{plan.omitted.map(s=><div key={s.id} className="section-row"><strong>{s.name}</strong><button className="compact" disabled={busy} onClick={()=>void change(x=>toggleExcluded(x,s.id))}>Volver a incluir</button></div>)}</div>}
    {plan.optionalCovered.length>0&&<p className="muted">Las bases anteriores de un truco que ya dominaste no se cuentan como pendientes.</p>}
    <button className="outline-goal" disabled={busy||p.skipped.includes(target.id)||mastered||p.goal===target.id} onClick={onGoal}>{p.goal===target.id?'◎ Objetivo actual':'◎ Elegir '+target.name+' como objetivo'}</button>
  </section>;
}
