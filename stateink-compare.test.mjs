import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync,mkdtempSync,readFileSync,realpathSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('.',import.meta.url));
const cli=join(root,'review.mjs');
const frozen=['before','after'].map(k=>readFileSync(new URL('./demo/stateink-comparison/'+k+'-stateink.json',import.meta.url)));
const expectedHashes=['883f85e6fc30fcb6ae95a5ac44e5092749e31366cb4a3043b82a7c57edf12067',
  '2c327ab3ae2b4f92d251099bb124276f920e87bc044012b16dab3f88cd780595'];
const selected=['--transition','qa-link','--expect','qa-b','qa-a'];
const count=(pass,review,unverified)=>({pass,review,unverified});
function temp(t){
  const dir=realpathSync(mkdtempSync(join(tmpdir(),'rtc-stateink-pair-')));
  t.after(()=>rmSync(dir,{force:true,recursive:true}));
  return dir;
}
function pair(t){
  const cwd=temp(t);
  const names=['前 の出力.json','後 の出力.json'];
  names.forEach((name,i)=>writeFileSync(join(cwd,name),frozen[i],{flag:'wx'}));
  return {cwd,names};
}
function invoke(cwd,argv,want,{write=false}={}){
  const limits=['--permission','--allow-fs-read='+root,'--allow-fs-read='+cwd,...(write?['--allow-fs-write='+cwd]:[])];
  const result=spawnSync(process.execPath,[...limits,cli,...argv],{cwd,env:{},encoding:'utf8',timeout:15000});
  assert.ifError(result.error);
  assert.equal(result.status,want,result.stderr+result.stdout);
  return result;
}
const check=(cwd,files,want,flags=selected)=>JSON.parse(invoke(cwd,['--compare-stateink',...files,...flags,'--json'],want).stdout);
const second=f=>{const x=JSON.parse(frozen[1]);f(x);return x;};
function writeShape(cwd,name,data){
  writeFileSync(join(cwd,name),JSON.stringify(data),{flag:'wx'});return name;
}

test('compare both original UI JSON downloads without a checker, writes or child process',t=>{
  const {cwd,names}=pair(t);
  assert.deepEqual(frozen.map(b=>createHash('sha256').update(b).digest('hex')),expectedHashes);
  const output=check(cwd,names,0);
  assert.equal(output.kind,'stateink_export_pair');
  assert.equal(output.scope,'one_declared_transition');
  assert.equal(output.status,'PASS');
  assert.deepEqual(output.counts,count(3,0,0));
  assert.deepEqual(output.items.map(x=>x.id),['before-direction','after-direction','transition-identity']);
  assert.deepEqual(output.files,{beforeSha256:expectedHashes[0],afterSha256:expectedHashes[1],sameBytes:false});
  assert.deepEqual(output.source,{mode:'saved_json_only',stateInkExecuted:false,ocrExecuted:false,networkUsed:false,originAuthenticated:false});
  names.forEach((name,i)=>assert.deepEqual(readFileSync(join(cwd,name)),frozen[i]));
  assert.doesNotMatch(JSON.stringify(output),/qa-link|qa_step|qa-a|qa-b|前 の出力|後 の出力/);
});

test('an oriented claim cannot pass for switched order or repeated files',t=>{
  const {cwd,names}=pair(t);
  const wrongOrder=check(cwd,names.toReversed(),1);
  assert.deepEqual(wrongOrder.counts,count(1,2,0));
  assert.equal(wrongOrder.next,'check_file_order');
  for(const name of names){
    const repeat=check(cwd,[name,name],1);
    assert.deepEqual(repeat.counts,count(2,1,0));
    assert.equal(repeat.next,'same_files');
    assert.equal(repeat.files.sameBytes,true);
  }
  const differentBytes=writeShape(cwd,'before-export-compact.json',JSON.parse(frozen[0]));
  const sameMeaning=check(cwd,[names[0],differentBytes],1);
  assert.deepEqual(sameMeaning.counts,count(2,1,0));
  assert.equal(sameMeaning.files.sameBytes,false);
  assert.equal(sameMeaning.next,'capture_after');
});

