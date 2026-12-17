import Dexie, { type Table } from 'dexie';
import { progressSchema, type Progress } from '../domain/models';
import { migrateLegacy } from '../domain/progress';

type Row = {id:'state'; progress:Progress};
export class ProgressDB extends Dexie {
  state!: Table<Row,'state'>;
  constructor(name='skate-lab-v6'){
    super(name);
    this.version(1).stores({state:'id'});
  }
}
// Abort creation if V5 has never been opened; never upgrade, write or delete its database.
export function readLegacyIDB(): Promise<unknown> {
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open('skate-progression');
    let missing=false;
    request.onupgradeneeded=()=>{missing=true;request.transaction?.abort();};
    request.onerror=()=>missing?resolve(undefined):reject(request.error);
    request.onblocked=()=>reject(new Error('La base anterior está bloqueada'));
    request.onsuccess=()=>{
      const old=request.result;
      if(!old.objectStoreNames.contains('progress')){old.close();reject(new Error('Base anterior no reconocida'));return;}
      const tx=old.transaction('progress','readonly');
      const get=tx.objectStore('progress').get('state');
      tx.oncomplete=()=>{old.close();resolve(get.result);};
      tx.onabort=tx.onerror=()=>{old.close();reject(tx.error??get.error);};
    };
  });
}
export async function readLegacy(): Promise<unknown> {
  const old=await readLegacyIDB();
  if(old!==undefined)return old;
  const local=localStorage.getItem('skate-progression-lab-v1');
  return local===null?undefined:JSON.parse(local);
}
export async function loadProgress(db:ProgressDB,readOld=readLegacy):Promise<Progress> {
  const current=await db.state.get('state');
  if(current)return progressSchema.parse(current.progress);
  const migrated=migrateLegacy(await readOld());
  return db.transaction('rw',db.state,async()=>{
    const existing=await db.state.get('state');
    if(existing)return progressSchema.parse(existing.progress);
    await db.state.add({id:'state',progress:migrated});
    return migrated;
  });
}
export async function updateProgress(db:ProgressDB,update:(p:Progress)=>Progress):Promise<Progress>{
  return db.transaction('rw',db.state,async()=>{
    const current=await db.state.get('state');
    if(!current)throw new Error('La base todavía no está inicializada');
    const progress=progressSchema.parse(update(progressSchema.parse(current.progress)));
    await db.state.put({id:'state',progress});
    return progress;
  });
}
