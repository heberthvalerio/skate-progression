import { create } from 'zustand';
import { type Progress } from '../domain/models';
import { ProgressDB, loadProgress, updateProgress } from './database';

const db=new ProgressDB(import.meta.env.VITE_PREVIEW === "true" ? "skate-lab-v6-preview" : "skate-lab-v6");
type Store={
  progress:Progress|null; busy:boolean; error:string|null;
  boot:()=>Promise<void>; change:(update:(p:Progress)=>Progress)=>Promise<boolean>;
};
const message=(error:unknown)=>error instanceof Error?error.message:String(error);
export const useProgress=create<Store>((set,get)=>({
  progress:null,busy:false,error:null,
  async boot(){
    if(get().busy)return;
    set({busy:true,error:null});
    try{set({progress:await loadProgress(db)});}
    catch(error){set({error:message(error)});}
    finally{set({busy:false});}
  },
  async change(update){
    if(get().busy||!get().progress)return false;
    set({busy:true,error:null});
    try{set({progress:await updateProgress(db,update)});return true;}
    catch(error){set({error:message(error)});return false;}
    finally{set({busy:false});}
  }
}));
