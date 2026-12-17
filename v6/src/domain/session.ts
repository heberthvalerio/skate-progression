import { catalog, skillsById } from '../data/catalog';
import { type BlockKind, type Progress, type Session, type SessionBlock, type Practice, sessionSchema } from './models';
import { available, nextExercise, reviewsFor, savePractice, suggested } from './progress';
import { planMinutes } from './retention';

export const blockLabels:Record<BlockKind,string>={warmup:'Calentamiento',review:'Repaso',learning:'Progresión',free:'Práctica libre'};
export const blockColors:Record<BlockKind,string>={warmup:'#858a7e',review:'#52815f',learning:'#da541c',free:'#77739d'};
const emptyDraft=()=>({results:[],note:''});
const uid=():string=>crypto.randomUUID();
export const totalMinutes=(blocks:readonly SessionBlock[])=>blocks.reduce((n,b)=>n+b.minutes,0);
export const openSession=(p:Progress)=>p.sessions.find(s=>s.status!=='finished');
export const currentBlock=(s:Session)=>s.blocks.find(b=>b.status==='pending');
export const countClosed=(s:Session)=>s.blocks.filter(b=>b.status!=='pending').length;
export const completedMinutes=(s:Session)=>totalMinutes(s.blocks.filter(b=>b.status==='done'));
export const draftDirty=(b:SessionBlock)=>b.draft.results.length>0||b.draft.note.trim().length>0;
export function eligibleReview(p:Progress,skillId:string,date:string){
  return Boolean(p.mastered[skillId])&&p.reviews[skillId]?.lastReviewedOn!==date&&!p.skipped.includes(skillId);
}
export function makeBlock(p:Progress,kind:BlockKind,minutes:number,skillId:string|null=null,id=uid()):SessionBlock{
  const skill=skillId?skillsById.get(skillId):undefined;
  return {id,kind,minutes,skillId:skill?.id??null,exerciseId:skill?(kind==='review'?skill.exercises.at(-1)!:nextExercise(skill,p)).id:null,status:'pending',draft:emptyDraft()};
}
export function suggestedBlocks(p:Progress,minutes:number,date:string):SessionBlock[]{
  const due=reviewsFor(p,date),next=suggested(p);
  const t=planMinutes(minutes,.3,due.length>0,Boolean(next));
  const blocks:SessionBlock[]=[makeBlock(p,'warmup',t.warmup,'ride')];
  const selected=due.slice(0,t.review);
  selected.forEach((r,i)=>{
    const share=Math.floor(t.review/selected.length)+(i<t.review%selected.length?1:0);
    blocks.push(makeBlock(p,'review',share,r.skillId));
  });
  if(next&&t.learning>0)blocks.push(makeBlock(p,'learning',t.learning,next.id));
  if(t.free>0)blocks.push(makeBlock(p,'free',t.free));
  return blocks;
}
export function changeBlockSkill(p:Progress,b:SessionBlock,skillId:string|null):SessionBlock{
  if(draftDirty(b))throw new Error('Guarda o descarta la serie antes de cambiar de truco');
  const skill=skillId?skillsById.get(skillId):undefined;
  if(skillId&&!skill)throw new Error('Truco desconocido');
  if(skillId&&p.skipped.includes(skillId))throw new Error('Este truco está omitido');
  const kind=b.kind==='review'&&skillId&&!p.mastered[skillId]?'free':b.kind;
  return {...b,kind,skillId:skill?.id??null,exerciseId:skill?(kind==='review'?skill.exercises.at(-1)!:nextExercise(skill,p)).id:null};
}
export function startSession(p:Progress,blocks:SessionBlock[],date:string,now:string,id=uid()):Progress{
  if(openSession(p))throw new Error('Ya existe una sesión abierta');
  if(blocks.some(b=>b.status!=='pending'||draftDirty(b)))throw new Error('El plan contiene bloques usados');
  if(blocks.some(b=>b.kind==='review'&&(!b.skillId||!eligibleReview(p,b.skillId,date))))throw new Error('Revisa los trucos seleccionados para repaso');
  const session=sessionSchema.parse({id,date,startedAt:now,endedAt:null,status:'active',blocks});
  return {...p,sessions:[...p.sessions,session]};
}
function updateSession(p:Progress,id:string,fn:(s:Session)=>Session):Progress{
  const s=openSession(p);
  if(!s||s.id!==id)throw new Error('La sesión ya no está abierta');
  return {...p,sessions:p.sessions.map(x=>x.id===id?sessionSchema.parse(fn(s)):x)};
}
export function setSessionStatus(p:Progress,id:string,status:'active'|'paused'):Progress {
  return updateSession(p,id,s=>({...s,status}));
}
function updateCurrent(p:Progress,id:string,blockId:string,fn:(b:SessionBlock)=>SessionBlock):Progress{
  return updateSession(p,id,s=>{
    if(s.status!=='active'||currentBlock(s)?.id!==blockId)throw new Error('Retoma la sesión o selecciona el bloque actual');
    return {...s,blocks:s.blocks.map(b=>b.id===blockId?fn(b):b)};
  });
}
export function recordAttempt(p:Progress,id:string,blockId:string,clean:boolean):Progress{
  return updateCurrent(p,id,blockId,b=>{
    if(!b.skillId||!b.exerciseId)throw new Error('Elige un truco y ejercicio');
    return {...b,draft:{...b.draft,results:[...b.draft.results,clean]}};
  });
}
export function undoAttempt(p:Progress,id:string,blockId:string):Progress{
  return updateCurrent(p,id,blockId,b=>({...b,draft:{...b.draft,results:b.draft.results.slice(0,-1)}}));
}
export function setDraftNote(p:Progress,id:string,blockId:string,note:string):Progress{
  return updateCurrent(p,id,blockId,b=>({...b,draft:{...b.draft,note}}));
}
export function discardDraft(p:Progress,id:string,blockId:string):Progress{
  return updateCurrent(p,id,blockId,b=>({...b,draft:emptyDraft()}));
}
export function editCurrent(p:Progress,id:string,blockId:string,patch:{skillId?:string|null;exerciseId?:string;minutes?:number}):Progress{
  return updateCurrent(p,id,blockId,b=>{
    if(draftDirty(b))throw new Error('Primero guarda la serie actual');
    let result=patch.skillId!==undefined?changeBlockSkill(p,b,patch.skillId):b;
    if(patch.exerciseId!==undefined){
      const skill=result.skillId?skillsById.get(result.skillId):undefined;
      if(!skill?.exercises.some(e=>e.id===patch.exerciseId))throw new Error('Ejercicio inválido');
      if(result.kind==='review'&&patch.exerciseId!==skill.exercises.at(-1)?.id)throw new Error('El repaso usa el último ejercicio');
      result={...result,exerciseId:patch.exerciseId};
    }
    return {...result,minutes:patch.minutes??result.minutes};
  });
}
export function appendBlock(p:Progress,id:string,block:SessionBlock):Progress{
  return updateSession(p,id,s=>{
    if(s.status!=='active')throw new Error('Sesión pausada');
    if(block.status!=='pending'||draftDirty(block))throw new Error('Bloque inválido');
    return {...s,blocks:[...s.blocks,block]};
  });
}
export function practiceKind(p:Progress,b:SessionBlock,date:string):Practice['kind']{
  if(b.kind==='review'&&b.skillId&&eligibleReview(p,b.skillId,date))return 'review';
  return b.kind==='learning'&&b.skillId&&!p.mastered[b.skillId]?'learning':'free';
}
export function saveSessionSeries(p:Progress,id:string,blockId:string,date:string,asFree=false,seriesId=uid()):Progress{
  const s=openSession(p),b=s&&currentBlock(s);
  if(!s||s.id!==id||s.status!=='active'||!b||b.id!==blockId||!b.skillId||!b.exerciseId||!b.draft.results.length)throw new Error('No hay una serie activa para guardar');
  const kind=asFree?'free':practiceKind(p,b,date);
  const updated=savePractice(p,{id:seriesId,sessionId:id,blockId,skillId:b.skillId,exerciseId:b.exerciseId,date,kind,attempts:b.draft.results.length,clean:b.draft.results.filter(Boolean).length,results:b.draft.results,note:b.draft.note.trim()});
  return updateCurrent(updated,id,blockId,x=>({...x,draft:emptyDraft()}));
}
export function closeBlock(p:Progress,id:string,blockId:string,status:'done'|'skipped',now:string):Progress{
  return updateSession(p,id,s=>{
    const b=currentBlock(s);
    if(s.status!=='active'||!b||b.id!==blockId)throw new Error('No es el bloque actual');
    if(draftDirty(b))throw new Error('Guarda o descarta la serie primero');
    const blocks=s.blocks.map(x=>x.id===blockId?{...x,status}:x);
    const next=blocks.find(b=>b.status==='pending');
    const skill=next?.skillId?skillsById.get(next.skillId):undefined;
    const adapted=next?.kind==='learning'&&skill?blocks.map(b=>b.id===next.id?{...b,exerciseId:nextExercise(skill,p).id}:b):blocks;
    const finished=adapted.every(b=>b.status!=='pending');
    return {...s,blocks:adapted,status:finished?'finished':s.status,endedAt:finished?now:null};
  });
}
export function endSession(p:Progress,id:string,now:string):Progress{
  return updateSession(p,id,s=>{
    if(s.blocks.some(draftDirty))throw new Error('Guarda o descarta la serie antes de finalizar');
    return {...s,status:'finished',endedAt:now,blocks:s.blocks.map(b=>b.status==='pending'?{...b,status:'skipped'}:b)};
  });
}
export function blockOptions(p:Progress,b:SessionBlock){
  return catalog.filter(s=>!p.skipped.includes(s.id)&&(b.kind!=='review'||Boolean(p.mastered[s.id])));
}
export function prereqsPending(p:Progress,b:SessionBlock){
  const s=b.skillId?skillsById.get(b.skillId):undefined;
  return Boolean(s&&!p.mastered[s.id]&&!available(s,p));
}