test('absent selected observations stay unverified, separate from mismatches',t=>{
  const {cwd,names}=pair(t);
  const noEdge=writeShape(cwd,'different-scope.json',second(x=>{x.transitions=[];}));
  const run=check(cwd,[names[0],noEdge],1);
  assert.deepEqual(run.counts,count(1,0,2));
  assert.equal(run.next,'find_selected_edge');
  assert.equal(run.items[1].reason,'edge_missing');
  const unknown=check(cwd,names,1,['--transition','not-in-either','--expect','qa-b','qa-a']);
  assert.deepEqual(unknown.counts,count(0,0,3));
  const unknownState=check(cwd,names,1,['--transition','qa-link','--expect','display-name-not-state-id','qa-a']);
  assert.deepEqual(unknownState.counts,count(0,0,3));
  assert.equal(unknownState.next,'check_expected_states');
  const empty=writeShape(cwd,'empty-native-graph.json',{states:[],transitions:[]});
  assert.deepEqual(check(cwd,[empty,empty],1).counts,count(0,0,3));
});

test('identity is scoped to the selected transition and both endpoints, not the whole graph',t=>{
  const {cwd,names}=pair(t);
  const changedEvent=writeShape(cwd,'different-event.json',second(x=>{x.transitions[0].event='確認する';}));
  assert.equal(check(cwd,[names[0],changedEvent],1).items[2].reason,'event_changed');
  for(const [label,edit] of [['position',s=>s.position.x+=1],['name',s=>s.name='別の名前'],
    ['initial',s=>s.initial=!s.initial],['final',s=>s.final=!s.final]]){
    const input=writeShape(cwd,label+'.json',second(x=>edit(x.states[0])));
    const result=check(cwd,[names[0],input],1);
    assert.deepEqual(result.counts,count(2,1,0));
    assert.equal(result.items[2].reason,'state_changed');
  }
  const unrelated=writeShape(cwd,'unrelated-edits.json',second(x=>{
    x.states.push({id:'qa-c',name:'他の状態',position:{x:900,y:300}});
    x.transitions.push({id:'other-link',from:'qa-c',to:'qa-a',event:'他の操作'});
    x.states.reverse();
  }));
  assert.deepEqual(check(cwd,[names[0],unrelated],0).counts,count(3,0,0));
});

test('native UTF-8 BOM, Unicode IDs and display values are usable but never disclosed',t=>{
  const cwd=temp(t),shown={a:'初期・é🌷',b:'確認済み β',edge:'矢印確認'};
  const data=frozen.map((f,i)=>{
    const x=JSON.parse(f),[a,b]=x.states,[edge]=x.transitions;
    a.id=shown.a;b.id=shown.b;a.name='';b.name='見直す（お試し）';
    if(i===0)delete a.final;else a.final=false;
    edge.id=shown.edge;edge.event='';
    edge.from=i?shown.b:shown.a;edge.to=i?shown.a:shown.b;
    return x;
  });
  const paths=['前・日本語の記録.json','後・日本語の記録.json'];
  writeFileSync(join(cwd,paths[0]),'\uFEFF'+JSON.stringify(data[0]),{flag:'wx'});
  writeShape(cwd,paths[1],data[1]);
  const flags=['--transition',shown.edge,'--expect',shown.b,shown.a];
  const result=check(cwd,paths,0,flags);
  assert.deepEqual(result.counts,count(3,0,0));
  assert.doesNotMatch(JSON.stringify(result),/初期|確認済み|矢印確認|日本語の記録|見直す/);
  const other=check(cwd,paths,1,[...flags.slice(0,4),shown.a.normalize('NFD')]);
  assert.deepEqual(other.counts,count(0,0,3));
});

