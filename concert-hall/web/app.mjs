import {SoundDesk, RunMusic} from './sound.mjs';
import {esc, architectureChoices, clone, chapter, fresh, taskPresets, presetProgram} from './composer.mjs';
const $ = id => document.getElementById(id);
const token = document.querySelector('meta[name="hall-token"]').content;
const sound=new SoundDesk();
const taskFamily=task=>task?.context?.taste?.includes('ai4science')||['exploration','materials','physics','clinical_evidence','literature_watch'].includes(task?.context?.preset)?'ai4science':'coding';
const family=()=>taskFamily(program?.task);
const music=new RunMusic((cue,kind)=>sound.play(cue,kind));
try{const saved=localStorage.getItem('philharmonie.sound.volume');if(saved!==null)sound.setVolume(Number(saved));}catch{/* Optional preference storage. */}
$('sound-volume').value=String(Math.round(sound.volume/.35*100));
$('sound-toggle').onclick=async()=>{
  const button=$('sound-toggle');button.disabled=true;
  if(sound.enabled)sound.disable();else if(!await sound.enable())$('sound-note').textContent='当前浏览器无法启用音效；编排照常运行。';
  button.disabled=false;button.setAttribute('aria-pressed',String(sound.enabled));button.textContent=sound.enabled?'关闭音效':'开启音效';
  $('sound-preview').disabled=!sound.enabled;
  if(sound.enabled){$('sound-note').textContent='只播放新事件；后台自动静音。';sound.play('start',family());}
};
$('sound-volume').oninput=()=>{
  sound.setVolume(Number($('sound-volume').value)/100*.35);
  try{localStorage.setItem('philharmonie.sound.volume',String(sound.volume));}catch{/* Optional preference storage. */}
};
$('sound-preview').onclick=()=>sound.play('start',family());
$('sound-detail').onchange=()=>{music.detailed=$('sound-detail').checked;};
document.addEventListener('visibilitychange',()=>{if(document.hidden)sound.hush();});
// A trusted UI integration may announce a hook outcome. Only named motifs are
// consumed; no URLs, commands, or orchestration actions enter this channel.
document.addEventListener('philharmonie:cue',event=>sound.play(event.detail?.cue,family()));
window.addEventListener('pagehide',()=>{
  sound.dispose();$('sound-toggle').setAttribute('aria-pressed','false');$('sound-toggle').textContent='开启音效';$('sound-preview').disabled=true;
});

