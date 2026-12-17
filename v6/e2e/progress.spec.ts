import { test, expect } from '@playwright/test';

const date=new Date('2026-12-17T12:00:00Z');
test('calendar shows actual activity, milestones and the current review schedule',async({page})=>{
  await page.clock.setFixedTime(date);
  await page.addInitScript(()=>localStorage.setItem('skate-progression-lab-v1',JSON.stringify({
    master:{ride:'2026-12-10',ollie:'2026-12-17',kick:'2026-12-15'},
    skipped:['kick'],logs:[
      {id:'ride',date:'2026-12-16',stage:2,clean:6,note:'Frenar suave',key:'v5-1'},
      {id:'ollie',date:'2026-12-17',stage:0,clean:4,note:'Con gomas',key:'v5-2'}
    ]
  })));
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('./#/progreso');
  await expect(page.getByRole('heading',{name:'Tu progreso'})).toBeVisible();
  const day=page.getByRole('region',{name:'Actividad del día'});
  await expect(day.getByRole('heading',{name:/Hoy.*17 de diciembre/})).toBeVisible();
  await expect(day.getByText('Con gomas')).toBeVisible();
  await expect(day.getByRole('heading',{name:'Trucos dominados'})).toBeVisible();
  await expect(day.getByText(/Vencido/)).toBeVisible();
  await expect(day.getByRole('link',{name:'Repasar →'})).toHaveCount(1);
  await page.getByRole('button',{name:/16 de diciembre de 2026.*Práctica/}).click();
  await expect(day.getByText('Frenar suave')).toBeVisible();
  await page.getByRole('button',{name:'Mes anterior'}).click();
  await expect(page.getByRole('heading',{name:'noviembre de 2026'})).toBeVisible();
  await page.getByRole('button',{name:'Hoy',exact:true}).click();
  await expect(day.getByText('Con gomas')).toBeVisible();
  await day.getByRole('link',{name:'Repasar →'}).click();
  await expect(page.getByRole('heading',{name:'Rodar, girar y frenar'})).toBeVisible();
  for(let i=0;i<5;i++)await page.getByRole('button',{name:'Limpio',exact:true}).click();
  await page.getByRole('button',{name:'Guardar serie'}).click();
  await expect(page.getByRole('status')).toHaveText('Serie guardada.');
  await page.getByRole('link',{name:'Progreso',exact:true}).click();
  await expect(day.getByRole('heading',{name:'Repasos pendientes'})).toHaveCount(0);
  await expect(page.getByRole('button',{name:/20 de diciembre de 2026.*repaso pendiente/})).toBeVisible();
  await page.getByRole('button',{name:/20 de diciembre de 2026.*repaso pendiente/}).click();
  await expect(day.getByRole('heading',{name:'Repasos programados'})).toBeVisible();
  await expect(day.getByRole('link',{name:'Repasar →'})).toHaveCount(0);
  await page.reload();
  await expect(day.getByRole('heading',{name:'20 de diciembre'})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)).toBe(false);
  expect(errors).toEqual([]);
});

test('statistics use real attempts, period and exercise filters, and link skill details',async({page})=>{
  await page.clock.setFixedTime(date);
  await page.addInitScript(()=>localStorage.setItem('skate-progression-lab-v1',JSON.stringify({master:{},logs:[
    {id:'ollie',date:'2026-12-01',stage:0,clean:9,note:'Anterior',key:'aa'},
    {id:'ollie',date:'2026-12-17',stage:0,clean:6,note:'Preparación',key:'bb'},
    {id:'ollie',date:'2026-12-17',stage:1,clean:2,note:'Movimiento',key:'cc'},
    {id:'kick',date:'2026-12-16',stage:0,clean:1,note:'Otro truco',key:'dd'}
  ]})));
  await page.goto('./#/progreso?vista=estadisticas&truco=ollie');
  const metrics=page.locator('.analytics-metrics');
  await expect(metrics.getByText('17/30')).toBeVisible();
  await expect(metrics.getByText('57%')).toBeVisible();
  await page.getByRole('button',{name:'7 días',exact:true}).click();
  await expect(metrics.getByText('8/20')).toBeVisible();
  await expect(metrics.getByText('40%')).toBeVisible();
  await page.getByLabel('Ejercicio de estadísticas').selectOption({label:'Preparación'});
  await expect(metrics.getByText('6/10')).toBeVisible();
  await expect(metrics.getByText('60%')).toBeVisible();
  await page.getByLabel('Truco de estadísticas').selectOption('heel');
  await expect(metrics.getByText('—',{exact:true})).toBeVisible();
  await expect(page.getByText(/Aún no hay series con esos filtros/)).toBeVisible();
  await page.goto('./#/truco/ollie');
  await page.getByRole('link',{name:'Estadísticas →'}).click();
  await expect(page.getByLabel('Truco de estadísticas')).toHaveValue('ollie');
  await expect(metrics.getByText('17/30')).toBeVisible();
  await page.getByRole('button',{name:'Historial',exact:true}).click();
  await expect(page.getByText('Anterior',{exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:'Exportar JSON'})).toBeVisible();
});
