import { describe, expect, test } from 'vitest';
import { emptyProgress, migrateLegacy } from './progress';
import { progressSchema } from './models';
import { suggestedBlocks, totalMinutes, openSession, currentBlock, makeBlock, startSession, setSessionStatus, recordAttempt, undoAttempt, setDraftNote, saveSessionSeries, closeBlock, endSession, practiceKind, editCurrent, discardDraft, appendBlock } from './session';
const date='2026-12-17',now=date+'T12:00:00.000Z';
const seeded=()=>migrateLegacy({master:{ride:'2026-12-15',manual:'2026-12-15',shuv:'2026-12-14'},logs:[],skipped:['manual'],goal:'kick'});

describe('session planning',()=>{
  test('preserves Sprint 1 snapshots by defaulting new sessions to empty',()=>{
    const {sessions: ignored,...old}=emptyProgress();
    expect(progressSchema.parse(old).sessions).toEqual([]);
  });
  test('suggests warmup, eligible reviews, progression and free time within exact total',()=>{
    for(const min of [20,30,45,60,90,120]){
      const blocks=suggestedBlocks(seeded(),min,date);
      expect(totalMinutes(blocks)).toBe(min);
      expect(blocks.filter(b=>b.kind==='review').map(b=>b.skillId)).toEqual(['shuv','ride']);
      expect(blocks.some(b=>b.kind==='learning'&&b.skillId==='ollie')).toBe(true);
      expect(blocks.every(b=>b.minutes>=1)).toBe(true);
    }
  });
  test('allows custom plan but rejects two open sessions and invalid reviews',()=>{
    const p=seeded(),b=makeBlock(p,'learning',12,'ollie');
    const started=startSession(p,[b],date,now,'s');
    expect(currentBlock(openSession(started)!)?.skillId).toBe('ollie');
    expect(()=>startSession(started,[b],date,now)).toThrow();
    expect(()=>startSession(p,[makeBlock(p,'review',5,'kick')],date,now)).toThrow();
    expect(()=>startSession(p,[makeBlock(p,'free',230),makeBlock(p,'free',20)],date,now)).toThrow();
  });
});

describe('session transitions and persistence',()=>{
  test('pause retains individual draft attempts and note; save atomically links practice and clears draft',()=>{
    const p=seeded(),b=makeBlock(p,'learning',15,'ollie');
    let x=startSession(p,[b],date,now,'s');
    x=recordAttempt(x,'s',b.id,true);
    x=recordAttempt(x,'s',b.id,false);
    x=recordAttempt(x,'s',b.id,true);
    x=undoAttempt(x,'s',b.id);
    x=setDraftNote(x,'s',b.id,'Pop más recto');
    x=setSessionStatus(x,'s','paused');
    x=progressSchema.parse(JSON.parse(JSON.stringify(x)));
    expect(currentBlock(openSession(x)!)?.draft).toEqual({results:[true,false],note:'Pop más recto'});
    expect(()=>recordAttempt(x,'s',b.id,true)).toThrow();
    x=setSessionStatus(x,'s','active');
    expect(()=>closeBlock(x,'s',b.id,'done',now)).toThrow();
    x=saveSessionSeries(x,'s',b.id,date,false,'series');
    expect(x.practices[0]).toMatchObject({sessionId:'s',blockId:b.id,attempts:2,clean:1,note:'Pop más recto'});
    expect(currentBlock(openSession(x)!)?.draft.results).toEqual([]);
    x=closeBlock(x,'s',b.id,'done',now);
    expect(openSession(x)).toBeUndefined();
    expect(x.sessions[0]?.status).toBe('finished');
  });
  test('a review changes only its schedule once per day; another series is free practice',()=>{
    const p=seeded(),b=makeBlock(p,'review',10,'shuv');
    let x=startSession(p,[b],date,now,'s');
    for(let i=0;i<4;i++)x=recordAttempt(x,'s',b.id,true);
    expect(()=>saveSessionSeries(x,'s',b.id,date)).toThrow();
    x=recordAttempt(x,'s',b.id,true);
    x=saveSessionSeries(x,'s',b.id,date,false,'first');
    expect(x.reviews.shuv?.dueOn).toBe('2026-12-20');
    expect(x.mastered.shuv).toBe('2026-12-14');
    expect(practiceKind(x,b,date)).toBe('free');
    x=recordAttempt(x,'s',b.id,false);
    x=saveSessionSeries(x,'s',b.id,date,false,'second');
    expect(x.practices.map(r=>r.kind)).toEqual(['review','free']);
    expect(x.reviews.shuv?.dueOn).toBe('2026-12-20');
  });
  test('partial review can be saved as free without affecting the due date',()=>{
    const p=seeded(),b=makeBlock(p,'review',10,'ride');
    let x=startSession(p,[b],date,now,'s');
    x=recordAttempt(x,'s',b.id,true);
    x=saveSessionSeries(x,'s',b.id,date,true,'free');
    expect(x.reviews.ride).toEqual(p.reviews.ride);
    expect(x.practices[0]?.kind).toBe('free');
  });
  test('changes current skill and adds free blocks; refuses to lose an active draft',()=>{
    const p=seeded(),b=makeBlock(p,'free',10);
    let x=startSession(p,[b],date,now,'s');
    x=editCurrent(x,'s',b.id,{skillId:'kick'});
    expect(currentBlock(openSession(x)!)?.skillId).toBe('kick');
    x=recordAttempt(x,'s',b.id,false);
    expect(()=>editCurrent(x,'s',b.id,{skillId:'ollie'})).toThrow();
    expect(()=>endSession(x,'s',now)).toThrow();
    x=discardDraft(x,'s',b.id);
    x=appendBlock(x,'s',makeBlock(x,'free',5,'ride'));
    x=closeBlock(x,'s',b.id,'skipped',now);
    expect(currentBlock(openSession(x)!)?.skillId).toBe('ride');
    x=endSession(x,'s',now);
    expect(x.sessions[0]?.blocks.map(b=>b.status)).toEqual(['skipped','skipped']);
    expect(x.sessions[0]?.status).toBe('finished');
  });
});

test('the next learning block follows the actual exercise progression',()=>{
  const p=emptyProgress(),a=makeBlock(p,'warmup',5,'ride'),b=makeBlock(p,'learning',15,'ride');
  let x=startSession(p,[a,b],date,now,'s');
  for(let i=0;i<5;i++)x=recordAttempt(x,'s',a.id,true);
  x=saveSessionSeries(x,'s',a.id,date,false,'series');
  x=closeBlock(x,'s',a.id,'done',now);
  expect(currentBlock(openSession(x)!)?.exerciseId).toBe('ride-2');
});
