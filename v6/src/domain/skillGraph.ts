import { catalog, skillsById } from '../data/catalog';
import type { Progress, Skill } from './models';

export type Family=Skill['family'];
export type GraphStatus='mastered'|'ready'|'learning'|'pending'|'skipped';
export const statusLabels:Record<GraphStatus,string>={mastered:'Dominado',ready:'Disponible',learning:'Practicando',pending:'Bases pendientes',skipped:'Omitido'};
export const familyColors:Record<Family,string>={base:'#64714e',rotation:'#386391',flip:'#bd4a79',grind:'#aa5a20',slide:'#28766b',balance:'#7455a0'};
export type DependencyEdge={source:string;target:string};
export type SkillGraph={skills:Skill[];edges:DependencyEdge[];primaryIds:Set<string>};
export function graphStatus(s:Skill,p:Progress):GraphStatus{
  if(p.skipped.includes(s.id))return 'skipped';
  if(p.mastered[s.id])return 'mastered';
  if(s.dependencies.some(id=>!p.mastered[id]))return 'pending';
  return p.practices.some(r=>r.skillId===s.id)?'learning':'ready';
}
export function displayStatus(s:Skill,p:Progress){
  return p.mastered[s.id]&&p.skipped.includes(s.id)?'Dominado · omitido':statusLabels[graphStatus(s,p)];
}
/** Ordered ancestor closure, including the target, with every prerequisite before the skill. */
export function ancestry(ids:readonly string[]):Skill[]{
  const seen=new Set<string>(),ordered:Skill[]=[];
  function visit(id:string){
    if(seen.has(id))return;
    seen.add(id);const s=skillsById.get(id);if(!s)return;
    s.dependencies.forEach(visit);ordered.push(s);
  }
  ids.forEach(visit);return ordered;
}
export function directSuccessors(id:string):Skill[]{
  return catalog.filter(s=>s.dependencies.includes(id));
}
function graphFor(primary:readonly string[]):SkillGraph{
  const skills=ancestry(primary),included=new Set(skills.map(s=>s.id));
  return {skills,primaryIds:new Set(primary),edges:skills.flatMap(s=>s.dependencies.filter(id=>included.has(id)).map(source=>({source,target:s.id})))};
}
export function mapGraph(p:Progress,family:Family|'all',includeSkipped:boolean,selected?:string):SkillGraph{
  const ids=catalog.filter(s=>(family==='all'||s.family===family)&&(includeSkipped||!p.skipped.includes(s.id))).map(s=>s.id);
  // Keep omitted skills if an included descendant needs them; don't sever the graph.
  if(selected&&skillsById.has(selected)&&!ids.includes(selected))ids.push(selected);
  return graphFor(ids);
}
export function routeGraph(targetId:string):SkillGraph{return graphFor([targetId]);}
export function routeLevels(graph:SkillGraph){
  const depth=new Map<string,number>(),groups:Skill[][]=[];
  for(const s of graph.skills){
    const n=s.dependencies.length?1+Math.max(...s.dependencies.map(id=>depth.get(id)??0)):0;
    depth.set(s.id,n);(groups[n]??=[]).push(s);
  }
  return groups;
}
/**
 * Existing mastery is a valid stopping point: the route remains visible, but we
 * don't demand earlier prerequisites again if a later skill was already mastered.
 */
export function routePlan(targetId:string,p:Progress){
  const graph=routeGraph(targetId),needed=new Set<string>(),covered=new Set<string>();
  function visit(id:string){
    if(needed.has(id)||covered.has(id))return;
    if(p.mastered[id]){covered.add(id);return;}
    const s=skillsById.get(id);if(!s)return;
    needed.add(id);s.dependencies.forEach(visit);
  }
  visit(targetId);
  const required=graph.skills.filter(s=>needed.has(s.id));
  const ready=required.filter(s=>!p.skipped.includes(s.id)&&s.dependencies.every(id=>Boolean(p.mastered[id])));
  // A recent practice in a still-relevant, ready skill takes priority.
  const recent=[...p.practices].reverse().sort((a,b)=>b.date.localeCompare(a.date)).find(r=>ready.some(s=>s.id===r.skillId));
  const next=ready.find(s=>s.id===recent?.skillId)??ready[0];
  return {
    graph,required,needed,
    pendingBases:required.filter(s=>s.id!==targetId),
    masteredBases:graph.skills.filter(s=>s.id!==targetId&&Boolean(p.mastered[s.id])),
    omitted:required.filter(s=>p.skipped.includes(s.id)),
    optionalCovered:graph.skills.filter(s=>!needed.has(s.id)&&!p.mastered[s.id]),
    ready,next,
    targetReady:ready.some(s=>s.id===targetId),
    targetMastered:Boolean(p.mastered[targetId]),
  };
}
export function setGoal(p:Progress,id:string|null):Progress{
  if(id!==null&&(!skillsById.has(id)||p.skipped.includes(id)||p.mastered[id]))throw new Error('Elige un truco pendiente e incluido');
  return {...p,goal:id};
}
export function toggleExcluded(p:Progress,id:string):Progress{
  if(!skillsById.has(id)||id==='ride')throw new Error('El control de la tabla permanece incluido');
  const included=!p.skipped.includes(id);
  return {...p,skipped:included?[...p.skipped,id]:p.skipped.filter(x=>x!==id),goal:included&&p.goal===id?null:p.goal};
}
const normalize=(value:string)=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'');
export function searchSkills(query:string):Skill[]{
  const term=normalize(query);
  if(!term)return catalog;
  return catalog.filter(s=>normalize(s.name).includes(term)||normalize(s.id).includes(term));
}
