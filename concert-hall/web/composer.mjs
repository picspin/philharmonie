export const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const architectureChoices = [['EDA','事件驱动 / EDA'],['microkernel','Microkernel'],['DDD','领域驱动 / DDD']];
export const clone = x => structuredClone(x);
export function movement(id, chair, extra={}) {return {kind:'movement',id,chair,writes:[],outputs:[],timeout_sec:120,...extra};}
export function chapter(index, research=false) {
  const id='chapter-'+index;
  const verify = movement('verify','snare',{argv:['python3','evaluate.py'],outputs:['metric.json']});
  return {id,name:research?'渐进研究变奏':'实现与验证',form:research?'bach_variation':'mozart_sonata',depends_on:[],body:research ? {
    kind:'loop',id:'variations',edit_paths:['candidate.py'],metric:{path:'metric.json',key:'loss',direction:'min'},limits:{max_iterations:5,max_wall_sec:1800,max_consecutive_failures:2},baseline:clone(verify),body:{kind:'sequence',id:'candidate',children:[movement('implement','violin',{prompt:'Improve candidate.py against the locked SPEC.md. Use previous best metric and iteration feedback.',writes:['candidate.py']}),clone(verify)]}
  } : {kind:'sequence',id:'development',children:[movement('implement','violin',{prompt:'Implement this chapter against the locked SPEC.md. Set explicit file manifests in the score before running.'}),movement('verify','snare',{argv:['python3','-m','unittest','discover']})]}};
}
export function fresh(research=false) {
  return {schema_version:2,task:{id:'task-'+Date.now(),summary:research?'以可复现指标逐轮改进候选':'实现任务目标并验证契约',context:{deployment:'local',architecture:[],taste:['small verified changes',research?'ai4science':'coding']}},score:{id:'score-'+Date.now(),revision:'1',chapters:[chapter(1,research)]},chairs:{violin:{section:'violin_1',executor:'agent',allowed_toolsets:['terminal','file'],isolation:'shared'},snare:{section:'snare_drum',executor:'command',allowed_toolsets:['terminal','file'],isolation:'shared'}},ground_bass:['SPEC.md'],budget:{max_wall_sec:3600},parallelism:4};
}

const codingDeployments = [['local','本地应用'],['serverless','Serverless'],['services','服务集群']];
const researchDeployments = [['local','本地实验'],['batch','批处理 / HPC'],['accelerated','加速计算节点'],['experiment-queue','实验队列']];
export const taskPresets = {
  feature:{label:'功能开发 · 弦乐四重奏',deployments:codingDeployments,architectures:architectureChoices,chapters:[
    ['Contract','定主题：明确需求、接口与验收条件','viola','Define a narrow acceptance contract and compatibility expectations.'],
    ['Development','发展部：小步实现','violin','Implement one reviewable slice at a time. Declare the affected files and verify the acceptance contract.'],
    ['Counterpoint','对位：独立代码评审','review','Review the implementation against the original contract. Report concrete regressions and missing tests.'],
    ['Cadence','终止式：验收回归','cello','Check the review findings against the evidence. Report what is still open before acceptance.'],
  ]},
  hotfix:{label:'热修复 · 紧急序曲',deployments:codingDeployments,architectures:architectureChoices,chapters:[
    ['Reproduce','复现：锁定故障与影响','oboe','Record the failure, affected versions and the smallest reproducible case.'],
    ['Patch','局部修补与回滚','violin','Apply the smallest compatibility-preserving fix. State a rollback path.'],
    ['Regression','回归检查与回滚评审','review','Check the repro and neighboring regressions. Verify the rollback instructions.'],
  ]},
  exploration:{label:'通用科研探索 · 交响曲',deployments:researchDeployments,architectures:[['reproducible','可复现实验'],['hypothesis-ensemble','多假设对照']],chapters:[
    ['Literature','慢乐章：文献与开放问题','cello','Summarize user-supplied sources and separate established evidence from conjecture.'],
    ['Fugue','赋格：交叉检验假设','review','Compare independent explanations, counterexamples and held-out evidence.'],
    ['Synthesis','齐奏：证据与结论','organ','Summarize the strength of the evidence and explicit limits of the conclusion.'],
  ]},
  materials:{label:'材料研究 · 多尺度变奏',deployments:researchDeployments,architectures:[['surrogate','代理模型'],['multiscale','多尺度模拟'],['uncertainty','不确定性量化']],chapters:[
    ['Literature','慢乐章：材料体系与数据质量','cello','Review supplied data for a non-hazardous materials benchmark, units, coverage and known sources of bias.'],
    ['Benchmark','变奏：代理模型与参考计算','violin','Compare models on the supplied benign materials benchmark. Record holdouts and uncertainty.'],
    ['Review','对位：跨体系泛化复核','review','Check leakage, reference agreement and out-of-distribution behavior.'],
  ]},
  physics:{label:'物理研究 · 假设赋格',deployments:researchDeployments,architectures:[['simulation','数值模拟'],['symbolic','符号推导'],['conservation','守恒与对称约束']],chapters:[
    ['Hypotheses','主题：假设、量纲与不变量','oboe','Specify competing explanations for the supplied benign physics benchmark. State units and invariants.'],
    ['Crosscheck','赋格：推导与数值解交叉核对','violin','Compare analytic limiting cases with numerical benchmark results. Check convergence.'],
    ['Synthesis','终章：误差与结论边界','organ','Report uncertainty, violated assumptions and reproducibility limits.'],
  ]},
  literature_watch:{label:'论文追踪 · 文献回旋曲',deployments:researchDeployments,architectures:[['source-index','来源索引'],['independent-review','独立复核']],chapters:[
    ['Scope','主题：冻结检索范围与纳入规则','oboe','Read the topic and inclusion criteria in the user task and contract. Record missing criteria as gaps.'],
    ['Collect','再现：检索新增公开文献','flute','For benign topics such as benchmark physics or materials science, search public scholarly indexes for recent papers. Record source URLs, DOI, search dates and publication dates. Compare against previous reports in this task directory, if present. Use DOI then normalized title for deduplication.'],
    ['Review','对位：核对重复与证据等级','review','Audit source identifiers and flag possible duplicates, retractions, and conflicting evidence. Preserve uncertainty and distinguish preprints from reviewed publications.'],
    ['Digest','终章：更新待验证假设','organ','Summarize newly identified papers, unresolved conflicts and proposed follow-up for human review.'],
  ]},
  video:{label:'视频制作 · 镜头组曲',deployments:[['local-preview','本地预览'],['render-worker','专用渲染节点'],['render-farm','渲染农场']],architectures:[['shot-pipeline','按镜头产出'],['composite','分层合成'],['proxy-edit','代理剪辑']],chapters:[
    ['Brief','序章：叙事与交付规格','oboe','Define the audience, narrative, delivery format and asset inventory.'],
    ['Opening','镜头：实拍依据与构图','violin','Plan the establishing shot and identify approved source assets.'],
    ['Graphic','镜头：图形动画','violin','Plan the graphic and review readable motion and timing.'],
    ['Review','终章：连续性与交付检查','review','Review timing, continuity, attribution and required deliverables.'],
  ]},
  clinical_evidence:{label:'临床证据综述 · 慢板与同行复核',deployments:[['local','本地证据库'],['curated-offline','隔离证据审阅环境']],architectures:[['evidence-table','结构化证据表'],['independent-review','独立双审']],chapters:[
    ['Protocol','序章：综述问题与纳入条件','oboe','Define a literature-review question and inclusion criteria for the supplied public literature.'],
    ['Evidence','慢乐章：证据提取与偏倚评估','cello','Extract study design and reported limitations from supplied publications. Use non-identifiable material only.'],
    ['PeerReview','视奏：独立核对引文和偏倚','review','Audit extraction and conflicts between sources. Note evidence gaps.'],
    ['Synthesis','终章：证据等级与不确定性','organ','Summarize the published evidence and limitations for human review.'],
  ]},
};

