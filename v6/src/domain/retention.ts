export type ReviewState = { intervalDays: number; dueOn: string; lastReviewedOn: string | null; lastRate: number | null };
export type ReviewResult = { date: string; clean: number; attempts: number };
const DAY = 86400000;
const intervals = [1, 3, 7, 14, 21, 30] as const;
function day(date: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Invalid calendar date');
  const t = Date.parse(date + 'T00:00:00Z');
  if (!Number.isFinite(t) || new Date(t).toISOString().slice(0, 10) !== date) throw new Error('Invalid calendar date');
  return t;
}
export function addDays(date: string, days: number): string { return new Date(day(date) + days * DAY).toISOString().slice(0, 10); }
export function initialReview(masteredOn: string): ReviewState {
  return { intervalDays: 1, dueOn: addDays(masteredOn, 1), lastReviewedOn: null, lastRate: null };
}
export function recordReview(previous: ReviewState, result: ReviewResult): ReviewState {
  const {date, clean, attempts} = result;
  day(date);
  if (!Number.isInteger(clean) || !Number.isInteger(attempts) || attempts < 5 || clean < 0 || clean > attempts) throw new Error('A review needs at least five valid attempts');
  if (previous.lastReviewedOn && date <= previous.lastReviewedOn) throw new Error('Only one scheduled review per skill per day');
  const rate = clean / attempts;
  const index = Math.max(0, intervals.findIndex(i => i >= previous.intervalDays));
  const intervalDays = rate >= .8 ? (intervals[Math.min(intervals.length - 1, index + 1)] ?? 30) : rate >= .6 ? (intervals[Math.max(0,index-1)] ?? 1) : 1;
  return { intervalDays, dueOn: addDays(date, intervalDays), lastReviewedOn: date, lastRate: rate };
}
export type ReviewCandidate = { skillId: string; mastered: boolean; interested: boolean; review: ReviewState };
export function dueReviews(candidates: readonly ReviewCandidate[], today: string, limit = 3): ReviewCandidate[] {
  day(today);
  return candidates.filter(c => c.mastered && c.interested && c.review.dueOn <= today)
    .sort((a,b) => a.review.dueOn.localeCompare(b.review.dueOn) || (a.review.lastRate ?? 1) - (b.review.lastRate ?? 1) || a.skillId.localeCompare(b.skillId)).slice(0, Math.max(0, Math.floor(limit)));
}
export function planMinutes(total: number, reviewShare: number, hasDueReviews: boolean, hasLearning: boolean) {
  if (!Number.isInteger(total) || total < 10 || total > 240 || !Number.isFinite(reviewShare) || reviewShare < 0 || reviewShare > 1) throw new Error('Invalid training preferences');
  const warmup = Math.round(total * .15), freeBase = Math.round(total * .15), flexible = total - warmup - freeBase;
  const review = hasDueReviews ? (hasLearning ? Math.round(flexible * reviewShare) : flexible) : 0;
  const learning = hasLearning ? flexible - review : 0;
  return { warmup, review, learning, free: total - warmup - review - learning };
}