const forms = {custom:'自由序曲',mozart_sonata:'Mozart · Sonata',beethoven_symphony:'Beethoven · Symphony',bach_fugue:'Bach · Fugue',bach_variation:'Bach · Progressive variation',brahms_variation:'Brahms · Variation'};
let cadence=null;
let runtime=null, inspection=0, eventLimit=100;
const labels={running:'演奏中',passed:'通过',failed:'失败',pending_receipt:'待核对',reconciled:'已人工核对',unknown:'状态未知'};
let config, program, compiled = null, revision = 0, runId = '', busy = false, sourceDirty = false, runStatus = null;
function error(message='') { $('error').hidden = !message; $('error').textContent = message; }
async function api(path, body) {
  if(globalThis.philharmonieTransport)return globalThis.philharmonieTransport(path,body);
  const response = await fetch('/api/'+path, {headers:{'X-Hall-Token':token,...(body?{'Content-Type':'application/json'}:{})},method:body?'POST':'GET',body:body?JSON.stringify(body):undefined});
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
  return data;
}
function changed() {
  revision++; sourceDirty=false; compiled = null; $('consent').checked = false; $('cadence-consent').checked=false;
  $('compile-result').textContent = '有未编译的修改。';
  $('source').value = JSON.stringify(program,null,2); renderGraph(); renderStart();
}
function context() { return program.task.context ||= {}; }
function resetRun() {
  runId='';runStatus=null;runtime=null;inspection++;eventLimit=100;renderRuntime();renderEvents();$('run-state').textContent='未启动';$('decisions').replaceChildren();$('events').replaceChildren();
  $('run-note').textContent='当前任务尚未选择运行。';$('runs').innerHTML='<option value="">选择运行</option>';
}
function adopt(p) {
  const different=program?.task.id!==p.task.id;
  program=clone(p);if(different)resetRun();changed();renderEditor();renderRoster();
  if(config)void refreshRuns().catch(e=>error(e.message));
}
function conditionOptions(chapter) {
  return program.score.chapters.flatMap(upstream => {
    const body = upstream.body;
    if (!chapter.depends_on.includes(upstream.id) || body.kind !== 'movement'
        || program.chairs[body.chair]?.executor !== 'command') return [];
    return body.outputs.map(path => ({chapter:upstream.id,path}));
  });
}
function conditionPicker(chapter,index) {
  const options=conditionOptions(chapter);
  if(!options.length)return '';
  return `<label>继续条件<select data-condition="${index}" aria-label="章节 ${index+1} 继续条件">
    <option value="">前置乐章完成后进入</option>
    ${options.flatMap((option,i)=>[true,false].map(equals=>{
      const selected=chapter.when?.chapter===option.chapter&&chapter.when.path===option.path&&chapter.when.equals===equals;
      return `<option value="${i}:${equals}" ${selected?'selected':''}>${esc(option.chapter)} · ${esc(option.path)} · ${equals}</option>`;
    })).join('')}</select></label>`;
}
function renderEditor() {
  $('task').value=program.task.summary;
  $('shot-board').hidden=!program.video;
  $('shot-list').innerHTML=(program.video?.shots||[]).map(shot=>
    `<li><b>${esc(shot.id)}</b> · ${esc(shot.kind)} · ${esc(shot.duration_sec)} 秒 · ${esc(shot.engine||'待绑定引擎')}<br>${esc(shot.description)}${shot.output?' · '+esc(shot.output):''}</li>`).join('');
  $('cadence-enabled').checked=Boolean(program.schedule);
  $('cadence-interval').value=program.schedule?.interval_minutes??1440;
  $('cadence-limit').value=program.schedule?.max_runs??7;
  const preset=taskPresets[context().preset];
  const deployment=context().deployment||'local';
  const choices=preset?.deployments||[['local','Local'],['serverless','Serverless'],['services','Services']];
  $('deployment').replaceChildren(...choices.map(([key,label])=>new Option(label,key)));
  if(!choices.some(([key])=>key===deployment))$('deployment').add(new Option(deployment,deployment));
  $('deployment').value=deployment;
  $('taste').value=(context().taste||[]).join(', ');
  $('family').replaceChildren(new Option('自由曲谱','custom'),new Option('通用指标优化 · Bach','bach'),...Object.entries(taskPresets).map(([id,p])=>new Option(p.label,id)));
  $('family').value=context().preset||((context().taste||[]).includes('ai4science')?'bach':'custom');
  const architectures=[...(preset?.architectures||architectureChoices)];
  for(const key of context().architecture||[])if(!architectures.some(([known])=>known===key))architectures.push([key,key]);
  $('architectures').innerHTML=architectures.map(([key,label])=>`<label class="chip"><input type="checkbox" value="${esc(key)}" ${context().architecture?.includes(key)?'checked':''}>${esc(label)}</label>`).join('');
  $('architectures').querySelectorAll('input').forEach(input=>input.onchange=()=>{context().architecture=[...$('architectures').querySelectorAll(':checked')].map(x=>x.value);changed();});
  $('chapter-count').textContent=String(program.score.chapters.length).padStart(2,'0');
  $('chapters').innerHTML=program.score.chapters.map((c,i)=>`<article class="chapter"><span class="number">${String(i+1).padStart(2,'0')}</span><div><input aria-label="章节 ${i+1} 名称" data-name="${i}" value="${esc(c.name)}"><select data-form="${i}" aria-label="章节 ${i+1} 曲式">${Object.entries(forms).map(([id,label])=>`<option value="${id}" ${id===c.form?'selected':''}>${label}</option>`).join('')}${!forms[c.form]?`<option selected>${esc(c.form)}</option>`:''}</select><small>${esc(c.body.kind)} · ${esc(c.id)}${c.depends_on.length?' · after '+esc(c.depends_on.join(', ')):''}</small>${conditionPicker(c,i)}</div><button class="icon" data-remove="${i}" aria-label="删除章节 ${i+1}" ${program.score.chapters.length===1?'disabled':''}>×</button></article>`).join('');
  $('chapters').querySelectorAll('[data-name]').forEach(input=>input.oninput=()=>{program.score.chapters[+input.dataset.name].name=input.value;changed();});
  $('chapters').querySelectorAll('[data-form]').forEach(select=>select.onchange=()=>{program.score.chapters[+select.dataset.form].form=select.value;changed();});
  $('chapters').querySelectorAll('[data-condition]').forEach(select=>select.onchange=()=>{
    const chapter=program.score.chapters[+select.dataset.condition];
    if(!select.value)delete chapter.when;
    else{
      const [index,result]=select.value.split(':');
      chapter.when={...conditionOptions(chapter)[+index],equals:result==='true'};
    }
    changed();
  });
  $('chapters').querySelectorAll('[data-remove]').forEach(button=>button.onclick=()=>{
    const [removed]=program.score.chapters.splice(+button.dataset.remove,1);
    for(const chapter of program.score.chapters){
      chapter.depends_on=chapter.depends_on.filter(id=>id!==removed.id);
      if(chapter.when?.chapter===removed.id)delete chapter.when;
    }
    changed();renderEditor();
  });
}
function tree(node, key, states, chairs) {
  const chair=node.chair ? chairs[node.chair] : null;
  const step=states?.get(key);
  const tier=chair?config.tiers[chair.section]:null;
  const label=step?labels[step.status]:states&&node.kind==='movement'?'未执行':'';
  const children=node.kind==='loop'?[node.baseline,node.body]:node.children||[];
  return `<li class="tree-${esc(node.kind)}"${step?` data-step-state="${esc(step.status)}"`:""}><div><span class="node-kind">${esc(node.kind)}</span><b>${esc(node.id)}</b>${chair?`<small>${esc(node.chair)} / ${esc(chair.section)} · ${esc(tier)}</small>`:''}${label?`<small>${esc(label)}${node.verify_rung?' · '+esc(node.verify_rung):''}</small>`:''}${node.kind==='loop'?`<small>≤ ${node.limits.max_iterations} variations · ${esc(node.metric.key)} ${esc(node.metric.direction)} · keep / discard / crash</small>`:''}</div>${children.length?`<ul>${children.map((child,i)=>tree(child,key+'/'+(node.kind==='loop'?(i?'body':'baseline'):child.id),states,chairs)).join('')}</ul>`:''}</li>`;
}
function renderGraph() {
  $('ribbon-title').textContent=program?`${program.score.id} · ${program.score.chapters.length} chapters`:'Concert Hall';
  $('ribbon-status').textContent=compiled ? (compiled.ready?'已编译 · 可执行':'已编译 · 路由未就绪') : '草稿 · 未编译';
  if (!program)return;
  $('graph').innerHTML=graphMarkup(compiled?.chapters||program.score.chapters,null,compiled?.chairs||program.chairs);
}
function graphMarkup(chapters,states,chairs,activeChapter,phases={},skipped={}) {
  const phaseLabel={blocked:'条件无效',queued:'待奏',waiting:'等待前置乐章',running:'演奏中',completed:'完成',failed:'失败',
    skipped:'已跳过',cancelled:'已取消',paused:'暂停',needs_reconciliation:'待核对',unknown:'状态未知'};
  return `<div class="score-graph">${chapters.map(c=>`<article${c.id===activeChapter?' data-current-chapter="true"':''}><p class="eyebrow">${esc(forms[c.form]||c.form)}</p><h3>${esc(c.name)}</h3>${phases[c.id]?`<span class="pill">${esc(phaseLabel[phases[c.id]])}</span>`:''}<p class="muted">${c.depends_on.length?'← '+esc(c.depends_on.join(', ')):'序章 / 无章节依赖'}</p>${c.when?`<p class="muted">${esc(c.when.chapter)} · ${esc(c.when.path)} · continue = ${esc(c.when.equals)}</p>`:''}${skipped[c.id]?`<p class="muted">${esc(skipped[c.id])}</p>`:''}<ul class="tree">${tree(c.body,c.id,states,chairs)}</ul></article>`).join('<span class="chapter-arrow" aria-hidden="true">→</span>')}</div>`;
}
function renderRuntime() {
  $('runtime-board').hidden=!runtime;
  if(!runtime)return;
  const {progress}=runtime;
  const states=new Map();
  for(const step of progress.steps){
    const prior=states.get(step.key);
    if(!prior||['running','pending_receipt'].includes(step.status)||(!['running','pending_receipt'].includes(prior.status)&&step.index>prior.index))states.set(step.key,step);
  }
  $('runtime-title').textContent=[runtime.task.summary,progress.chapter||'乐章未知',runtime.status==='needs_reconciliation'?'待核对':runtime.status,progress.active?`${progress.active} 个活动步骤`:null].filter(Boolean).join(' · ');
  $('runtime-graph').innerHTML=graphMarkup(runtime.chapters,states,runtime.chairs,progress.active?progress.chapter_id:null,progress.phases,progress.skipped);
  $('snare-results').innerHTML=['lint','unit','e2e','security'].map(rung=>{
    const steps=progress.timeline.filter(step=>step.rung===rung&&['passed','failed'].includes(step.status));
    const declared=config.snare_coverage?.[rung];
    const coverage=declared===undefined?'声明未知':declared?'已声明':'未声明';
    const result=steps.length?`${steps.filter(step=>step.status==='passed').length} 次通过 · ${steps.filter(step=>step.status==='failed').length} 次失败`:'未执行';
    return `<li><b>${rung}</b> · ${coverage} · ${result}</li>`;
  }).join('');
  const pending=progress.steps.filter(step=>['pending_receipt','reconciled'].includes(step.status));
  $('receipt-status').textContent=pending.map(step=>`${step.address} · ${labels[step.status]}${step.receipt_status?' · 已收到回执 '+step.receipt_status:step.status==='pending_receipt'?' · 尚无已核验的回执':''}${step.evidence?' · '+step.evidence:''}`).join('\n');
}

