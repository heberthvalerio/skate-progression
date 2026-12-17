import { z } from 'zod';
import { skillSchema } from '../domain/models';
import data from './catalog.json';

export const catalog = z.array(skillSchema).parse(data);
export const skillsById = new Map(catalog.map(skill=>[skill.id,skill]));
export const families = {base:'Fundamentos',rotation:'Rotaciones',flip:'Flips',grind:'Grinds',slide:'Slides',balance:'Balance / Fakie'} as const;