const sectionFor={flute:'flute',viola:'viola',oboe:'oboe',violin:'violin_1',review:'violin_2',cello:'cello',organ:'organ'};
export function presetProgram(id) {
  if(!Object.hasOwn(taskPresets,id))throw Error('Unknown task preset');
  const preset=taskPresets[id];
  const program=fresh();
  program.task.summary=preset.label;
  program.task.context={preset:id,deployment:preset.deployments[0][0],architecture:[],taste:[]};
  program.chairs={};
  const directory=`.philharmonie/${program.task.id}`;
  let inputs=[];
  const part=(key,seat,prompt)=>{
    const section=sectionFor[seat];
    const terminal=id!=='clinical_evidence'&&['violin','review'].includes(seat);
    program.chairs[seat]={section,executor:'agent',allowed_toolsets:terminal?['terminal','file']:seat==='flute'?['file','web']:['file'],isolation:'shared'};
    const report=`${directory}/${key}.md`;
    const read=inputs.length?`Read the previous chapter's evidence: ${inputs.join(', ')}. `:'';
    return movement(key,seat,{
      prompt:`${read}${prompt} Save the result in ${report}. Create the report directory if needed.`,
      writes:[report],outputs:[report],
    });
  };
  program.score.chapters=preset.chapters.map(([key,name,seat,prompt],index)=>{
    const chapterId=key.toLowerCase();
    let body=part(chapterId,seat,prompt);
    if(id==='exploration'&&key==='Fugue'){
      body={kind:'sequence',id:chapterId,children:[body,part('alternative','organ','Check plausible alternative explanations separately using the same evidence. Document counterexamples and data that could distinguish the alternatives.')]};
    }
    inputs=body.children?body.children.flatMap(node=>node.outputs):body.outputs;
    return {id:chapterId,name,form:'custom',depends_on:index?[preset.chapters[index-1][0].toLowerCase()]:[],body};
  });
  if(id==='video'){
    program.video={shots:[
      {id:'opening',kind:'live_action',duration_sec:5,description:'交代场景与主体',chapter:'opening'},
      {id:'graphic',kind:'motion_graphics',duration_sec:4,description:'用图形解释核心信息',chapter:'graphic'},
    ]};
  }
  return program;
}

export function removeChapter(program,index){
  if(program.score.chapters.length<=1)return;
  const [removed]=program.score.chapters.splice(index,1);
  if(!removed)return;
  for(const chapter of program.score.chapters){
    chapter.depends_on=chapter.depends_on.filter(id=>id!==removed.id);
    if(chapter.when?.chapter===removed.id)delete chapter.when;
  }
  if(program.video){
    program.video.shots=program.video.shots.filter(shot=>shot.chapter!==removed.id);
    if(!program.video.shots.length)delete program.video;
  }
}
