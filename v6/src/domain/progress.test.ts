import { describe, expect, test } from 'vitest';
import { catalog, skillsById } from '../data/catalog';
import { available, emptyProgress, migrateLegacy, nextExercise, reviewsFor, savePractice, suggested, canMaster } from './progress';
import type { Practice } from './models';

const old={
  master:{ride:'2026-12-15'}, skipped:['heel'],goal:'kick',
  logs:[{id:'ride',date:'2026-12-15',key:'1',clean:8,note:'control',stage:2},{id:'ollie',date:'2026-12-16',key:'2',clean:6,note:'pop'}],
  metadata:{preserved:true},
};
describe('catalog',()=>{
  test('preserves all skills, exercise guides and dependency links',()=>{
    expect(catalog).toHaveLength(47);
    expect(catalog.reduce((n,s)=>n+s.dependencies.length,0)).toBe(76);
    expect(catalog.every(s=>s.exercises.length===3)).toBe(true);
    expect(catalog.every(s=>s.dependencies.every(id=>skillsById.has(id)))).toBe(true);
    expect(skillsById.size).toBe(catalog.length);
    function visit(id:string,path:string[]=[]){
      expect(path).not.toContain(id);
      for(const dep of skillsById.get(id)!.dependencies)visit(dep,[...path,id]);
    }
    catalog.forEach(s=>visit(s.id));
  });
});
describe('migration',()=>{
  test('preserves actual history, mastery, exclusions and original snapshot without invented attempts',()=>{
    const p=migrateLegacy(old);
    expect(p.legacySnapshot).toEqual(old);
    expect(p.mastered).toEqual(old.master);
    expect(p.skipped).toEqual(old.skipped);
    expect(p.goal).toBe('kick');
    expect(p.practices.map(x=>[x.skillId,x.clean,x.attempts,x.results,x.exerciseId])).toEqual([['ride',8,10,null,'ride-3'],['ollie',6,10,null,'ollie-3']]);
    expect(p.reviews.ride?.dueOn).toBe('2026-12-16');
    expect(reviewsFor(p,'2026-12-17').map(x=>x.skillId)).toEqual(['ride']);
  });
  test('rejects malformed date or attempts instead of replacing data',()=>{
    expect(()=>migrateLegacy({...old,master:{ride:'2026-02-30'}})).toThrow();
    expect(()=>migrateLegacy({...old,logs:[{...old.logs[0],clean:11}]})).toThrow();
  });
});
describe('practice and route',()=>{
  const practice:Practice={id:'new',skillId:'ride',exerciseId:'ride-3',date:'2026-12-17',attempts:5,clean:4,results:[true,true,true,true,false],note:'',kind:'review'};
  test('suggests only available and wanted skills',()=>{
    const p=migrateLegacy(old);
    expect(suggested(p)?.id).toBe('ollie');
    expect(available(skillsById.get('kick')!,p)).toBe(false);
    expect(suggested(emptyProgress())?.id).toBe('ride');
  });
  test('review does not remove historical mastery and schedules next date',()=>{
    const p=savePractice(migrateLegacy(old),practice);
    expect(p.mastered.ride).toBe('2026-12-15');
    expect(p.reviews.ride?.dueOn).toBe('2026-12-20');
    expect(()=>savePractice(p,{...practice,id:'second'})).toThrow();
  });
  test('reject inconsistent or duplicate attempt results',()=>{
    expect(()=>savePractice(migrateLegacy(old),{...practice,clean:5})).toThrow();
    const p=savePractice(migrateLegacy(old),practice);
    expect(()=>savePractice(p,practice)).toThrow();
  });
  test('requires two different dates before mastery',()=>{
    const p=emptyProgress(),s=skillsById.get('ride')!;
    expect(nextExercise(s,p).id).toBe('ride-1');
    const a=savePractice(p,{...practice,kind:'learning'});
    expect(canMaster(s,a)).toBe(false);
    expect(canMaster(s,savePractice(a,{...practice,id:'second',kind:'learning'}))).toBe(false);
    expect(canMaster(s,savePractice(a,{...practice,id:'tomorrow',date:'2026-12-18',kind:'learning'}))).toBe(true);
  });
});
