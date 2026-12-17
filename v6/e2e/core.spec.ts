import { test, expect } from '@playwright/test';

test('mobile: session pause, reload and resume preserves the draft and history',async({page})=>{
  await page.goto('./');
  await expect(page.getByRole('heading',{name:'Entrenamiento de hoy'})).toBeVisible();
  await page.getByRole('button',{name:'Empezar entrenamiento'}).click();
  await expect(page.getByRole('heading',{name:'Calentamiento',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Limpio',exact:true}).click();
  await page.getByRole('button',{name:'Falló',exact:true}).click();
  await page.getByRole('textbox',{name:'Nota de la serie'}).fill('Pop más recto');
  await page.getByRole('button',{name:'Pausar',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Sesión pausada'})).toBeVisible();
  await page.getByRole('link',{name:'Hoy',exact:true}).click();
  await page.reload();
  await expect(page.getByRole('link',{name:'Continuar sesión'})).toBeVisible();
  await page.getByRole('link',{name:'Continuar sesión'}).click();
  await page.getByRole('button',{name:'Retomar sesión'}).click();
  await expect(page.getByText('1 / 2',{exact:true})).toBeVisible();
  await expect(page.getByRole('textbox',{name:'Nota de la serie'})).toHaveValue('Pop más recto');
  await page.getByRole('button',{name:'Registrar serie'}).click();
  await expect(page.getByRole('status')).toHaveText('✓ Serie registrada');
  await page.getByRole('button',{name:'Completar bloque'}).click();
  await expect(page.getByRole('heading',{name:'Progresión',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Saltar bloque'}).click();
  await expect(page.getByRole('heading',{name:'Práctica libre',exact:true,level:1})).toBeVisible();
  await page.getByRole('button',{name:'Completar bloque'}).click();
  await expect(page.getByRole('heading',{name:'¡Buen trabajo!'})).toBeVisible();
  await page.getByRole('link',{name:'Progreso',exact:true}).click();
  await page.getByRole('button',{name:'Historial',exact:true}).click();
  await expect(page.getByText('1/2',{exact:true})).toBeVisible();
  await page.reload();
  await expect(page.getByText('1/2',{exact:true})).toBeVisible();
  await page.goto('./#/truco/kick');
  await expect(page.getByRole('heading',{name:'Kickflip',exact:true})).toBeVisible();
  await expect(page.getByRole('heading',{name:'Bases recomendadas'})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)).toBe(false);
});

test('migrates V5 and schedules only one review while preserving old data',async({page})=>{
  await page.addInitScript(()=>{
    localStorage.setItem('skate-progression-lab-v1',JSON.stringify({master:{ride:'2020-01-01'},logs:[{id:'ride',date:'2020-01-01',stage:2,clean:9,note:'viejo',key:'v5'}],skipped:['heel']}));
  });
  await page.goto('./');
  await expect(page.getByRole('heading',{name:'Repasos pendientes 1'})).toBeVisible();
  await page.getByRole('button',{name:'Empezar entrenamiento'}).click();
  await page.getByRole('button',{name:'Completar bloque'}).click();
  await expect(page.getByRole('heading',{name:'Repaso',exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:'Registrar serie'})).toBeDisabled();
  for(let i=0;i<5;i++)await page.getByRole('button',{name:'Limpio',exact:true}).click();
  await page.getByRole('button',{name:'Registrar serie'}).click();
  await expect(page.getByText('El repaso de hoy ya está registrado o no es elegible. Puedes seguir practicándolo libremente.')).toBeVisible();
  await page.getByRole('link',{name:'Hoy',exact:true}).click();
  await expect(page.getByText('No hay repasos programados para hoy.')).toBeVisible();
  await page.getByRole('link',{name:'Progreso',exact:true}).click();
  await page.getByRole('button',{name:'Historial',exact:true}).click();
  await expect(page.getByText('5/5',{exact:true})).toBeVisible();
  await expect(page.getByText('9/10',{exact:true})).toBeVisible();
});

test('edits session duration and skill, then saves a free practice independently',async({page})=>{
  await page.goto('./');
  await page.getByLabel('Duración de entrenamiento').selectOption('30');
  await page.getByRole('button',{name:/Editar bloque 2/}).click();
  await page.getByLabel('Truco del bloque 2').selectOption('shuv');
  await page.getByLabel('Minutos del bloque 2').fill('12');
  await page.getByRole('button',{name:'Empezar entrenamiento'}).click();
  await page.getByRole('button',{name:'Completar bloque'}).click();
  await expect(page.getByRole('heading',{name:'BS Shove-it'})).toBeVisible();
  await page.getByRole('button',{name:'Cambiar',exact:true}).click();
  await page.getByLabel('Cambiar truco').selectOption('manual');
  await expect(page.getByRole('heading',{name:'Manual',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Limpio',exact:true}).click();
  await expect(page.getByRole('button',{name:'Completar bloque'})).toBeDisabled();
  await expect(page.getByText('1 / 1',{exact:true})).toBeVisible();
  await page.reload();
  await expect(page.getByText('1 / 1',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Registrar serie'}).click();
  await expect(page.getByRole('status')).toHaveText('✓ Serie registrada');
});
