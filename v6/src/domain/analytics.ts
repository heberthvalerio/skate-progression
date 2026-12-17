import type { Practice, Progress, Session } from './models';
import { addDays, initialReview, type ReviewState } from './retention';
import { skillsById } from '../data/catalog';

export type Period='7'|'30'|'90'|'all';
export type Totals={attempts:number;clean:number;series:number;days:number;rate:number|null};
export type DailyTotals=Totals&{date:string};
export type ReviewDue={skillId:string;review:ReviewState};
export type DayActivity={date:string;practices:Practice[];sessions:Session[];mastered:string[];reviews:ReviewDue[]};
export const dayLabel=(date:string,options:Intl.DateTimeFormatOptions={day:'numeric',month:'long',year:'numeric'})=>new Intl.DateTimeFormat('es',{...options,timeZone:'UTC'}).format(new Date(date+'T00:00:00Z'));
export const monthStart=(date:string)=>date.slice(0,7)+'-01';
export function shiftMonth(month:string,offset:number):string{
  const date=new Date(monthStart(month)+'T00:00:00Z');
  date.setUTCMonth(date.getUTCMonth()+offset);
  return date.toISOString().slice(0,10);
}
export function calendarCells(month:string):string[]{
  const start=monthStart(month);
  const weekday=(new Date(start+'T00:00:00Z').getUTCDay()+6)%7;
  const end=shiftMonth(start,1);
  const last=addDays(end,-1);
  const days=Number(last.slice(-2));
  const length=Math.ceil((weekday+days)/7)*7;
  return Array.from({length},(_,i)=>addDays(start,i-weekday));
}
export function practiceTotals(rows:readonly Practice[]):Totals{
  const attempts=rows.reduce((sum,r)=>sum+r.attempts,0),clean=rows.reduce((sum,r)=>sum+r.clean,0);
  return {attempts,clean,series:rows.length,days:new Set(rows.map(r=>r.date)).size,rate:attempts?clean/attempts:null};
}
export function practiceFilter(rows:readonly Practice[],period:Period,asOf:string,skillId:string|null=null,exerciseId:string|null=null):Practice[]{
  const start=period==='all'?null:addDays(asOf,-Number(period)+1);
  return rows.filter(r=>r.date<=asOf&&(!start||r.date>=start)&&(!skillId||r.skillId===skillId)&&(!exerciseId||r.exerciseId===exerciseId));
}
export function dailyTotals(rows:readonly Practice[]):DailyTotals[]{
  const days=new Map<string,Practice[]>();
  for(const r of rows){const items=days.get(r.date)??[];items.push(r);days.set(r.date,items);}
  return [...days].sort(([a],[b])=>a.localeCompare(b)).map(([date,items])=>({date,...practiceTotals(items)}));
}
export function recentSeries(rows:readonly Practice[]){
  return [...rows].reverse().sort((a,b)=>b.date.localeCompare(a.date));
}
// The schedule is a current snapshot, not a reconstructed historical forecast.
export function allReviews(p:Progress):ReviewDue[]{
  return Object.entries(p.mastered).filter(([id])=>skillsById.has(id)&&!p.skipped.includes(id))
    .map(([skillId,date])=>({skillId,review:p.reviews[skillId]??initialReview(date)}))
    .sort((a,b)=>a.review.dueOn.localeCompare(b.review.dueOn)||(a.review.lastRate??1)-(b.review.lastRate??1)||a.skillId.localeCompare(b.skillId));
}
export function activityIndex(p:Progress):Map<string,DayActivity>{
  const index=new Map<string,DayActivity>();
  const get=(date:string)=>{let day=index.get(date);if(!day){day={date,practices:[],sessions:[],mastered:[],reviews:[]};index.set(date,day);}return day;};
  recentSeries(p.practices).forEach(r=>get(r.date).practices.push(r));
  [...p.sessions].reverse().forEach(s=>get(s.date).sessions.push(s));
  Object.entries(p.mastered).forEach(([id,date])=>get(date).mastered.push(id));
  allReviews(p).forEach(r=>get(r.review.dueOn).reviews.push(r));
  return index;
}
export function isActiveDay(day:DayActivity|undefined):boolean{
  return Boolean(day&&(day.practices.length||day.sessions.some(s=>s.blocks.some(b=>b.status==='done'))));
}
export function practiceDays(index:Map<string,DayActivity>,start:string,end:string){
  return [...index.values()].filter(d=>d.date>=start&&d.date<=end&&isActiveDay(d)).length;
}
