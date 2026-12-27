import {spawn} from 'node:child_process';
import {access, mkdir, readFile, realpath} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {isAbsolute, join, relative, sep} from 'node:path';

export const name='philharmonie';
export const inject=['connection','llm','workspaceRegistry'];
export const PREFIX='/api/philharmonie/';
const root=new URL('../',import.meta.url);
const sessionPattern=/^[A-Za-z0-9_-]{1,160}$/;
export function validateConfig(config) {
  if(config?.state?.startsWith('/REPLACE/'))throw Error('set an absolute Philharmonie state directory in the profile configuration');
  if(!config||!isAbsolute(config.state||''))throw Error('Philharmonie requires an absolute state directory');
  if(config.root&&config.demo)throw Error('choose either a fixed root or demo');
  if(config.root&&!isAbsolute(config.root))throw Error('root must be absolute');
  if(config.adapters!==undefined&&(!config.adapters||typeof config.adapters!=='object'||Array.isArray(config.adapters)||
      Object.values(config.adapters).some(id=>!['hermes','codex','claude','pi'].includes(id))))throw Error('invalid host adapter mapping');
  if(config.registry&&!isAbsolute(config.registry))throw Error('registry must be absolute');
  if(config.python!==undefined&&typeof config.python!=='string')throw Error('python must be a command/path');
  if(config.modelBindings!==undefined&&(!Array.isArray(config.modelBindings)||config.modelBindings.some(x=>!x||typeof x.id!=='string'||typeof x.provider!=='string'||typeof x.model!=='string')))throw Error('modelBindings requires id, provider and model');
  return config;
}
export class PythonBridge {
  constructor(config) {
    this.pending=new Map();this.counter=0;this.closed=false;this.buffer='';
    this.child=spawn(config.python||'python3',[fileURLToPath(new URL('./bridge.py',import.meta.url))],{stdio:['pipe','pipe','pipe']});
    this.child.stdout.setEncoding('utf8');
    this.child.stderr.on('data',()=>{}); // No provider/worker output in the host log.
    this.child.stdout.on('data',chunk=>{
      this.buffer+=chunk;
      if(this.buffer.length>8*1024*1024){this.dispose();return;}
      let end;
      while((end=this.buffer.indexOf('\n'))>=0){const line=this.buffer.slice(0,end);this.buffer=this.buffer.slice(end+1);try{const m=JSON.parse(line),p=this.pending.get(m.id);if(p){clearTimeout(p.timer);this.pending.delete(m.id);m.error?p.reject(Error(m.error)):p.resolve(m.value);}}catch{this.dispose();return;}}
    });
    const failed=()=>{this.closed=true;for(const p of this.pending.values()){clearTimeout(p.timer);p.reject(Error('Philharmonie bridge stopped; reload plugin to recover persisted runs'));}this.pending.clear();};
    this.child.on('error',failed);this.child.on('close',failed);this.child.stdin.on('error',failed);
    this.ready=this.call({operation:'init',config});
  }
  call(message) {
    if(this.closed)return Promise.reject(Error('Philharmonie bridge is closed'));
    return new Promise((resolve,reject)=>{
      const id=++this.counter;
      const timer=setTimeout(()=>{this.pending.delete(id);reject(Error('bridge response timed out; execution outcome may be uncertain; inspect history before starting another run'));},30000);
      this.pending.set(id,{resolve,reject,timer});
      this.child.stdin.write(JSON.stringify({...message,id})+'\n');
    });
  }
  dispose(){this.child.kill();this.closed=true;for(const p of this.pending.values()){clearTimeout(p.timer);p.reject(Error('plugin unloaded'));}this.pending.clear();}
}
export async function availableModels(llm,config) {
  if(!config.modelBindings?.length)return [];
  const enabled=new Set();
  await Promise.all(llm.listProviders().map(async provider=>{
    try{const models=await llm.listModels(provider.id);for(const binding of config.modelBindings||[]){if(binding.provider===provider.id&&models.some(m=>m.id===binding.model))enabled.add(binding.id);}}
    catch{/* Missing provider inventory fails closed. */}
  }));
  return [...enabled];
}
export function validateRequest(body) {
  if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(x=>!['method','path','body','sessionId','workspaceId','sessionSource'].includes(x)))throw Error('invalid request fields');
  if(body.sessionSource!=null&&(!['dsh','pi','hermes'].includes(body.sessionSource)||!body.sessionId))throw Error('invalid Session source');
  if(body.workspaceId!=null&&(typeof body.workspaceId!=='string'||!sessionPattern.test(body.workspaceId)))throw Error('invalid Workspace id');
  if(body.sessionId!=null&&(typeof body.sessionId!=='string'||!sessionPattern.test(body.sessionId)))throw Error('invalid Session id');
  if(!['GET','POST'].includes(body.method)||typeof body.path!=='string'||!(/^(config|session|example|scores|schedule|runs|compile|binding|runs\/[a-f0-9]{32})$/).test(body.path))throw Error('unsupported route');
  if(body.body!=null&&(typeof body.body!=='object'||Array.isArray(body.body)))throw Error('invalid body');
  return body;
}
export function createHandler(config,{llm,bridge,workspaces}) {
  return async request=>{
    try{
      if(!(request.headers.get('content-type')||'').startsWith('application/json'))return Response.json({error:'JSON required'},{status:415});
      const raw=await request.text();if(raw.length>1024*1024)return Response.json({error:'request too large'},{status:413});
      const body=validateRequest(JSON.parse(raw));
      const scope=workspaces?await workspaces.resolve(body):{bridge};
      if(!scope.bridge){
        if(body.method==='GET'&&body.path==='config')return Response.json({embedded:true,workspaceRequired:true,workspaces:scope.options});
        if(body.method==='GET'&&body.path==='session')return Response.json({binding:null,run:null});
        throw Error('Select a registered DSH Workspace first');
      }
      await scope.bridge.ready;
      const value=await scope.bridge.call({...body,available:await availableModels(llm,config)});
      if(body.method==='GET'&&body.path==='config'&&workspaces)Object.assign(value,{workspaceId:scope.id,workspaces:scope.options});
      return Response.json(value,{headers:{'Cache-Control':'no-store'}});
    }catch(error){return Response.json({error:error.message},{status:400,headers:{'Cache-Control':'no-store'}});}
  };
}
export async function frameHtml() {
  let html=await readFile(new URL('concert-hall/web/index.html',root),'utf8');
  return html.replace('class="wordmark" href="/"','class="wordmark" href="#top"').replace('content="__TOKEN__"','content="host-owner-auth"').replace('href="/styles.css"','href="styles.css"').replace('src="/app.mjs"','src="frame.mjs"');
}
export function workspaceBridges(config, registry, createBridge = settings => new PythonBridge(settings)) {
  const bridges = new Map();
  let disposed = false;
  async function scopePaths(path){
    const taskRoot=await realpath(path), state=await realpath(config.state);
    const relation=relative(taskRoot,state);
    if(!relation||(!isAbsolute(relation)&&relation!=='..'&&!relation.startsWith('..'+sep)))throw Error('Philharmonie state must be outside the Workspace');
    const key=createHash('sha256').update(taskRoot).digest('hex');
    return {root:taskRoot,state:join(state,'workspaces',key)};
  }
  const warned = new Set();
  function directory(workspace){
    let primary;
    if(workspace.defaultEnvironmentId){
      try{primary=registry.environments?.mainDirectory?.(workspace.defaultEnvironmentId);}
      catch{/* Transitional providers may still supply the legacy path. */}
    }
    const path=[primary,workspace.path].find(value=>typeof value==='string'&&value.trim());
    if(!path)throw Error('Workspace directory unavailable');
    return path;
  }
  const manager = {
    async resolve({sessionId,workspaceId,method,path,sessionSource}) {
      const entries = registry.list();
      const native = sessionId && (!sessionSource || sessionSource==='dsh');
      const member = native ? entries.find(workspace => workspace.sessionIds.includes(sessionId)) : null;
      const eligible = native ? (member ? [member] : []) : entries;
      const options = eligible.map(workspace => ({id:workspace.id,label:workspace.title || workspace.path || workspace.id}));
      const selected = workspaceId ? eligible.find(workspace => workspace.id===workspaceId) : (eligible.length===1 ? eligible[0] : null);
      if(workspaceId&&!selected&&!(method==='GET'&&path==='config'))throw Error('Workspace is unavailable for this view');
      if(!selected)return {options};
      const {root,state}=await scopePaths(directory(selected));
      if(disposed)throw Error('Philharmonie unloaded');
      let bridge = bridges.get(root);
      if(!bridge){
        bridge = createBridge({...config,root,state});
        bridges.set(root,bridge);
        bridge.ready.catch(()=>{
          if(bridges.get(root)===bridge)bridges.delete(root);
          bridge.dispose();
        });
      }
      return {id:selected.id,options,bridge};
    },
    async scheduled(){
      const found=new Set();
      for(const entry of registry.list()){
        if(disposed)break;
        try{
          const {state}=await scopePaths(directory(entry));
          try{await access(join(state,'cadence.json'));}
          catch(error){if(error.code==='ENOENT'){warned.delete(entry.id);continue;}throw error;}
          found.add((await manager.resolve({workspaceId:entry.id})).bridge);
          warned.delete(entry.id);
        }catch(error){
          if(!disposed&&!warned.has(entry.id)){
            warned.add(entry.id);
            process.emitWarning(`Philharmonie could not inspect schedules for Workspace ${entry.id}: ${error?.message ?? error}`);
          }
        }
      }
      return found;
    },
    dispose(){disposed=true;for(const bridge of bridges.values())bridge.dispose();bridges.clear();}
  };
  return manager;
}
export async function apply(ctx,input) {
  const config=validateConfig(input);
  let bridge, workspaces;
  if(config.root||config.demo){
    bridge=new PythonBridge(config);
    ctx.effect(()=>()=>bridge.dispose(),'philharmonie: Python bridge');
    await bridge.ready;
  }else{
    await mkdir(config.state,{recursive:true,mode:0o700});
    workspaces=workspaceBridges(config,ctx.workspaceRegistry);
    ctx.effect(()=>()=>workspaces.dispose(),'philharmonie: Workspace bridges');
  }
  ctx.effect(()=>{
    let disposed=false, timer;
    const poll=async()=>{
      try{
        const active=workspaces?await workspaces.scheduled():[bridge];
        for(const candidate of active){
          if(disposed)break;
          try{
            await candidate.ready;
            const status=await candidate.call({operation:'schedule-status'});
            if(status?.state!=='armed'||status.next_at*1000>Date.now())continue;
            const available=await availableModels(ctx.llm,config);
            if(!disposed)await candidate.call({operation:'schedule-tick',available});
          }catch{/* The persistent schedule remains inspectable through the Hall. */}
        }
      }catch{/* The host may be starting or unloading. */}finally{
        if(!disposed)timer=setTimeout(poll,5000);
      }
    };
    timer=setTimeout(poll,5000);
    return()=>{disposed=true;clearTimeout(timer);};
  },'philharmonie: schedule timer');
  const handler=createHandler(config,{llm:ctx.llm,bridge,workspaces});
  const routes=[['request',['POST'],handler],['frame',['GET'],async()=>new Response(await frameHtml(),{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}})]];
  for(const file of ['styles.css','app.mjs','composer.mjs','sound.mjs'])routes.push([file,['GET'],async()=>new Response(await readFile(new URL('concert-hall/web/'+file,root)),{headers:{'Content-Type':file.endsWith('.css')?'text/css':'text/javascript','Cache-Control':'no-store'}})]);
  routes.push(['frame.mjs',['GET'],async()=>new Response(await readFile(new URL('./frame.mjs',import.meta.url)),{headers:{'Content-Type':'text/javascript','Cache-Control':'no-store'}})]);
  for(const [path,methods,fetch] of routes)ctx.effect(()=>ctx.connection.fetch.register({path:PREFIX+path,methods,requestBody:'buffered',fetch}),'philharmonie: '+path);
}
