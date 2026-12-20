// Keep the published engine range and early CLI diagnostic aligned.
export const SUPPORTED_NODE_RANGE = '^22.13.0 || >=24.0.0';
export function supportsNode(version) {
  const parts = typeof version==='string' && /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$/.exec(version);
  if (!parts) return false;
  const [major,minor,patch] = parts.slice(1).map(Number);
  return [major,minor,patch].every(Number.isSafeInteger) && (major >= 24 || (major === 22 && minor >= 13));
}
export function unsupportedNode(version=process.versions.node,en=false) {
  if (supportsNode(version)) return null;
  const shown = typeof version==='string' && /^[0-9a-z.-]{1,40}$/i.test(version) ? 'v'+version : 'unknown';
  return en ?
    'Node.js v22.13.0 or later in the 22.x line, or v24.0.0 or newer, is required (found '+shown+'). Check node --version and update Node.js; no checks were started.' :
    'Node.js v22.13.0以降の22系、またはv24.0.0以上が必要です（現在 '+shown+'）。node --version を確認し、Node.jsを更新してください。検証は開始していません。';
}

const categoryNames={behavior:'User-facing regressions',spec:'Spec and functionality',ux:'UX and accessibility',performance:'Performance',save:'Save and upgrade'};
const kinds=['playwright','manual','unity-manual','xctest-manual','ai'];
const by=(a,b)=>a<b?-1:a>b?1:0;
function must(ok,message){if(!ok)throw new Error(message);}
function clean(s){return typeof s==='string' && s.length>0 && s.length<=400 && s===s.trim() && !/[\x00-\x1f\x7f]/u.test(s);}
function obj(x){return !!x && typeof x==='object' && !Array.isArray(x);}
function id(x){return clean(x)&&/^[a-z0-9][a-z0-9._-]{0,79}$/i.test(x);}
function iso(s){return clean(s)&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s.replace(/(\d\d:\d\d:\d\d)Z$/,'$1.000Z');}
function build(x){
  must(obj(x)&&Object.keys(x).every(k=>['id','commit','sha256'].includes(k))&&clean(x.id)&&typeof x.commit==='string'&&typeof x.sha256==='string'&&/^[a-f0-9]{40}$|^[a-f0-9]{64}$/.test(x.commit??'')&&/^[a-f0-9]{64}$/.test(x.sha256??''),'Invalid build (id, commit, sha256 required)');
  return [x.id,x.commit,x.sha256];
}
function env(x){
  must(obj(x)&&['browser','physical','simulator','desktop'].includes(x.kind),'Invalid environment kind');
  const required=['kind','platform','osVersion','device','runtime'];
  must(required.every(k=>clean(x[k])),'Missing environment field');
  must(Object.values(x).every(clean)&&Object.keys(x).every(id),'Environment fields must be explicit strings');
  must(Object.values(x).every(v=>!/^(?:unknown|n\/a|\*|any|auto)$/i.test(v)),'No wildcard or unknown environment');
  return JSON.stringify(Object.entries(x).sort(([a],[b])=>by(a,b)));
}
function record(r,source){
  must(obj(r)&&Object.keys(r).every(k=>['gate','kind','status','reference','reviewer','observedAt','build','environment','source','protocolHash'].includes(k))&&id(r.gate)&&kinds.includes(r.kind)&&['pass','fail','skip'].includes(r.status)&&clean(r.reference)&&iso(r.observedAt),'Invalid evidence record');
  must(!['playwright'].includes(r.kind)||source==='reporter','Use the Playwright adapter for native reports');
  if(r.source!==undefined)must(r.source===(r.kind==='playwright'?'playwright':r.kind==='ai'?'ai':'observed'),'Evidence source does not match its origin');
  if(r.kind!=='playwright') must(clean(r.reviewer),'A reviewer/author is required');
  return {...r, buildKey:JSON.stringify(build(r.build)), envKey:env(r.environment)};
}
export function normalized(input){
  must(obj(input)&&input.schema===1&&Array.isArray(input.records),'Invalid normalized report');
  return input.records.map(r=>record(r,'normalized'));
}
export function playwright(input,sourceRef='playwright.json'){
  must(clean(sourceRef),'Invalid Playwright report reference');
  const prov=input?.config?.metadata?.releaseEvidence;
  must(obj(prov)&&prov.environment?.kind==='browser'&&clean(prov.project),'Playwright releaseEvidence metadata and browser environment required');
  build(prov.build); env(prov.environment);
  const runStart=input.stats?.startTime;
  must(Array.isArray(input.suites)&&Array.isArray(input.errors)&&iso(runStart)&&Array.isArray(input.config.projects),'Invalid Playwright JSON report');
  const projects=input.config.projects.filter(p=>obj(p)&&p.name===prov.project);
  must(projects.length===1&&clean(projects[0].id),'Missing or ambiguous Playwright project');
  const records=[];
  const statuses=['passed','failed','timedOut','interrupted','skipped'];
  function suite(s,depth=0){
    must(obj(s)&&depth<100,'Invalid Playwright suite');
    for(const spec of s.specs??[]){
      must(clean(spec.title)&&Array.isArray(spec.tests),'Invalid Playwright spec');
      const tag=/^\[gate:([a-z0-9][a-z0-9._-]{0,79})\](?:\s|$)/i.exec(spec.title);
      if(!tag) continue;
      for(const t of spec.tests){
        must(clean(t.projectName)&&Array.isArray(t.results)&&statuses.includes(t.expectedStatus),'Invalid Playwright test');
        if(t.projectName!==prov.project) continue;
        must(t.projectId===projects[0].id&&['expected','unexpected','flaky','skipped'].includes(t.status),'Inconsistent Playwright project or test outcome');
        must(t.results.every((a,i)=>obj(a)&&a.retry===i&&iso(a.startTime)&&Number.isFinite(a.duration)&&a.duration>=0),'Malformed Playwright attempt');
        const observedAt=t.results.at(-1)?.startTime??runStart;
        must(clean(spec.file)&&Number.isInteger(spec.line)&&spec.line>0,'Missing Playwright source reference');
        const observed=t.results.map(a=>a.status);
        must(observed.every(s=>statuses.includes(s)),'Invalid Playwright attempt status');
        let status='skip';
        if(t.expectedStatus==='passed'){
          if(observed.some(s=>s==='failed'||s==='timedOut'))status='fail';
          else if(t.status==='expected'&&!input.errors.length&&observed.length&&observed.every(s=>s==='passed')&&
            t.results.every(a=>!a.error&&(!a.errors||Array.isArray(a.errors)&&!a.errors.length)))status='pass';
        }else if(observed.includes('passed'))status='fail';
        records.push(record({gate:tag[1],kind:'playwright',status,observedAt,
          source:prov.source,protocolHash:prov.protocols?.[tag[1]],
          build:prov.build,environment:prov.environment,
          reference:sourceRef+'#'+spec.file+':'+spec.line+' ['+prov.project+']'},'reporter'));
      }
    }
    for(const sub of s.suites??[])suite(sub,depth+1);
  }
  input.suites.forEach(s=>suite(s));
  return records;
}
// One admission rule for both release checks and implementation claims.
export function decide(valid){
  const conflict=valid.includes('pass')&&valid.includes('fail');
  let status='UNVERIFIED',reason='no admissible evidence';
  if(conflict)reason='conflicting PASS and FAIL';
  else if(valid.includes('fail')){status='FAIL';reason='observed failure';}
  else if(valid.includes('skip'))reason='skipped, interrupted, or incomplete run';
  else if(valid.includes('pass')){status='PASS';reason='matching evidence';}
  return {status,reason};
}
export function evaluate(plan,records){
  must(obj(plan)&&plan.schema===1&&clean(plan.release)&&Array.isArray(plan.gates)&&plan.gates.length>0,'Invalid plan');
  build(plan.build);
  const known=new Set();
  const gates=plan.gates.map(g=>{
    must(g?.optional===undefined&&(g?.required===undefined||g.required===true),'Only mandatory gates are supported');
    must(obj(g)&&id(g.id)&&!known.has(g.id)&&clean(g.scenario)&&Object.hasOwn(categoryNames,g.category)&&[1,2,3].includes(g.priority),'Invalid or duplicate gate');
    must(Array.isArray(g.sources)&&g.sources.length>0&&g.sources.every(k=>kinds.includes(k)&&k!=='ai'),'Invalid admissible source');
    if(g.notBefore!==undefined)must(iso(g.notBefore),'Invalid gate notBefore timestamp');
    known.add(g.id);
    const target=g.build??plan.build;
    const buildKey=JSON.stringify(build(target)),envKey=env(g.environment);
    const tagged=records.filter(r=>r.gate===g.id).map(r=>{
      let reason=null;
      if(r.kind==='ai')reason='AI observation only';
      else if(!g.sources.includes(r.kind))reason='source not accepted';
      else if(r.buildKey!==buildKey)reason='stale or different build';
      else if(r.envKey!==envKey)reason='different environment';
      else if(g.notBefore&&Date.parse(r.observedAt)<Date.parse(g.notBefore))reason='observation predates gate window';
      return {r,reason};
    });
    const valid=tagged.filter(x=>x.reason===null).map(x=>x.r.status);
    const {status,reason}=decide(valid);
    const evidence=tagged.map(({r,reason})=>({
      reference:r.reference,source:r.kind,status:r.status,observedAt:r.observedAt,reviewer:r.reviewer??null,reason
    })).sort((a,b)=>by(JSON.stringify(a),JSON.stringify(b)));
    return {id:g.id,scenario:g.scenario,category:g.category,priority:g.priority,build:target,
      environment:Object.fromEntries(JSON.parse(envKey)),status,reason,evidence};
  });
  const rank={FAIL:0,UNVERIFIED:1,PASS:2};
  gates.sort((a,b)=>a.priority-b.priority||rank[a.status]-rank[b.status]||by(a.id,b.id));
  return {release:plan.release,gateStatus:gates.every(g=>g.status==='PASS')?'GATES PASS':'HOLD',gates,
    unknownGateIds:[...new Set(records.filter(r=>!known.has(r.gate)).map(r=>r.gate))].sort(by)};
}
const md=s=>s.replace(/[\\<>&*_~|#\[\]`]/g,'\\$&');
export function markdown(result){
  const lines=['# '+md(result.release)+' / '+result.gateStatus,'',
    'A gate decision, not a release approval. Evidence metadata is supplied by producers and is not authenticated.', '',
    ...['FAIL','UNVERIFIED','PASS'].map(s=>'- '+s+': '+result.gates.filter(g=>g.status===s).length),''];
  for(const p of [1,2,3]){
    const set=result.gates.filter(g=>g.priority===p);
    if(!set.length)continue;
    lines.push('## Priority '+p,'');
    for(const g of set){
      lines.push('### '+g.status+' · '+md(g.id)+' · '+categoryNames[g.category],'',
        md(g.scenario),'',
        '- Finding: '+g.reason,
        '- Target: '+md(g.build.id)+' · commit '+g.build.commit+' · SHA-256 '+g.build.sha256,
        '- Environment: '+Object.entries(g.environment).map(([k,v])=>md(k)+'='+md(v)).join(', '));
      for(const e of g.evidence)lines.push('- Evidence: '+e.source+' / '+e.status+' / '+md(e.reference)+' / '+e.observedAt+(e.reviewer?' / '+md(e.reviewer):'')+(e.reason?' (excluded: '+e.reason+')':''));
      if(!g.evidence.length)lines.push('- Evidence: none');
      if(g.status!=='PASS')lines.push('- Next: '+(g.status==='FAIL'?'Reproduce and resolve the observed failure on the target build.':'Collect or reconcile evidence on the exact build and environment.'));
      lines.push('');
    }
  }
  if(result.unknownGateIds.length)lines.push('Unknown evidence gate IDs (not counted): '+result.unknownGateIds.map(md).join(', '),'');
  return lines.join('\n')+'\n';
}

export {build,env,iso,clean,id,must,md,by};