function renderRoster() {
  const assigned = new Set(Object.values(program.chairs).map(chair=>chair.section));
  $('tacet-seats').innerHTML=Object.entries(config.tiers).filter(([section])=>!assigned.has(section))
    .map(([section,tier])=>`<li>${esc(section)} · ${esc(tier)} · 本谱未排席</li>`).join('');
  $('roster').innerHTML=Object.entries(program.chairs).map(([id,c])=>{
    const tier=config.tiers[c.section];const route=compiled?.chairs[id]?.routing;
    const models=config.registry.models.filter(m=>m.enabled!==false && (m.tiers.includes(tier)||(config.registry.fallbacks?.[tier]||[]).some(t=>m.tiers.includes(t))));
    return `<div class="chair"><div><b>${esc(id)}</b><span>${esc(c.section)} · ${esc(c.isolation)}</span><small>${esc(tier)}${c.executor==='agent'?' · '+esc(compiled?.chairs[id]?.hall||c.hall||'等待宿主分配'):''}</small></div>${c.executor==='command'?'<span class="pill">0 token · local</span>':`<select data-chair="${esc(id)}" aria-label="${esc(id)} 模型"><option value="">Auto · ${esc(route?.assigned_model||'待解析')}</option>${models.map(m=>`<option value="${esc(m.id)}" ${c.model===m.id?'selected':''}>${esc(m.id)}</option>`).join('')}${c.model&&!models.some(m=>m.id===c.model)?`<option selected value="${esc(c.model)}">${esc(c.model)} · 不兼容</option>`:''}</select>`}</div>`;
  }).join('');
  $('roster').querySelectorAll('select').forEach(select=>select.onchange=()=>{const c=program.chairs[select.dataset.chair];if(select.value)c.model=select.value;else delete c.model;changed();});
}
function renderStart() {
  $('unlink-session').hidden=!config?.binding;
  $('unlink-session').disabled=busy;
  for(const id of ['cadence-interval','cadence-limit'])$(id).disabled=!$('cadence-enabled').checked;
  $('cadence-arm').disabled=busy||sourceDirty||!compiled?.ready||!program?.schedule||!$('cadence-consent').checked||cadence?.state==='armed';
  $('cadence-stop').disabled=busy||cadence?.state!=='armed';
  $('bind-session').disabled=busy||sourceDirty||!config?.sessionId;
  $('start').disabled=busy||sourceDirty||!compiled?.ready||!$('consent').checked;
  const terminal=['completed','failed','cancelled'].includes(runStatus);
  for(const name of ['pause','resume','cancel'])$(name).disabled=busy||!runId||!runStatus||terminal;
  if(runStatus==='paused')$('pause').disabled=true;
  if(!['paused','needs_reconciliation'].includes(runStatus))$('resume').disabled=true;
}
async function action(fn) {
  if(busy)return;busy=true;error();renderStart();
  try{await fn();}catch(e){error(e.message);sound.play('failure',family());}finally{busy=false;renderStart();}
}
async function compile() {
  if(sourceDirty)throw new Error('请先应用 JSON 编辑，再编译。');
  const current=revision;const result=await api('compile',{program});
  if(current!==revision)throw new Error('曲谱在编译期间已修改，请重新编译。');
  compiled=result;sound.play(result.ready?'hook_pass':'hook_block',family());$('compile-result').textContent=result.ready?'编译通过。请审阅执行范围后确认启动。':result.diagnostics.join('；');renderGraph();renderRoster();
}
async function library() {
  const scores=await api('scores');
  $('library').innerHTML=scores.length?scores.map((s,i)=>`<button data-score="${i}">${esc(s.program.task.summary)}<small>${esc(s.program.score.id)}</small></button>`).join(''):'<p class="muted">保存你的第一份曲谱。</p>';
  $('library').querySelectorAll('button').forEach(b=>b.onclick=()=>adopt(scores[+b.dataset.score].program));
}
const sessionScoped=()=>Boolean(config.embedded&&config.sessionId);
const selectionKey=()=>`philharmonie.run.${config.sessionId||'global'}.${config.workspaceId||'fixed'}.${sessionScoped()?program.task.id:'all'}`;
async function refreshRuns() {
  const taskId=program.task.id;
  const allRuns=await api('runs');if(taskId!==program.task.id)return;
  const runs=sessionScoped()?allRuns.filter(r=>r.task.id===taskId):allRuns;
  if(runId&&!runs.some(r=>r.id===runId))resetRun();
  if(!runId){
    try{const saved=sessionStorage.getItem(selectionKey());if(runs.some(run=>run.id===saved))runId=saved;}catch{/* Storage is optional. */}
  }
  $('runs').innerHTML='<option value="">选择运行</option>'+runs.map(r=>`<option value="${r.id}" ${r.id===runId?'selected':''}>${esc(r.task.summary)} · ${esc(r.status)}</option>`).join('');
  if(!runId&&runs.length){runId=runs.at(-1).id;$('runs').value=runId;}
  if(runId)await inspect();
}
async function inspect() {
  const request=++inspection,id=runId,taskId=program.task.id;const run=await api('runs/'+id);
  if(request!==inspection||id!==runId||taskId!==program.task.id||(sessionScoped()&&run.task.id!==taskId))return;
  if(runtime?.run_id!==run.run_id)eventLimit=100;
  runtime=run;renderRuntime();renderEvents();
  try{sessionStorage.setItem(selectionKey(),id);}catch{/* Storage is optional. */}
  const verdicts=new Map(run.progress.timeline.filter(step=>step.rung&&['passed','failed'].includes(step.status)).map(step=>[step.index,step.status]));
  music.observe(id,{...run,events:run.events.map((event,index)=>verdicts.has(index)?{type:'hook_result',outcome:verdicts.get(index)==='passed'?'pass':'fail'}:event)},taskFamily(run.task));
  runStatus=run.status;$('run-state').textContent=run.status;renderStart();
  $('run-note').textContent=run.error|| (run.status==='needs_reconciliation'?'有回执时可恢复并读取结果。无回执时，请先确认 worker 已停止，再使用 loop_runner.py reconcile --state <运行目录> --address <步骤地址> --note <证据> --confirm-stopped。':'运行 '+id+' · '+run.status);
  const decisions=run.events.filter(e=>e.type==='loop_decision');
  $('decisions').innerHTML=decisions.map(e=>`<div class="decision ${esc(e.decision)}"><span>${esc(e.address)} · #${e.iteration}</span><b>${esc(e.decision)}</b><small>metric ${esc(e.metric??'—')} / best ${esc(e.best_metric)}${e.error?' · '+esc(e.error):''}</small></div>`).join('');
}
function renderEvents(){
  $('earlier-events').hidden=!runtime||runtime.events.length<=eventLimit;
  if(!runtime)return;
  const run=runtime;
  const steps=new Map(run.progress.timeline.map(step=>[step.index,step]));
  const offset=Math.max(0,run.events.length-eventLimit);
  $('events').innerHTML=run.events.slice(offset).map((e,i)=>{
    const step=steps.get(i+offset);
    return `<li><b>${esc(e.type)}</b> ${esc(e.address||'')}${step?` · ${esc(step.rung||'未标记')} · ${esc(labels[step.status])}`:''}${e.error?` · ${esc(e.error)}`:''} <small>${e.time?new Date(e.time*1000).toLocaleTimeString():''}</small></li>`;
  }).join('');
}
$('earlier-events').onclick=()=>{eventLimit+=100;renderEvents();};
$('unlink-session').onclick=()=>action(async()=>{
  const result=await api('binding',{action:'unlink'});
  config.binding=result.binding;
  $('session-label').textContent=`Session ${config.sessionId} · 未关联`;
});
$('external-session').onsubmit=event=>{
  event.preventDefault();
  const url=new URL(location.href);
  url.searchParams.set('sessionSource',$('session-source').value);
  url.searchParams.set('sessionId',$('external-id').value);
  location.assign(url);
};
$('exit-external').onclick=()=>{
  const url=new URL(location.href);
  url.searchParams.delete('sessionSource');url.searchParams.delete('sessionId');
  location.assign(url);
};
$('bind-session').onclick=()=>action(async()=>{
  if(sourceDirty)throw Error('请先应用 JSON 编辑。');
  const current=revision;const result=await api('binding',{program});config.binding=result.binding;
  if(current!==revision)throw Error('已关联先前版本；曲谱已修改，请重新关联。');
  sound.play('saved',family());
  $('session-label').textContent=`当前任务已关联至 DSH Session: ${config.sessionId}`;
});
$('task').oninput=()=>{program.task.summary=$('task').value;changed();};
$('deployment').onchange=()=>{context().deployment=$('deployment').value;changed();};
$('taste').onchange=()=>{context().taste=[...new Set($('taste').value.split(',').map(s=>s.trim()).filter(Boolean))];changed();};

