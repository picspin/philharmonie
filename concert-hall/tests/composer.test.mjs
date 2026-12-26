import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {fresh,chapter,architectureChoices,esc,clone,taskPresets,presetProgram,removeChapter} from '../web/composer.mjs';
const root=fileURLToPath(new URL('../../',import.meta.url));
function compile(program) {
  const result=spawnSync('python3',['-c',"import sys,json;sys.path.insert(0,'scripts');from compile_score import compile_program;print(json.dumps(compile_program(json.loads(sys.argv[1]),draft=True)))",JSON.stringify(program)],{cwd:root,timeout:5000,encoding:'utf8'});
  if(result.status!==0)throw new Error(result.stderr);
  return JSON.parse(result.stdout);
}
test('Coding template compiles as an unresolved agent draft, never fake-ready',()=>{
  const p=compile(fresh());assert.equal(p.ready,false);assert.equal(p.admit,false);assert.equal(p.chairs.violin.routing.assigned_model,null);
});
test('AI4Science template produces a bounded baseline/body loop and declared metric',()=>{
  const p=compile(fresh(true));const body=p.chapters[0].body;
  assert.equal(body.kind,'loop');assert.equal(body.metric.key,'loss');assert.deepEqual(body.edit_paths,['candidate.py']);assert.ok(body.limits.max_iterations>0);
});
test('EDA combines with DDD and serverless without changing role/model contracts',()=>{
  const p=fresh();p.task.context={deployment:'serverless',architecture:['EDA','DDD'],taste:['contract first']};
  const c=compile(p);assert.deepEqual(c.source.task.context.architecture,['EDA','DDD']);assert.equal(c.chairs.violin.section,'violin_1');
  assert.match(architectureChoices.find(([key])=>key==='EDA')[1],/事件驱动/);
});
test('Mixed chapters survive compiler dependency ordering',()=>{
  const p=fresh();const variation=chapter(2,true);variation.depends_on=[p.score.chapters[0].id];p.score.chapters.push(variation);
  const c=compile(p);assert.deepEqual(c.chapters.map(x=>x.form),['mozart_sonata','bach_variation']);
});
test('Independent template copies do not share mutable candidate manifests',()=>{
  const p=fresh(true),copy=clone(p);copy.score.chapters[0].body.edit_paths.push('other.py');assert.deepEqual(p.score.chapters[0].body.edit_paths,['candidate.py']);
});
test('User-controlled graph and event text is escaped for text and attribute contexts',()=>{
  const escaped=esc('<img src=x onerror="alert(1)"> & \'');assert.equal(escaped,'&lt;img src=x onerror=&quot;alert(1)&quot;&gt; &amp; &#39;');
});

test('task presets compile to distinct ordered chapters and preserve their context',()=>{
  const expected={feature:['contract','development','counterpoint','cadence'],hotfix:['reproduce','patch','regression'],exploration:['literature','fugue','synthesis'],materials:['literature','benchmark','review'],physics:['hypotheses','crosscheck','synthesis'],literature_watch:['scope','collect','review','digest'],clinical_evidence:['protocol','evidence','peerreview','synthesis']};
  for(const [id,chapters] of Object.entries(expected)){
    const draft=presetProgram(id);
    assert.ok(Object.values(draft.chairs).every(chair=>!('hall' in chair)));
    const plan=compile(draft);
    assert.deepEqual(plan.chapters.map(chapter=>chapter.id),chapters);
    assert.equal(plan.source.task.context.preset,id);
    assert.equal(plan.ready,false);
  }
  const exploration=presetProgram('exploration');
  const branches=exploration.score.chapters[1].body.children;
  assert.equal(branches.length,2);
  assert.notEqual(branches[0].outputs[0],branches[1].outputs[0]);
  assert.ok(branches.every(step=>exploration.score.chapters[2].body.prompt.includes(step.outputs[0])));
  assert.deepEqual(Object.values(presetProgram('feature').chairs).map(chair=>chair.section),['viola','violin_1','violin_2','cello']);
  assert.ok(taskPresets.physics.deployments.some(([id])=>id==='batch'));
  assert.ok(!taskPresets.clinical_evidence.deployments.some(([id])=>id==='serverless'));
});


test('video shots stay in draft until each render command and output is bound',()=>{
  const program=presetProgram('video');
  assert.ok(compile(program).diagnostics.some(message=>message.includes('configure a render engine')));
  const chair={section:'snare_drum',executor:'command',allowed_toolsets:['terminal','file'],isolation:'shared'};
  program.chairs={render:chair};
  program.score.chapters=program.video.shots.map((shot,index)=>{
    shot.engine=index?'engine-b':'engine-a';
    shot.output=shot.id+'.mp4';
    return {id:shot.chapter,name:shot.id,form:'custom',depends_on:[],
      body:{kind:'movement',id:shot.chapter,chair:'render',argv:[shot.engine],writes:[],outputs:[shot.output],timeout_sec:30}};
  });
  const plan=compile(program);
  assert.equal(plan.ready,true);
  assert.deepEqual(plan.chapters.map(chapter=>chapter.body.argv[0]),['engine-a','engine-b']);
  const nested=clone(program);
  nested.video.shots[1].output='opening.mp4/nested.mp4';
  nested.score.chapters[1].body.outputs=[nested.video.shots[1].output];
  assert.throws(()=>compile(nested),/must not overlap/);
  program.video.shots[0].engine='wrong';
  assert.throws(()=>compile(program),/match its command movement/);
});

test('removing a chapter also removes its shot and cleans up the last shot',()=>{
  const program=presetProgram('video');
  removeChapter(program,1);
  assert.deepEqual(program.video.shots.map(shot=>shot.id),['graphic']);
  compile(program);
  removeChapter(program,1);
  assert.equal(program.video,undefined);
  compile(program);
});
