import { catalog, skillsById } from '../data/catalog';
import type { Progress, Skill } from './models';
import { available, nextExercise } from './progress';
import { gameSchema, type ArcadeGame, type ArcadeMode, type ArcadeRound } from './arcadeModels';

export const modeInfo:Record<ArcadeMode,{name:string;description:string;mark:string;category:'time'|'skill'|'challenge'}>={
  time:{name:'Time Attack',description:'Completa una lista antes de que termine el tiempo.',mark:'⏱',category:'time'},
  boss:{name:'Boss Battle',description:'Supera grupos de trucos y termina con tu reto de aprendizaje.',mark:'◆',category:'challenge'},
  freestyle:{name:'Freestyle Session',description:'Elige tus propios trucos y califica cada intento.',mark:'✳',category:'time'},
  skate:{name:'S.K.A.T.E.',description:'La app elige los trucos. Cinco letras terminan la partida.',mark:'S',category:'challenge'},
  consistency:{name:'Consistency Challenge',description:'Consigue 3 aciertos de 5 intentos en un truco.',mark:'3/5',category:'skill'},
  roulette:{name:'Trick Roulette',description:'Descubre un nuevo truco dominado cada ronda.',mark:'↻',category:'skill'},
  streak:{name:'Perfect Streak',description:'Encadena trucos limpios hasta el primer fallo.',mark:'↑',category:'skill'},
  bingo:{name:'Trick Bingo',description:'Completa tres casillas en línea en un tablero 3 × 3.',mark:'▦',category:'challenge'},
  line:{name:'Line Challenge',description:'Completa tres trucos seguidos sin bajarte de la tabla.',mark:'→',category:'challenge'},
  comeback:{name:'Comeback Challenge',description:'Recupera los trucos que llevas más tiempo sin practicar.',mark:'◷',category:'skill'},
  personal:{name:'Personal Best',description:'Supera tu récord de aciertos en diez intentos del mismo truco.',mark:'★',category:'skill'},
  daily:{name:'Daily Challenge',description:'Hasta cinco trucos elegidos para hoy. Vuelve mañana para otro reto.',mark:'☀',category:'challenge'},
};
export const skateRules={easy:{count:5,attempts:3},normal:{count:10,attempts:2},hard:{count:15,attempts:1},survival:{count:1,attempts:1}} as const;
export type GameConfig={mode:ArcadeMode;demo:boolean;pool:string[];minutes:number;count:number;groups:number;groupSize:number;difficulty:ArcadeGame['difficulty'];skillId:string|null;bossId:string|null;surface:'flat'|'all'};
const DEFAULT_DEMO=['ride','ollie','clean','shuv','fshuv','kick','heel','manual','bs180','fs180'];
const nameDate=(date:string)=>Date.parse(date+'T00:00:00Z');
export const openGame=(p:Progress)=>p.arcadeGames.find(g=>g.status!=='finished');
export function flatSkill(s:Skill){return s.family!=='grind'&&s.family!=='slide';}
export function usableSkills(p:Progress,mode:ArcadeMode,surface:GameConfig['surface'],demo=false){
  return catalog.filter(s=>(surface==='all'||flatSkill(s))&&(demo?DEFAULT_DEMO.includes(s.id):!p.skipped.includes(s.id)&&(mode==='freestyle'?Boolean(p.mastered[s.id])||available(s,p):Boolean(p.mastered[s.id]))));
}
export function bossCandidates(p:Progress,surface:GameConfig['surface'],demo=false){
  if(demo)return catalog.filter(s=>s.id==='hard');
  const possible=catalog.filter(s=>!p.mastered[s.id]&&available(s,p)&&(surface==='all'||flatSkill(s)));
  const recent=[...p.practices].reverse();return [...possible].sort((a,b)=>{
    const aIndex=recent.findIndex(r=>r.skillId===a.id),bIndex=recent.findIndex(r=>r.skillId===b.id);
    return (aIndex<0?Infinity:aIndex)-(bIndex<0?Infinity:bIndex);
  });
}
function createRandom(seed:string){let state=2166136261;for(const c of seed)state=Math.imul(state^c.charCodeAt(0),16777619)>>>0;return ()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return state/4294967296;};}
export function drawDeck(pool:readonly string[],count:number,rng:()=>number=Math.random,previous?:string):string[]{
  if(!pool.length)throw new Error('No hay trucos elegibles');
  const result:string[]=[];
  while(result.length<count){
    const chunk=[...pool];for(let i=chunk.length-1;i>0;i--){const j=Math.min(i,Math.floor(rng()*(i+1)));[chunk[i],chunk[j]]=[chunk[j]!,chunk[i]!];}
    if(chunk.length>1&&chunk[0]===(result.at(-1)??previous)) [chunk[0],chunk[1]]=[chunk[1]!,chunk[0]!];
    result.push(...chunk);
  }
  return result.slice(0,count);
}
function round(ids:string[],limit=2,target=1,group=1,exerciseId:string|null=null):ArcadeRound{
  return {skillIds:ids,exerciseId,target,limit,results:[],rating:null,status:'pending',group};
}
export function lastPlayed(p:Progress,id:string){
  const dates=[p.mastered[id]??'',...p.practices.filter(r=>r.skillId===id).map(r=>r.date),...p.arcadeGames.filter(g=>!g.demo&&g.rounds.some(r=>r.skillIds.length===1&&r.skillIds[0]===id&&r.results.length)).map(g=>g.date)];
  return dates.sort().at(-1)??'';
}
export function validateConfig(p:Progress,c:GameConfig){
  const options=new Set(usableSkills(p,c.mode,c.surface,c.demo).map(s=>s.id)),pool=[...new Set(c.pool)];
  if(!pool.length||pool.some(id=>!options.has(id)))throw new Error('Selecciona trucos elegibles para jugar');
  if(c.mode==='line'&&pool.length<3)throw new Error('Necesitas al menos 3 trucos diferentes para una línea');
  if((c.mode==='consistency'||c.mode==='personal')&&(!c.skillId||!pool.includes(c.skillId)))throw new Error('Selecciona el truco de este desafío');
  if(c.mode==='boss'&&!bossCandidates(p,c.surface,c.demo).some(s=>s.id===c.bossId))throw new Error('Elige un truco de aprendizaje con sus bases listas');
  return pool;
}
export function startGame(p:Progress,c:GameConfig,date:string,now:number,id:string=crypto.randomUUID(),rng:()=>number=Math.random):Progress{
  if(openGame(p))throw new Error('Termina la partida anterior para empezar otra');
  const pool=validateConfig(p,c);
  const bounded=(n:number,min:number,max:number)=>Math.min(max,Math.max(min,Math.round(n)));
  let rounds:ArcadeRound[]=[],endless=false,durationMs=0;
  const draw=(n:number)=>drawDeck(pool,n,rng);
  switch(c.mode){
    case 'skate':{const rule=skateRules[c.difficulty];endless=c.difficulty==='survival';rounds=draw(endless?1:rule.count).map(id=>round([id],rule.attempts));break;}
    case 'time':durationMs=bounded(c.minutes,1,30)*60000;rounds=draw(bounded(c.count,1,30)).map(id=>round([id],3));break;
    case 'freestyle':durationMs=bounded(c.minutes,1,30)*60000;break;
    case 'boss':{const size=bounded(c.groupSize,1,5),groups=bounded(c.groups,1,5);rounds=draw(size*groups).map((id,i)=>round([id],3,1,Math.floor(i/size)+1));const boss=skillsById.get(c.bossId!)!;rounds.push(round([boss.id],5,1,groups+1,nextExercise(boss,p).id));break;}
    case 'consistency':rounds=[round([c.skillId!],5,3)];break;
    case 'personal':rounds=[round([c.skillId!],10,10)];break;
    case 'roulette':rounds=draw(bounded(c.count,1,30)).map(id=>round([id],2));break;
    case 'streak':endless=true;rounds=[round(draw(1),1)];break;
    case 'bingo':rounds=draw(9).map(id=>round([id],2));break;
    case 'line':rounds=[round(draw(3),3)];break;
    case 'comeback':rounds=[...pool].sort((a,b)=>lastPlayed(p,a).localeCompare(lastPlayed(p,b))||a.localeCompare(b)).slice(0,bounded(c.count,1,30)).map(id=>round([id],3));break;
    case 'daily':rounds=drawDeck([...pool].sort(),Math.min(5,pool.length),createRandom(date+'-'+[...pool].sort().join('|'))).map(id=>round([id],2));break;
  }
  const game=gameSchema.parse({id,mode:c.mode,demo:c.demo,date,startedAt:new Date(now).toISOString(),endedAt:null,status:'active',outcome:null,pool,rounds,difficulty:c.difficulty,endless,durationMs,elapsedMs:0,runningSince:now});
  return {...p,arcadeGames:[...p.arcadeGames,game]};
}
export const elapsed=(g:ArcadeGame,now:number)=>Math.min(g.durationMs||Number.MAX_SAFE_INTEGER,g.elapsedMs+(g.runningSince===null?0:Math.max(0,now-g.runningSince)));
export const remaining=(g:ArcadeGame,now:number)=>Math.max(0,g.durationMs-elapsed(g,now));
export const failedLetters=(g:ArcadeGame)=>g.rounds.filter(r=>r.status==='failed').length;
export const currentRoundIndex=(g:ArcadeGame)=>g.rounds.findIndex(r=>r.status==='pending');
export const bingoLines=[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
export function wonBingo(g:ArcadeGame){return bingoLines.some(line=>line.every(i=>g.rounds[i]?.status==='passed'));}
function finish(g:ArcadeGame,now:number,outcome:NonNullable<ArcadeGame['outcome']>):ArcadeGame{
  return {...g,status:'finished',outcome,endedAt:new Date(now).toISOString(),elapsedMs:elapsed(g,now),runningSince:null,rounds:g.rounds.map(r=>r.status==='pending'?{...r,status:'skipped'}:r)};
}
function update(p:Progress,id:string,fn:(g:ArcadeGame)=>ArcadeGame):Progress{
  const g=openGame(p);if(!g||g.id!==id)throw new Error('La partida ya no está activa');
  return {...p,arcadeGames:p.arcadeGames.map(x=>x.id===id?gameSchema.parse(fn(g)):x)};
}
function expired(g:ArcadeGame,now:number){return g.durationMs>0&&remaining(g,now)===0;}
export function setGamePaused(p:Progress,id:string,paused:boolean,now:number):Progress{
  return update(p,id,g=>expired(g,now)?finish(g,now,'time'):paused?{...g,status:'paused',elapsedMs:elapsed(g,now),runningSince:null}:{...g,status:'active',runningSince:g.runningSince??now});
}
export function endGame(p:Progress,id:string,now:number):Progress{
  return update(p,id,g=>finish(g,now,expired(g,now)?'time':'stopped'));
}
function nextState(g:ArcadeGame,now:number,rng:()=>number):ArcadeGame{
  if(g.mode==='skate'&&failedLetters(g)>=5)return finish(g,now,'lost');
  if(g.mode==='bingo'){
    if(wonBingo(g))return finish(g,now,'won');
    if(bingoLines.every(line=>line.some(i=>['failed','skipped'].includes(g.rounds[i]!.status))))return finish(g,now,'lost');
  }
  if(g.mode==='streak'&&g.rounds.some(r=>r.status==='failed'))return finish(g,now,'completed');
  if(g.rounds.some(r=>r.status==='pending'))return g;
  if(g.endless&&g.rounds.length<200){
    const previous=g.rounds.at(-1)?.skillIds[0];
    const used=g.rounds.length%g.pool.length;
    const seen=new Set(used?g.rounds.slice(-used).map(r=>r.skillIds[0]):[]);
    const available=g.pool.filter(id=>!seen.has(id));
    return {...g,rounds:[...g.rounds,round(drawDeck(available,1,rng,previous),1,1,g.rounds.length+1)]};
  }
  if(g.mode==='personal'||g.mode==='roulette'||g.mode==='streak'||g.mode==='freestyle')return finish(g,now,'completed');
  if(g.mode==='skate')return finish(g,now,g.rounds.some(r=>r.status==='skipped')?'completed':'won');
  return finish(g,now,g.rounds.every(r=>r.status==='passed')?'won':g.rounds.some(r=>r.status==='skipped')?'completed':'lost');
}
function checkRound(g:ArcadeGame,i:number){
  if(g.status!=='active'||g.mode==='freestyle')throw new Error('Retoma la partida');
  const r=g.rounds[i];if(!r||r.status!=='pending'||g.mode!=='bingo'&&i!==currentRoundIndex(g))throw new Error('No es la ronda actual');return r;
}
export function recordGameAttempt(p:Progress,id:string,i:number,clean:boolean,now:number,rng:()=>number=Math.random):Progress{
  return update(p,id,g=>{
    if(expired(g,now))return finish(g,now,'time');
    const r=checkRound(g,i),results=[...r.results,clean],success=results.filter(Boolean).length>=r.target;
    let status:ArcadeRound['status']=success?'passed':results.length===r.limit?'failed':'pending';
    if(g.mode==='personal'&&results.length===r.limit)status=success?'passed':'failed';
    const next={...g,rounds:g.rounds.map((x,j)=>i===j?{...r,results,status}:x)};
    return nextState(next,now,rng);
  });
}
export function skipGameRound(p:Progress,id:string,i:number,now:number,rng:()=>number=Math.random):Progress{
  return update(p,id,g=>{
    if(expired(g,now))return finish(g,now,'time');
    checkRound(g,i);
    const next:ArcadeGame={...g,rounds:g.rounds.map((r,j)=>j===i?{...r,status:'skipped'}:r)};
    // A skipped round never costs a letter or invents a failure. It ends a streak without breaking the recorded clean chain.
    if(g.mode==='streak')return finish(next,now,'stopped');
    return nextState(next,now,rng);
  });
}
export function recordFreestyle(p:Progress,id:string,skillId:string,clean:boolean,rating:number,now:number):Progress{
  return update(p,id,g=>{
    if(expired(g,now))return finish(g,now,'time');
    if(g.mode!=='freestyle'||g.status!=='active'||!g.pool.includes(skillId)||!Number.isInteger(rating)||rating<1||rating>5)throw new Error('Selecciona un truco y califica el intento');
    const next:ArcadeGame={...g,rounds:[...g.rounds,{...round([skillId],1,1,g.rounds.length+1),results:[clean],rating,status:clean?'passed':'failed'}]};
    return next.rounds.length===200?finish(next,now,'completed'):next;
  });
}
export function gameTotals(g:ArcadeGame){
  const attempts=g.rounds.reduce((n,r)=>n+r.results.length,0),clean=g.rounds.reduce((n,r)=>n+r.results.filter(Boolean).length,0);
  let streak=0,bestStreak=0;
  for(const r of g.rounds){for(const v of r.results){streak=v?streak+1:0;bestStreak=Math.max(bestStreak,streak);}if(r.status==='skipped')streak=0;}
  const ratings=g.rounds.flatMap(r=>r.rating===null?[]:[r.rating]);
  return {attempts,clean,passed:g.rounds.filter(r=>r.status==='passed').length,failed:failedLetters(g),skipped:g.rounds.filter(r=>r.status==='skipped').length,bestStreak,rating:ratings.length?ratings.reduce((a,b)=>a+b,0)/ratings.length:null};
}
export function realGames(p:Progress){return p.arcadeGames.filter(g=>!g.demo&&g.status==='finished');}
export function records(p:Progress,mode:ArcadeMode){
  const games=realGames(p).filter(g=>g.mode===mode),totals=games.map(gameTotals);
  return {games:games.length,wins:games.filter(g=>g.outcome==='won').length,best:Math.max(0,...totals.map(t=>t.passed)),streak:Math.max(0,...totals.map(t=>t.bestStreak)),clean:totals.reduce((sum,t)=>sum+t.clean,0)};
}
export function personalBest(p:Progress,skillId:string,excludeId?:string){
  const games=realGames(p).filter(g=>g.mode==='personal'&&g.id!==excludeId&&g.rounds[0]?.skillIds[0]===skillId&&g.rounds[0].results.length===10);
  return games.length?Math.max(...games.map(g=>gameTotals(g).clean)):null;
}
export function arcadeSuggestions(p:Progress,asOf:string){
  const recent=realGames(p).filter(g=>nameDate(g.date)>=nameDate(asOf)-30*86400000&&g.date<=asOf);
  const stats=new Map<string,{id:string;attempts:number;clean:number}>();
  for(const g of recent)for(const r of g.rounds){
    if(r.skillIds.length!==1||r.exerciseId!==null||!r.results.length)continue;
    const id=r.skillIds[0]!;
    if(!p.mastered[id]||p.mastered[id]!>g.date||p.skipped.includes(id)||!skillsById.has(id))continue;
    const item=stats.get(id)??{id,attempts:0,clean:0};
    item.attempts+=r.results.length;item.clean+=r.results.filter(Boolean).length;stats.set(id,item);
  }
  return [...stats.values()].filter(s=>s.attempts>=5&&s.clean/s.attempts<.6).sort((a,b)=>a.clean/a.attempts-b.clean/b.attempts||b.attempts-a.attempts);
}
