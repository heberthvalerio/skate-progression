import { test, expect } from '@playwright/test';

test('explores the full catalog and persists a target route across reloads',async({page})=>{
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto('./#/explorar');
  await expect(page.getByRole('heading',{name:'Explorar trucos'})).toBeVisible();
  const graph=page.getByRole('region',{name:'Mapa interactivo de trucos'});
  await expect(graph.locator('.react-flow__node')).toHaveCount(6);
  await page.getByRole('button',{name:/Todas 47/}).click();
  await expect(page.getByText('47 trucos · 76 conexiones')).toBeVisible();
  await page.getByRole('searchbox',{name:'Buscar truco'}).fill('Hardflip');
  await page.locator('.search-results').getByRole('button',{name:/Hardflip/}).click();
  const selected=page.getByRole('region',{name:'Truco seleccionado'});
  await expect(selected.getByRole('heading',{name:'Hardflip',exact:true})).toBeVisible();
  await selected.getByRole('button',{name:'Ver ruta',exact:true}).click();
  await expect(page.getByRole('region',{name:'Árbol de la ruta seleccionada'}).locator('.react-flow__node')).toHaveCount(7);
  await expect(page.locator('.route-summary').getByText('0/6',{exact:true})).toBeVisible();
  await page.locator('.route-summary').getByRole('button',{name:/Elegir Hardflip como objetivo/}).click();
  await expect(page.locator('.goal-strip').getByText('Hardflip')).toBeVisible();
  await page.reload();
  await expect(page.locator('.goal-strip').getByText('Hardflip')).toBeVisible();
  await page.locator('.route-steps').getByRole('button',{name:/FS Shove-it/}).click();
  await expect(selected.getByRole('heading',{name:'FS Shove-it',exact:true})).toBeVisible();
  await selected.getByRole('button',{name:'No me interesa por ahora'}).click();
  await expect(page.getByText('Hay trucos omitidos en esta ruta')).toBeVisible();
  await page.locator('.omitted-warning').getByRole('button',{name:'Volver a incluir'}).click();
  await expect(page.getByText('Hay trucos omitidos en esta ruta')).toHaveCount(0);
  await page.getByRole('link',{name:'Hoy',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Hardflip',exact:true})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)).toBe(false);
  expect(errors).toEqual([]);
});

test('graph nodes can be selected and list search works across families',async({page})=>{
  await page.goto('./#/explorar?vista=mapa&familia=base&truco=ride');
  const graph=page.getByRole('region',{name:'Mapa interactivo de trucos'});
  await expect(graph.locator('.react-flow__node')).toHaveCount(6);
  await graph.locator('.react-flow__node[data-id="ollie"]').click();
  await expect(page.getByRole('region',{name:'Truco seleccionado'}).getByRole('heading',{name:'Ollie en movimiento',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Lista',exact:true}).click();
  await page.getByRole('searchbox',{name:'Buscar truco'}).fill('5050');
  await page.getByRole('button',{name:'Ver ruta a FS 50-50',exact:true}).click();
  await expect(page.locator('.route-summary').getByRole('heading',{name:'FS 50-50',exact:true})).toBeVisible();
});
