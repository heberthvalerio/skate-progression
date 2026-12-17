import { z } from 'zod';

export const calendarDate = z.iso.date();
const id = z.string().min(1);
export const exerciseSchema = z.object({ id, title: z.string(), instruction: z.string() });
export const skillSchema = z.object({
  id, name: z.string(), family: z.enum(['base','rotation','flip','grind','slide','balance']),
  dependencies: z.array(id), exercises: z.array(exerciseSchema).min(1),
  videos: z.array(z.object({ title: z.string(), url: z.url() })),
});
export type Skill = z.infer<typeof skillSchema>;
export const reviewSchema = z.object({
  intervalDays: z.number().int().positive(), dueOn: calendarDate,
  lastReviewedOn: calendarDate.nullable(), lastRate: z.number().min(0).max(1).nullable(),
});
const legacyLogSchema = z.object({
  id, date: calendarDate, key: id, clean: z.number().int().min(0).max(10),
  note: z.string(), stage: z.number().int().min(0).max(2).optional(),
}).passthrough();
export const legacySchema = z.object({
  master: z.record(id, calendarDate), logs: z.array(legacyLogSchema),
  skipped: z.array(id).optional(), goal: id.optional().nullable(),
}).passthrough();
export const practiceSchema = z.object({
  id, skillId: id, exerciseId: id.nullable(), date: calendarDate,
  kind: z.enum(['learning','review','free','legacy']),
  attempts: z.number().int().positive(), clean: z.number().int().nonnegative(),
  results: z.array(z.boolean()).nullable(),
  note: z.string(),
}).superRefine((s,ctx)=>{
  if(s.clean>s.attempts || (s.results && (s.results.length!==s.attempts || s.results.filter(Boolean).length!==s.clean))) {
    ctx.addIssue({ code:'custom', message:'Los resultados no coinciden con la serie' });
  }
});
export type Practice = z.infer<typeof practiceSchema>;
export const progressSchema = z.object({
  version: z.literal(1),
  mastered: z.record(id, calendarDate), skipped: z.array(id),
  goal: id.nullable(), practices: z.array(practiceSchema),
  reviews: z.record(id, reviewSchema),
  legacySnapshot: legacySchema.nullable(),
});
export type Progress = z.infer<typeof progressSchema>;

export function today(): string {
  const now = new Date();
  return [now.getFullYear(), String(now.getMonth()+1).padStart(2,'0'), String(now.getDate()).padStart(2,'0')].join('-');
}
