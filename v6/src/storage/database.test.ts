import 'fake-indexeddb/auto';
import { afterEach, describe, expect, test } from 'vitest';
import { ProgressDB, loadProgress, readLegacyIDB, updateProgress } from './database';

const dbs:ProgressDB[]=[];
function database(){const db=new ProgressDB('test-'+crypto.randomUUID());dbs.push(db);return db;}
afterEach(async()=>{for(const db of dbs.splice(0))await db.delete();});
describe('IndexedDB',()=>{
  test('initializes once, persists changes and never overwrites V6 from V5',async()=>{
    const db=database(), old={master:{ride:'2026-12-15'},logs:[]};
    await loadProgress(db,async()=>old);
    await updateProgress(db,x=>({...x,goal:'kick'}));
    db.close();
    await db.open();
    const p=await loadProgress(db,async()=>{throw new Error('Do not reread legacy');});
    expect(p.goal).toBe('kick');
    expect(p.mastered.ride).toBe('2026-12-15');
  });
  test('invalid data leaves new database uninitialized',async()=>{
    const db=database();
    await expect(loadProgress(db,async()=>({master:[],logs:[]}))).rejects.toThrow();
    expect(await db.state.get('state')).toBeUndefined();
  });
  test('transactions serialize concurrent changes',async()=>{
    const db=database();
    await loadProgress(db,async()=>undefined);
    await Promise.all([updateProgress(db,p=>({...p,skipped:[...p.skipped,'heel']})),updateProgress(db,p=>({...p,skipped:[...p.skipped,'hard']}))]);
    expect((await loadProgress(db)).skipped).toEqual(['heel','hard']);
  });
  test('reads old store without deleting or overwriting the old snapshot',async()=>{
    const old={master:{ride:'2026-12-15'},logs:[]};
    const v5=await new Promise<IDBDatabase>((resolve,reject)=>{
      const request=indexedDB.open('skate-progression',1);
      request.onupgradeneeded=()=>request.result.createObjectStore('progress');
      request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
    });
    try{
      await new Promise<void>((resolve,reject)=>{
        const tx=v5.transaction('progress','readwrite');tx.objectStore('progress').put(old,'state');tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);
      });
      const db=database();
      await loadProgress(db,readLegacyIDB);
      await updateProgress(db,p=>({...p,goal:'kick'}));
      expect(await readLegacyIDB()).toEqual(old);
    }finally{v5.close();await new Promise<void>((resolve,reject)=>{const r=indexedDB.deleteDatabase('skate-progression');r.onsuccess=()=>resolve();r.onerror=()=>reject(r.error);});}
  });
});
