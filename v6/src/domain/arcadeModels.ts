import { z } from 'zod';
export const arcadeModes=['time','boss','freestyle','skate','consistency','roulette','streak','bingo','line','comeback','personal','daily'] as const;
export const arcadeModeSchema=z.enum(arcadeModes);
export type ArcadeMode=z.infer<typeof arcadeModeSchema>;
export const roundSchema=z.object({
  skillIds:z.array(z.string().min(1)).min(1).max(3),exerciseId:z.string().nullable(),
  target:z.number().int().min(1).max(10),limit:z.number().int().min(1).max(10),
  results:z.array(z.boolean()).max(10),rating:z.number().int().min(1).max(5).nullable(),
  status:z.enum(['pending','passed','failed','skipped']),
  group:z.number().int().min(1).max(200),
}).superRefine((r,ctx)=>{
  if(r.target>r.limit||r.results.length>r.limit)ctx.addIssue({code:'custom',message:'Ronda inválida'});
  const clean=r.results.filter(Boolean).length;
  if(r.status==='passed'&&clean<r.target||r.status==='failed'&&r.results.length!==r.limit||r.status==='pending'&&(clean>=r.target||r.results.length>=r.limit))ctx.addIssue({code:'custom',message:'Resultado de ronda incoherente'});
});
export type ArcadeRound=z.infer<typeof roundSchema>;
export const gameSchema=z.object({
  id:z.string().min(1),mode:arcadeModeSchema,demo:z.boolean(),date:z.iso.date(),startedAt:z.iso.datetime(),
  endedAt:z.iso.datetime().nullable(),status:z.enum(['active','paused','finished']),
  outcome:z.enum(['won','lost','completed','time','stopped']).nullable(),
  pool:z.array(z.string().min(1)).min(1).max(47),
  rounds:z.array(roundSchema).max(200),
  difficulty:z.enum(['easy','normal','hard','survival']),
  endless:z.boolean(),durationMs:z.number().int().nonnegative().max(30*60*1000),elapsedMs:z.number().int().nonnegative(),
  runningSince:z.number().int().nonnegative().nullable(),
}).superRefine((g,ctx)=>{
  const invalid=(g.status==='finished')!==Boolean(g.endedAt)||(g.status==='finished')!==Boolean(g.outcome)||(g.status==='active')!==(g.runningSince!==null)||new Set(g.pool).size!==g.pool.length;
  if(invalid)ctx.addIssue({code:'custom',message:'Estado de partida incoherente'});
  if(g.mode!=='freestyle'&&!g.rounds.length)ctx.addIssue({code:'custom',message:'Partida sin rondas'});
  if(g.status==='finished'&&g.rounds.some(r=>r.status==='pending'))ctx.addIssue({code:'custom',message:'Partida con rondas pendientes'});
});
export type ArcadeGame=z.infer<typeof gameSchema>;
