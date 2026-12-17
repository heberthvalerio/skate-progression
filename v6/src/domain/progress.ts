import { legacySchema, progressSchema, practiceSchema, type Progress, type Practice, type Skill } from './models';
import { initialReview, recordReview, dueReviews } from './retention';
import { catalog, skillsById } from '../data/catalog';

export function emptyProgress(): Progress {
  return {version:1,mastered:{},skipped:[],goal:null,practices:[],reviews:{},legacySnapshot:null,sessions:[]};
}
export function migrateLegacy(raw: unknown): Progress {
  if(raw===undefined || raw===null) return emptyProgress();
  const old=legacySchema.parse(raw);
  return progressSchema.parse({
    version:1,mastered:old.master,skipped:[...new Set(old.skipped??[])],goal:old.goal??null,
    practices:old.logs.map((log,i)=>({
      id:'legacy-'+i+'-'+log.key,skillId:log.id,
      exerciseId:skillsById.get(log.id)?.exercises[log.stage??2]?.id??null,
      date:log.date,kind:'legacy',attempts:10,clean:log.clean,results:null,note:log.note,
    })),
    reviews:Object.fromEntries(Object.entries(old.master).map(([id,date])=>[id,initialReview(date)])),
    legacySnapshot:old,sessions:[],
  });
}
export function available(skill: Skill, p: Progress): boolean {
  return !p.skipped.includes(skill.id) && skill.dependencies.every(id=>Boolean(p.mastered[id]));
}
export function nextExercise(skill: Skill,p:Progress) {
  if(p.mastered[skill.id]) return skill.exercises.at(-1)!;
  const completed = new Set(p.practices.filter(s=>s.skillId===skill.id && s.exerciseId && s.attempts>=5 && s.clean/s.attempts>=.8).map(s=>s.exerciseId));
  return skill.exercises.find(e=>!completed.has(e.id))??skill.exercises.at(-1)!;
}
export function canMaster(skill: Skill,p:Progress): boolean {
  const last=skill.exercises.at(-1)?.id;
  return new Set(p.practices.filter(s=>s.skillId===skill.id && s.exerciseId===last && s.attempts>=5 && s.clean/s.attempts>=.8).map(s=>s.date)).size>=2;
}
export function savePractice(p:Progress,input:Practice):Progress {
  const practice=practiceSchema.parse(input);
  if(p.practices.some(s=>s.id===practice.id)) throw new Error('La serie ya existe');
  const skill=skillsById.get(practice.skillId);
  if(!skill || !skill.exercises.some(e=>e.id===practice.exerciseId)) throw new Error('Ejercicio no reconocido');
  let reviews=p.reviews;
  if(practice.kind==='review'){
    if(practice.exerciseId!==skill.exercises.at(-1)?.id) throw new Error('El repaso utiliza el ejercicio completo');
    if(!p.mastered[practice.skillId]) throw new Error('El truco todavía no está dominado');
    const previous=p.reviews[practice.skillId]??initialReview(p.mastered[practice.skillId]!);
    reviews={...reviews,[practice.skillId]:recordReview(previous,{date:practice.date,clean:practice.clean,attempts:practice.attempts})};
  }
  return {...p,practices:[...p.practices,practice],reviews};
}
export function suggested(p:Progress):Skill|undefined{
  const options=catalog.filter(s=>available(s,p)&&!p.mastered[s.id]);
  if(p.goal && !p.skipped.includes(p.goal)){
    const seen=new Set<string>();
    function walk(id:string):Skill|undefined {
      if(seen.has(id)||p.mastered[id]||p.skipped.includes(id))return;
      seen.add(id);const s=skillsById.get(id);if(!s)return;
      for(const dep of s.dependencies){const result=walk(dep);if(result)return result;}
      return options.find(x=>x.id===id);
    }
    const next=walk(p.goal);if(next)return next;
  }
  for(const item of [...p.practices].reverse().sort((a,b)=>b.date.localeCompare(a.date))){
    const skill=options.find(s=>s.id===item.skillId);if(skill)return skill;
  }
  return options[0];
}
export function reviewsFor(p:Progress,date:string){
  return dueReviews(Object.entries(p.reviews).map(([skillId,review])=>({
    skillId,review,mastered:Boolean(p.mastered[skillId]),interested:!p.skipped.includes(skillId)&&skillsById.has(skillId)
  })),date);
}
