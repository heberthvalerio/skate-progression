import { test, expect } from '@playwright/test';

test('mobile: session, navigation, persistence and GitHub Pages deep link',async({page})=>{
  await page.goto('./');
  await expect(page.getByRole('heading',{name:'A patinar.'})).toBeVisible();
  await expect(page.getByRole('heading',{name:'Rodar, girar y frenar'})).toBeVisible();
  await page.getByRole('link',{name:'Empezar entrenamiento'}).click();
  await expect(page.getByRole('heading',{name:'Entrenar'})).toBeVisible();
  await page.getByRole('button',{name:'Limpio',exact:true}).click();
  await page.getByRole('button',{name:'Falló',exact:true}).click();
  await page.getByRole('button',{name:'Guardar serie'}).click();
  await expect(page.getByRole('status')).toHaveText('Serie guardada.');
  await page.getByRole('link',{name:'Progreso',exact:true}).click();
  await expect(page.getByText('1/2',{exact:true})).toBeVisible();
  await page.reload();
  await expect(page.getByText('1/2',{exact:true})).toBeVisible();
  await page.goto('./#/truco/kick');
  await expect(page.getByRole('heading',{name:'Kickflip',exact:true})).toBeVisible();
  await expect(page.getByRole('heading',{name:'Bases recomendadas'})).toBeVisible();
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth);
  expect(overflow).toBe(false);
});

test('migrates V5 and schedules only one review while preserving old data',async({page})=>{
  await page.addInitScript(()=>{
    // Seed before first V6 load; file tests also cover actual V5 IndexedDB.
    localStorage.setItem('skate-progression-lab-v1',JSON.stringify({master:{ride:'2020-01-01'},logs:[{id:'ride',date:'2020-01-01',stage:2,clean:9,note:'viejo',key:'v5'}],skipped:['heel']}));
  });
  await page.goto('./');
  await expect(page.getByRole('heading',{name:'Repasos pendientes 1'})).toBeVisible();
  await page.getByRole('link',{name:/Rodar, girar y frenar.*Primer repaso/}).click();
  await expect(page.getByRole('button',{name:'Guardar serie'})).toBeDisabled();
  for(let i=0;i<5;i++)await page.getByRole('button',{name:'Limpio',exact:true}).click();
  await page.getByRole('button',{name:'Guardar serie'}).click();
  await page.getByRole('link',{name:'Hoy',exact:true}).click();
  await expect(page.getByText('No hay repasos programados para hoy.')).toBeVisible();
  await page.getByRole('link',{name:'Progreso',exact:true}).click();
  await expect(page.getByText('5/5',{exact:true})).toBeVisible();
  await expect(page.getByText('9/10',{exact:true})).toBeVisible();
});
