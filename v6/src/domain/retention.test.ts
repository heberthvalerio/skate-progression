import { test } from 'vitest';
import { initialReview, recordReview, dueReviews, planMinutes, addDays } from './retention.js';
function equal(actual: unknown, expected: unknown, name: string) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) throw new Error(name + ': ' + JSON.stringify(actual));
}
test('retention intervals and time planning', () => {
const initial = initialReview('2026-12-16');
equal(initial.dueOn, '2026-12-17', 'first review');
const good = recordReview(initial,{date:'2026-12-17',clean:8,attempts:10});
equal(good.intervalDays,3,'successful review');
equal(good.dueOn,'2026-12-20','next due');
equal(recordReview(good,{date:'2026-12-20',clean:3,attempts:10}).intervalDays,1,'weak result');
equal(recordReview(good,{date:'2026-12-20',clean:7,attempts:10}).intervalDays,1,'moderate result');
equal(dueReviews([{skillId:'a',mastered:true,interested:false,review:initial},{skillId:'b',mastered:true,interested:true,review:initial},{skillId:'c',mastered:false,interested:true,review:initial}], '2026-12-17').map(c=>c.skillId),['b'],'eligible reviews');
equal(planMinutes(60,.3,true,true),{warmup:9,review:13,learning:29,free:9},'balanced plan');
equal(planMinutes(60,.3,false,true),{warmup:9,review:0,learning:42,free:9},'nothing due');
equal(planMinutes(60,.3,false,false),{warmup:9,review:0,learning:0,free:51},'free practice');
equal(addDays('2026-12-31',1),'2027-01-01','year rollover');
let rejected = false;try{recordReview(good,{date:'2026-12-17',clean:8,attempts:10})}catch{rejected=true}equal(rejected,true,'same day');
rejected=false;try{recordReview(good,{date:'2026-12-20',clean:1,attempts:1})}catch{rejected=true}equal(rejected,true,'small sample');
console.log('12 retention assertions passed');


});
