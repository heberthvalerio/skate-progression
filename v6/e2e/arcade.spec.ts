import { test,expect } from '@playwright/test';

test('SKATE demo can pause, reload, lose with five letters and stay out of real records',async({page})=>{
  await page.goto('./#/arcade');
  await expect(page.getByRole('heading',{name:'Arcade',exact:true})).toBeVisible();
  await page.getByRole('button',{name:/S\.K\.A\.T\.E\./}).click();
  await expect(page.getByRole('checkbox',{name:'Modo demostración'})).toBeChecked();
  await page.getByLabel('Dificultad').selectOption('hard');
  await page.getByRole('button',{name:/Iniciar demostración/}).click();
  await expect(page.locator('.skate-letters .letter-lost')).toHaveCount(0);
  await page.getByRole('button',{name:'Falló',exact:true}).click();
  await expect(page.locator('.skate-letters .letter-lost')).toHaveCount(1);
  await page.getByRole('button',{name:'Pausar',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Partida pausada'})).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading',{name:'Partida pausada'})).toBeVisible();
  await page.getByRole('button',{name:'Retomar',exact:true}).click();
  for(let i=0;i<4;i++){await page.getByRole('button',{name:'Falló',exact:true}).click();await expect(page.locator('.skate-letters .letter-lost')).toHaveCount(i+2);}
  await expect(page.getByRole('heading',{name:'Fin del juego'})).toBeVisible();
  await page.getByRole('button',{name:'Volver a Arcade'}).click();
  await expect(page.locator('.arcade-overview').getByText('0',{exact:true})).toHaveCount(3);
  await page.getByRole('button',{name:/Mis récords/}).click();
  await expect(page.getByText('Todavía no hay partidas guardadas.')).toBeVisible();
  await page.getByRole('checkbox',{name:'Mostrar demostraciones'}).check();
  await expect(page.getByRole('button',{name:/S\.K\.A\.T\.E\..*Demostración/})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)).toBe(false);
});

test('real consistency game selects mastered tricks and contributes only to arcade records',async({page})=>{
  await page.addInitScript(()=>localStorage.setItem('skate-progression-lab-v1',JSON.stringify({master:{ride:'2026-12-01',ollie:'2026-12-02',kick:'2026-12-03'},skipped:['kick'],logs:[]})));
  await page.goto('./#/arcade?juego=consistency');
  await expect(page.getByRole('checkbox',{name:'Modo demostración'})).not.toBeChecked();
  await expect(page.getByLabel('Truco del desafío').locator('option')).toHaveCount(2);
  await page.getByLabel('Truco del desafío').selectOption('ollie');
  await page.getByRole('button',{name:/Empezar partida/}).click();
  for(let i=0;i<3;i++){await page.getByRole('button',{name:'Limpio',exact:true}).click();if(i<2)await expect(page.locator('.round-pips .pip-clean')).toHaveCount(i+1);}
  await expect(page.getByRole('heading',{name:'¡Desafío superado!'})).toBeVisible();
  await page.getByRole('button',{name:'Volver a Arcade'}).click();
  await expect(page.locator('.arcade-overview').getByText('1',{exact:true})).toBeVisible();
  await page.getByRole('link',{name:'Progreso',exact:true}).click();
  await page.getByRole('button',{name:'Historial',exact:true}).click();
  await expect(page.getByText('Aún no has registrado series.')).toBeVisible();
});

test('freestyle timer saves ratings and finishes on expiry',async({page})=>{
  await page.clock.install({time:new Date('2026-12-17T12:00:00Z')});
  await page.goto('./#/arcade?juego=freestyle&demo=1');
  await page.getByLabel('Duración del juego').selectOption('1');
  await page.getByRole('button',{name:/Iniciar demostración/}).click();
  await page.getByRole('button',{name:'Calificación 5 de 5'}).click();
  await page.getByRole('button',{name:/Registrar intento/}).click();
  await expect(page.locator('.arcade-scoreboard').getByText('1/1')).toBeVisible();
  await page.getByRole('button',{name:'Pausar',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Partida pausada'})).toBeVisible();
  const pausedTime=await page.locator('.arcade-timer strong').innerText();
  await page.clock.fastForward(90000);
  await expect(page.locator('.arcade-timer strong')).toHaveText(pausedTime);
  await page.getByRole('button',{name:'Retomar',exact:true}).click();
  await expect(page.getByRole('button',{name:'Pausar',exact:true})).toBeEnabled();
  await page.clock.fastForward(65000);
  await expect(page.getByRole('heading',{name:'Tiempo terminado'})).toBeVisible();
  await expect(page.getByText('5.0/5')).toBeVisible();
});
