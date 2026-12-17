import { test, expect, describe } from 'vitest';
import { catalog, skillsById } from '../data/catalog';
import { emptyProgress, suggested } from './progress';
import { ancestry, routePlan, routeGraph, mapGraph, routeLevels, graphStatus, displayStatus, directSuccessors, setGoal, toggleExcluded, searchSkills } from './skillGraph';

describe('dependency graph',()=>{
  test('all includes original 47 nodes and all 76 directed connections',()=>{
    const g=mapGraph(emptyProgress(),'all',true);
    expect(g.skills).toHaveLength(47);
    expect(g.edges).toHaveLength(76);
    const ids=new Set(g.skills.map(s=>s.id));
    expect(g.edges.every(e=>ids.has(e.source)&&ids.has(e.target))).toBe(true);
  });
  test('family retains all transitive prerequisites even across families',()=>{
    const g=mapGraph(emptyProgress(),'flip',false);
    expect(g.primaryIds.size).toBe(catalog.filter(s=>s.family==='flip').length);
    expect(g.skills.some(s=>s.id==='ride')).toBe(true);
    expect(g.skills.some(s=>s.id==='pop')).toBe(true);
    const ids=new Set(g.skills.map(s=>s.id));
    expect(g.skills.every(s=>s.dependencies.every(id=>ids.has(id)))).toBe(true);
  });
  test('goal path visits prerequisites before target and groups acyclic parallel levels',()=>{
    const g=routeGraph('hard');
    expect(g.skills.map(s=>s.id)).toEqual(['ride','ollie','clean','kick','fshuv','fspop','hard']);
    const levels=routeLevels(g);
    const ranks=new Map(levels.flatMap((skills,i)=>skills.map(s=>[s.id,i] as const)));
    expect(g.edges.every(e=>ranks.get(e.source)!<ranks.get(e.target)!)).toBe(true);
    expect(ancestry(['unknown'])).toEqual([]);
    expect(directSuccessors('kick').map(s=>s.id)).toContain('hard');
  });
  test('omitted node remains if a wanted trick depends on it; omitted leaf disappears',()=>{
    const p={...emptyProgress(),skipped:['kick','laser']};
    const g=mapGraph(p,'all',false);
    expect(g.skills.some(s=>s.id==='kick')).toBe(true);
    expect(g.primaryIds.has('kick')).toBe(false);
    expect(g.skills.some(s=>s.id==='laser')).toBe(false);
    expect(mapGraph(p,'all',true).skills.some(s=>s.id==='laser')).toBe(true);
  });
  test('status distinguishes omitted mastery from lost mastery',()=>{
    const p={...emptyProgress(),mastered:{ride:'2026-12-17'},skipped:['ride']};
    expect(graphStatus(skillsById.get('ride')!,p)).toBe('skipped');
    expect(displayStatus(skillsById.get('ride')!,p)).toBe('Dominado · omitido');
    expect(graphStatus(skillsById.get('ollie')!,p)).toBe('ready');
  });
});
describe('route recommendation',()=>{
  test('target selection and today share the same next available skill',()=>{
    const p=setGoal({...emptyProgress(),mastered:{ride:'2026-12-16'}},'hard');
    const plan=routePlan('hard',p);
    expect(plan.pendingBases.map(s=>s.id)).toEqual(['ollie','clean','kick','fshuv','fspop']);
    expect(plan.ready.map(s=>s.id)).toEqual(['ollie','fshuv']);
    expect(suggested(p)?.id).toBe(plan.next?.id);
  });
  test('omitted base is not recommended and restoring it immediately makes it eligible',()=>{
    const p=setGoal({...emptyProgress(),mastered:{ride:'2026-12-16'}},'hard');
    const excluded=toggleExcluded(p,'fshuv');
    expect(routePlan('hard',excluded).omitted.map(s=>s.id)).toEqual(['fshuv']);
    expect(routePlan('hard',excluded).ready.map(s=>s.id)).not.toContain('fshuv');
    expect(routePlan('hard',toggleExcluded(excluded,'fshuv')).ready.map(s=>s.id)).toContain('fshuv');
    expect(toggleExcluded(p,'hard').goal).toBeNull();
  });
  test('previously mastered skill covers its own earlier bases without losing its recorded status',()=>{
    const p={...emptyProgress(),mastered:{kick:'2026-12-16',fspop:'2026-12-16'}};
    const plan=routePlan('hard',p);
    expect(plan.pendingBases).toEqual([]);
    expect(plan.targetReady).toBe(true);
    expect(plan.optionalCovered.map(s=>s.id)).toContain('ollie');
    expect(plan.next?.id).toBe('hard');
  });
  test('search handles accents and punctuation',()=>{
    expect(searchSkills('5050').map(s=>s.id)).toContain('fs5050');
    expect(searchSkills('kick flip').map(s=>s.id)).toContain('kick');
    expect(searchSkills('nóllie').map(s=>s.id)).toContain('nollie');
  });
});
