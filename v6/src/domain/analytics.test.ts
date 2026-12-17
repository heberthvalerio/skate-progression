import { describe, expect, it } from 'vitest';
import { emptyProgress } from './progress';
import { activityIndex, allReviews, calendarCells, dailyTotals, isActiveDay, practiceDays, practiceFilter, practiceTotals, shiftMonth } from './analytics';
import type { Practice, Progress, Session } from './models';
const series=(id:string,date:string,clean:number,attempts:number,skillId='ollie',exerciseId='a'):Practice=>({id,date,clean,attempts,skillId,exerciseId,kind:'learning',note:'',results:null});
const p=(rows:Practice[]=[]):Progress=>({...emptyProgress(),practices:rows});
describe('calendar and analytics',()=>{
  it('starts on Monday and includes leap day',()=>{
    const cells=calendarCells('2024-02-16');
    expect(cells[0]).toBe('2024-01-29');expect(cells).toContain('2024-02-29');expect(cells.at(-1)).toBe('2024-03-03');
  });
  it('handles six weeks and month rollover, without time zone offsets',()=>{
    expect(calendarCells('2026-08-01')).toHaveLength(42);
    expect(shiftMonth('2026-12-01',1)).toBe('2027-01-01');
    expect(shiftMonth('2026-01-01',-1)).toBe('2025-12-01');
  });
  it('weights the rate by attempts and leaves an empty rate unknown',()=>{
    const result=practiceTotals([series('a','2026-12-16',1,1),series('b','2026-12-16',2,9)]);
    expect(result).toEqual({attempts:10,clean:3,series:2,days:1,rate:.3});
    expect(practiceTotals([]).rate).toBeNull();
  });
  it('filters by inclusive dates, skill and exercise, excluding future records',()=>{
    const rows=[series('a','2026-12-10',1,1),series('b','2026-12-11',1,1),series('c','2026-12-17',1,1,'kick'),series('d','2026-12-18',1,1),series('e','2026-12-17',1,1,'ollie','b')];
    expect(practiceFilter(rows,'7','2026-12-17','ollie','a').map(r=>r.id)).toEqual(['b']);
    expect(practiceFilter(rows,'all','2026-12-17').map(r=>r.id)).toEqual(['a','b','c','e']);
  });
  it('groups same-day series in chronological order including legacy data',()=>{
    const rows=[series('c','2026-12-17',2,3),{...series('b','2026-12-15',8,10),kind:'legacy' as const},series('a','2026-12-17',1,1)];
    expect(dailyTotals(rows).map(d=>[d.date,d.attempts,d.clean])).toEqual([['2026-12-15',10,8],['2026-12-17',4,3]]);
  });
  it('only schedules interested mastered skills, even with a missing review row',()=>{
    const data={...p(),mastered:{ride:'2026-12-01',ollie:'2026-12-05',kick:'2026-12-09',unknown:'2026-12-10'},skipped:['kick']};
    expect(allReviews(data).map(r=>[r.skillId,r.review.dueOn])).toEqual([['ride','2026-12-02'],['ollie','2026-12-06']]);
  });
  it('keeps mastery, series and the current review schedule separate',()=>{
    const data={...p([series('a','2026-12-02',1,2)]),mastered:{ollie:'2026-12-01'}};
    const index=activityIndex(data);
    expect(index.get('2026-12-01')?.mastered).toEqual(['ollie']);
    expect(index.get('2026-12-02')?.reviews.map(r=>r.skillId)).toEqual(['ollie']);
    expect(practiceDays(index,'2026-12-01','2026-12-31')).toBe(1);
  });
  it('counts completed training blocks, not unstarted drafts or all-skipped sessions',()=>{
    const session=(id:string,date:string,status:'pending'|'done'|'skipped'):Session=>({id,date,startedAt:date+'T08:00:00.000Z',endedAt:null,status:'active',blocks:[{id:'b',kind:'warmup',skillId:null,exerciseId:null,minutes:10,status,draft:{results:[],note:''}}]});
    const index=activityIndex({...p(),sessions:[session('a','2026-12-01','pending'),session('b','2026-12-02','done'),session('c','2026-12-03','skipped')]});
    expect(isActiveDay(index.get('2026-12-01'))).toBe(false);
    expect(practiceDays(index,'2026-12-01','2026-12-31')).toBe(1);
  });
});
