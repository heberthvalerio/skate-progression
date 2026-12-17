import { describe, expect, it } from 'vitest';
import { emptyProgress } from './progress';
import { progressSchema, type Progress } from './models';
import { arcadeModes, type ArcadeMode } from './arcadeModels';
import { arcadeSuggestions, currentRoundIndex, drawDeck, endGame, failedLetters, gameTotals, openGame, personalBest, realGames, recordFreestyle, recordGameAttempt, records, remaining, setGamePaused, skipGameRound, startGame, usableSkills, wonBingo, type GameConfig } from './arcade';
const date='2026-12-17',start=Date.parse(date+'T12:00:00Z');
const base=():Progress=>({...emptyProgress(),mastered:{ride:'2026-12-01',ollie:'2026-12-02',clean:'2026-12-03',shuv:'2026-12-04',kick:'2026-12-05',fs5050:'2026-12-06'},skipped:['kick']});
const cfg=(mode:ArcadeMode,override:Partial<GameConfig>={}):GameConfig=>({mode,pool:['ride','ollie','clean','shuv'],demo:false,minutes:1,count:5,groups:2,groupSize:2,difficulty:'normal',skillId:'ride',bossId:'o5',surface:'flat',...override});
const startMode=(mode:ArcadeMode,override:Partial<GameConfig>={},p=base())=>startGame(p,cfg(mode,override),date,start,'game',()=>.25);
const active=(p:Progress)=>openGame(p)!;
const last=(p:Progress)=>p.arcadeGames.at(-1)!;
const attempt=(p:Progress,clean:boolean,at=start+1000,i=currentRoundIndex(active(p)))=>recordGameAttempt(p,active(p).id,i,clean,at,()=>.25);
describe('Arcade',()=>{
  it('migrates older snapshots without inventing games',()=>{
    const {arcadeGames,...old}=base();
    expect(progressSchema.parse(old).arcadeGames).toEqual([]);
  });
  it('all twelve modes start valid games',()=>{
    for(const mode of arcadeModes)expect(progressSchema.safeParse(startMode(mode)).success,mode).toBe(true);
  });
  it('only selects mastered, included and surface-eligible tricks',()=>{
    expect(usableSkills(base(),'skate','flat').map(s=>s.id).sort()).toEqual(['clean','ollie','ride','shuv']);
    expect(()=>startMode('skate',{pool:['kick']})).toThrow();
    expect(()=>startMode('skate',{pool:['fs5050']})).toThrow();
    expect(usableSkills(base(),'skate','all').some(s=>s.id==='fs5050')).toBe(true);
  });
  it('repeats only after exhausting the pool and avoids boundary repeats',()=>{
    const deck=drawDeck(['a','b','c'],9,()=>.3);
    for(let i=0;i<9;i+=3)expect(new Set(deck.slice(i,i+3)).size).toBe(3);
    expect(deck[2]).not.toBe(deck[3]);expect(deck[5]).not.toBe(deck[6]);
  });
  it('SKATE gives one letter after a failed round, not every attempt',()=>{
    let p=startMode('skate');p=attempt(p,false);expect(failedLetters(active(p))).toBe(0);
    p=attempt(p,false);expect(failedLetters(active(p))).toBe(1);
    p=attempt(p,true);expect(failedLetters(active(p))).toBe(1);
    p=skipGameRound(p,'game',currentRoundIndex(active(p)),start+1000);expect(failedLetters(active(p))).toBe(1);
    expect(gameTotals(active(p)).skipped).toBe(1);
  });
  it('SKATE loses at five letters and wins when finite deck is completed',()=>{
    let p=startMode('skate',{difficulty:'hard'});for(let j=0;j<5;j++)p=attempt(p,false);
    expect(last(p).outcome).toBe('lost');expect(failedLetters(last(p))).toBe(5);expect(openGame(p)).toBeUndefined();
    p=startMode('skate',{difficulty:'easy'});for(let j=0;j<5;j++)p=attempt(p,true);
    expect(last(p).outcome).toBe('won');
  });
  it('survival continues, cycles without repetition and ends at five letters',()=>{
    let p=startMode('skate',{difficulty:'survival'});for(let j=0;j<4;j++)p=attempt(p,true);
    expect(new Set(active(p).rounds.slice(0,4).map(r=>r.skillIds[0])).size).toBe(4);
    for(let j=0;j<5;j++)p=attempt(p,false);expect(last(p).outcome).toBe('lost');
  });
  it('timer uses elapsed wall time, freezes when paused, rejects post-expiry attempts',()=>{
    let p=startMode('time');p=setGamePaused(p,'game',true,start+15000);
    expect(remaining(active(p),start+100000)).toBe(45000);
    expect(()=>attempt(p,true,start+100000)).toThrow();
    p=setGamePaused(p,'game',false,start+100000);
    expect(remaining(active(p),start+110000)).toBe(35000);
    p=attempt(p,true,start+146000);expect(last(p).outcome).toBe('time');expect(gameTotals(last(p)).attempts).toBe(0);
  });
  it('boss groups lead to a progressive exercise and can complete all rounds',()=>{
    let p=startMode('boss');expect(active(p).rounds.map(r=>r.group)).toEqual([1,1,2,2,3]);
    expect(active(p).rounds.at(-1)).toMatchObject({skillIds:['o5'],exerciseId:'o5-1'});
    for(let j=0;j<5;j++)p=attempt(p,true);expect(last(p).outcome).toBe('won');
    expect(p.mastered.o5).toBeUndefined();
  });
  it('freestyle stores independent ratings and outcomes and resumes after pause',()=>{
    let p=startMode('freestyle');p=recordFreestyle(p,'game','ride',false,4,start+1000);
    p=setGamePaused(p,'game',true,start+2000);expect(()=>recordFreestyle(p,'game','ride',true,5,start+3000)).toThrow();
    p=setGamePaused(p,'game',false,start+4000);p=recordFreestyle(p,'game','ollie',true,2,start+5000);
    p=endGame(p,'game',start+6000);expect(gameTotals(last(p))).toMatchObject({attempts:2,clean:1,rating:3});
    expect(p.practices).toEqual([]);
  });
  it('consistency passes at 3 clean attempts and personal best uses the full 10',()=>{
    let p=startMode('consistency');for(const clean of [true,false,true,true])p=attempt(p,clean);
    expect(last(p).outcome).toBe('won');expect(gameTotals(last(p)).clean).toBe(3);
    p=startMode('personal');for(let j=0;j<10;j++)p=attempt(p,j<7);
    expect(last(p).outcome).toBe('completed');expect(personalBest(p,'ride')).toBe(7);
  });
  it('Bingo is won by any completed line and does not require all 9',()=>{
    let p=startMode('bingo');for(const i of [0,4,8])p=attempt(p,true,start+1000,i);
    expect(wonBingo(last(p))).toBe(true);expect(last(p).outcome).toBe('won');expect(gameTotals(last(p)).passed).toBe(3);
  });
  it('streak ends on first failure and line tracks the whole sequence only',()=>{
    let p=startMode('streak');p=attempt(p,true);p=attempt(p,true);p=attempt(p,false);
    expect(gameTotals(last(p)).bestStreak).toBe(2);
    p=startMode('line');expect(new Set(active(p).rounds[0]!.skillIds).size).toBe(3);p=attempt(p,true);
    expect(gameTotals(last(p)).attempts).toBe(1);expect(arcadeSuggestions(p,date)).toEqual([]);
  });
  it('daily has reproducible selection and comeback sorts oldest practice first',()=>{
    const a=active(startMode('daily')).rounds.map(r=>r.skillIds),b=active(startMode('daily')).rounds.map(r=>r.skillIds);
    expect(a).toEqual(b);
    let p=base();p={...p,practices:[{id:'log',skillId:'ride',exerciseId:'ride-3',date:'2026-12-16',kind:'free',attempts:1,clean:1,results:[true],note:''}]};
    expect(active(startMode('comeback',{},p)).rounds.map(r=>r.skillIds[0])).toEqual(['ollie','clean','shuv','ride']);
  });
  it('demo does not enter real records or recommendations; real games never alter reviews or mastery',()=>{
    let p=startMode('skate',{demo:true,pool:['ride'],difficulty:'hard'});for(let j=0;j<5;j++)p=attempt(p,false);
    expect(realGames(p)).toEqual([]);expect(records(p,'skate').games).toBe(0);expect(arcadeSuggestions(p,date)).toEqual([]);
    p=startMode('skate',{pool:['ride'],difficulty:'hard'});const previous={mastered:p.mastered,reviews:p.reviews,practices:p.practices};for(let j=0;j<5;j++)p=attempt(p,false);
    expect(arcadeSuggestions(p,date)).toEqual([{id:'ride',attempts:5,clean:0}]);
    expect({mastered:p.mastered,reviews:p.reviews,practices:p.practices}).toEqual(previous);
  });
});
