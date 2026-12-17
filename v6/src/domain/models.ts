import { z } from 'zod';
import { gameSchema } from './arcadeModels';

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
  sessionId: id.optional(), blockId: id.optional(),
}).superRefine((s,ctx)=>{
  if(s.clean>s.attempts || (s.results && (s.results.length!==s.attempts || s.results.filter(Boolean).length!==s.clean))) {
    ctx.addIssue({ code:'custom', message:'Los resultados no coinciden con la serie' });
  }
});
export type Practice = z.infer<typeof practiceSchema>;
export const blockKindSchema = z.enum(['warmup','review','learning','free']);
export const draftSchema = z.object({ results: z.array(z.boolean()), note: z.string() });
export const sessionBlockSchema = z.object({
  id, kind: blockKindSchema, skillId: id.nullable(), exerciseId: id.nullable(),
  minutes: z.number().int().min(1).max(240),
  status: z.enum(['pending','done','skipped']),
  draft: draftSchema,
});
export type SessionBlock = z.infer<typeof sessionBlockSchema>;
export type BlockKind = z.infer<typeof blockKindSchema>;
export const sessionSchema = z.object({
  id, date: calendarDate, startedAt: z.iso.datetime(), endedAt: z.iso.datetime().nullable(),
  status: z.enum(['active','paused','finished']),
  blocks: z.array(sessionBlockSchema).min(1).max(24),
}).superRefine((s,ctx)=>{
  if(new Set(s.blocks.map(b=>b.id)).size!==s.blocks.length || s.blocks.reduce((n,b)=>n+b.minutes,0)>240)ctx.addIssue({code:'custom',message:'Plan de sesión inválido'});
  if((s.status==='finished')!==Boolean(s.endedAt)|| (s.status==='finished')===s.blocks.some(b=>b.status==='pending'))ctx.addIssue({code:'custom',message:'Estado de sesión incoherente'});
  if(s.blocks.some(b=>b.status!=='pending'&&(b.draft.results.length>0||b.draft.note.length>0)))ctx.addIssue({code:'custom',message:'Hay un borrador en un bloque cerrado'});
});
export type Session = z.infer<typeof sessionSchema>;
export const progressSchema = z.object({
  version: z.literal(1),
  mastered: z.record(id, calendarDate), skipped: z.array(id),
  goal: id.nullable(), practices: z.array(practiceSchema),
  reviews: z.record(id, reviewSchema),
  legacySnapshot: legacySchema.nullable(),
  sessions: z.array(sessionSchema).default([]),
  arcadeGames: z.array(gameSchema).default([]),
}).superRefine((p,ctx)=>{
  if(p.arcadeGames.filter(g=>g.status!=='finished').length>1||new Set(p.arcadeGames.map(g=>g.id)).size!==p.arcadeGames.length)ctx.addIssue({code:'custom',message:'Partidas duplicadas o simultáneas'});
  if(p.sessions.filter(s=>s.status!=='finished').length>1||new Set(p.sessions.map(s=>s.id)).size!==p.sessions.length)ctx.addIssue({code:'custom',message:'Sesiones duplicadas o simultáneas'});
});
export type Progress = z.infer<typeof progressSchema>;

export function today(): string {
  const now = new Date();
  return [now.getFullYear(), String(now.getMonth()+1).padStart(2,'0'), String(now.getDate()).padStart(2,'0')].join('-');
}
