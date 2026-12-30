import {mkdir, realpath} from 'node:fs/promises';
import path from 'node:path';

// Only inspect creates the directory. Never route new work through legacy links.
export async function evaluationRoot(data:string, create=false):Promise<string> {
 if(!path.isAbsolute(data))throw new Error('DATA_ROOT must be absolute');
 let current=await realpath(data);
 for(const part of ['research-desk','evaluations']){
  current=path.join(current,part);
  if(create){
   try{await mkdir(current,{mode:0o700});}
   catch(error){if((error as NodeJS.ErrnoException).code!=='EEXIST')throw error;}
  }
  if(await realpath(current)!==current)throw new Error('Evaluation paths must not redirect');
 }
 return current;
}