test('unreadable or non-native inputs and duplicate IDs do not produce a verdict or report',t=>{
  const {cwd,names}=pair(t);
  const w=(name,bytes)=>{writeFileSync(join(cwd,name),bytes,{flag:'wx'});return name;};
  const cases=[
    ['ない ファイル.json',/反転後のファイルが開けません/],
    [w('plain.txt','not Reg the exported file'),/UTF-8のJSON/],
    [w('encoding.json',Buffer.from([255,254])),/UTF-8のJSON/],
    [w('too-big.json',Buffer.alloc(1024*1024+1,0x20)),/1 MiB以内/],
    [w('not-stateink.json','{"states":[],"arrows":[]}'),/対応形式/],
    [w('repeated-field.json',frozen[1].toString().replace('"id": "qa-a",','"id": "qa-a", "id": "qa-a",')),/項目名が重複/],
    [writeShape(cwd,'duplicate-state.json',second(x=>x.states.push(x.states[0]))),/重複ID/],
    [writeShape(cwd,'duplicate-arrow.json',second(x=>x.transitions.push(x.transitions[0]))),/重複ID/],
    [writeShape(cwd,'dangling-arrow.json',second(x=>{x.transitions[0].to='missed-state';})),/対応する状態がない/],
  ];
  for(const [file,pattern] of cases){
    const p=invoke(cwd,['--compare-stateink',names[0],file,...selected,'--report','must-not-exist.html'],2,{write:true});
    assert.match(p.stderr,pattern);
    assert.doesNotMatch(p.stderr,/ない ファイル|repeated-field|missed-state|qa-a/);
    assert.equal(p.stdout,'');
    assert.equal(existsSync(join(cwd,'must-not-exist.html')),false);
  }
});

test('reports reproduce the static sample, reserve existing outputs, and retain meaningful HOLD',t=>{
  const {cwd,names}=pair(t);
  const file='比較 の証拠.html';
  const success=invoke(cwd,['--compare-stateink',...names,...selected,'--report',file],0,{write:true});
  assert.match(success.stdout,/保存済みJSON 2ファイルの照合だけ/);
  const report=readFileSync(join(cwd,file),'utf8');
  assert.equal(report,readFileSync(new URL('./docs/stateink-comparison-demo.html',import.meta.url),'utf8'));
  assert.match(report,/<header>.+StateInk・OCRは実行/s);
  assert.match(report,/指定した矢印1本は条件どおり/);
  assert.match(report,/script-src 'none'/);
  assert.doesNotMatch(report,/<(?:script|form|img|iframe|object|embed|link)\b|https?:\/\/|\b(?:src|action)\s*=|qa-link|qa_step|qa-a|qa-b|前 の出力|後 の出力/i);
  invoke(cwd,['--compare-stateink',...names,...selected,'--report',file],2);
  assert.equal(readFileSync(join(cwd,file),'utf8'),report);
  invoke(cwd,['--compare-stateink',names[0],names[0],...selected,'--report','hold.html'],1,{write:true});
  const hold=readFileSync(join(cwd,'hold.html'),'utf8');
  assert.match(hold,/<header>.+内容が同じ/s);
  assert.doesNotMatch(hold,/>PASS<|条件どおり/);
  assert.match(hold,/反転後：指定どおりの向き/);
});

test('help, English, and invalid options match the documented command shape',t=>{
  const {cwd,names}=pair(t);
  assert.match(invoke(cwd,['--help'],0).stdout,/--compare-stateink before.json after.json --transition ID --expect AFTER_FROM AFTER_TO/);
  const en=invoke(cwd,['--compare-stateink',...names,...selected,'--en'],0);
  assert.match(en.stdout,/Compares only two saved JSON files/);
  assert.match(en.stdout,/Same transition, event and endpoint states/);
  assert.match(en.stdout,/PASS is limited to the selected arrow/);
  assert.doesNotMatch(en.stdout,/qa-link|qa_step|qa-a|qa-b/);
  for(const argv of [names,[...names,...selected,'--json','--en'],[...names,...selected,'--report','--json'],
    [...names,'--transition','qa-link','--expect','qa-a','qa-a'],[...names,'--transition','qa-link','--expect','qa-a'],
    [...names,...selected,'--report','wrong.txt']]){
    assert.equal(invoke(cwd,['--compare-stateink',...argv],2).stdout,'');
  }
  assert.equal(existsSync(join(cwd,'wrong.txt')),false);
});