$('new').onclick=()=>{const preset=$('family').value;adopt(Object.hasOwn(taskPresets,preset)?presetProgram(preset):fresh(preset==='bach'));};
$('add').onclick=()=>{let n=program.score.chapters.length+1;while(program.score.chapters.some(c=>c.id==='chapter-'+n))n++;const c=chapter(n,$('family').value==='bach');c.depends_on=[program.score.chapters.at(-1).id];program.score.chapters.push(c);program.chairs.violin ||= fresh().chairs.violin;program.chairs.snare ||= fresh().chairs.snare;changed();renderEditor();renderRoster();};
$('source').oninput=()=>{sourceDirty=true;compiled=null;$('consent').checked=false;$('cadence-consent').checked=false;$('compile-result').textContent='有未应用的 JSON 编辑，请先应用。';renderGraph();renderStart();};
$('apply').onclick=()=>action(async()=>{const p=JSON.parse($('source').value);await api('compile',{program:p});adopt(p);});
$('compile').onclick=()=>action(compile);
$('save').onclick=()=>action(async()=>{if(sourceDirty)throw new Error('请先应用 JSON 编辑。');await api('scores',{program});await library();$('compile-result').textContent='曲谱已保存。';sound.play('saved',family());});
$('example').onclick=()=>action(async()=>{adopt(await api('example'));$('compile-result').textContent=config.demo?'Bach 离线示例：命令已配套当前 demo 根目录。':'此示例需要 candidate.py 和 SPEC.py；请确认目标目录已包含对应文件。';});
function updateCadence() {
  if($('cadence-enabled').checked){
    program.schedule={interval_minutes:Number($('cadence-interval').value),max_runs:Number($('cadence-limit').value)};
  }else delete program.schedule;
  changed();
}
async function refreshCadence() {
  cadence=await api('schedule');
  const state=cadence&&({armed:'已启用',held:'待重新授权',stopped:'已停止',completed:'次数已用完'})[cadence.state];
  $('cadence-status').textContent=cadence?[state,cadence.task,`剩余 ${cadence.remaining} 次`,
    cadence.next_at?new Date(cadence.next_at*1000).toLocaleString():null,cadence.note].filter(Boolean).join(' · '):'未启用调度';
  renderStart();
}
for(const id of ['cadence-enabled','cadence-interval','cadence-limit'])$(id).onchange=updateCadence;
$('cadence-consent').onchange=renderStart;
$('cadence-arm').onclick=()=>action(async()=>{
  await api('schedule',{action:'arm',program,planId:compiled.plan_id,consent:$('cadence-consent').checked});
  $('cadence-consent').checked=false;await refreshCadence();
});
$('cadence-stop').onclick=()=>action(async()=>{await api('schedule',{action:'stop'});await refreshCadence();});
$('consent').onchange=renderStart;
$('start').onclick=()=>action(async()=>{if(!compiled?.ready||!$('consent').checked)return;const result=await api('runs',{program});runId=result.id;music.begin(runId);sound.play('start',family());$('consent').checked=false;await refreshRuns();});
for(const name of ['pause','resume','cancel'])$(name).onclick=()=>action(async()=>{await api('runs/'+runId,{action:name});await inspect();});
$('runs').onchange=()=>{const selected=$('runs').value;resetRun();runId=selected;void action(refreshRuns);};
async function boot() {
  config=await api('config');
  if(config.workspaces){
    $('workspace-picker').hidden=false;
    const picker=$('workspace-select');
    picker.replaceChildren(new Option('选择 DSH Workspace',''),...config.workspaces.map(w=>new Option(w.label,w.id)));
    picker.value=config.workspaceId||'';
    picker.onchange=()=>{
      const url=new URL(location.href);
      if(picker.value)url.searchParams.set('workspaceId',picker.value);else url.searchParams.delete('workspaceId');
      location.assign(url);
    };
    $('workspace-note').textContent=config.workspaces.length?'运行、曲谱和绑定按 Workspace 隔离。':'请先在 DSH 注册本地目录，并从对应 Workspace 的会话打开大厅。';
  }
  if(config.workspaceRequired){
    $('mode').textContent='待选择 Workspace';$('hall-content').hidden=true;$('example').disabled=true;return;
  }
  $('mode').textContent=config.demo?'离线演示 · 真实本地执行':'本地任务目录';$('root').textContent='任务目录：'+config.root;
  $('session-binding').hidden=!config.embedded;
  $('external-session').hidden=!config.embedded||Boolean(config.sessionId);
  $('exit-external').hidden=!new URL(location.href).searchParams.has('sessionSource');
  $('session-label').textContent=config.sessionId?`DSH Session: ${config.sessionId}`:'从 DSH 会话头部打开大厅后，可显式关联任务。';
  $('bind-session').disabled=!config.sessionId;
  adopt(config.binding?.program||(config.demo?await api('example'):presetProgram('feature')));await library();await refreshRuns();await refreshCadence();
  setInterval(()=>{if(!busy)Promise.all([refreshRuns(),refreshCadence()]).catch(e=>error(e.message));},2000);
}
boot().catch(e=>error(e.message));
