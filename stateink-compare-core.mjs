// The same pure data parser and one-transition rules run in Node and in
// the offline browser tool. Nothing here accesses files, network or programs.
export const maxStateInkBytes=1024*1024;
const object=x=>x&&typeof x==='object'&&!Array.isArray(x);
const exact=(x,required,optional=[])=>object(x)&&required.every(k=>Object.hasOwn(x,k))&&
  Object.keys(x).every(k=>required.includes(k)||optional.includes(k));
const printable=/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]|\p{Surrogate}/u;
const text=(s,max)=>typeof s==='string'&&[...s].length<=max&&!printable.test(s);
const token=(s,max=200)=>text(s,max)&&s.trim().length>0;
const fault=tag=>{throw new Error(tag);};

function uniqueJSON(text){
  // After normal JSON validation, track decoded field names per object.
  // Native exports have unique fields; never silently take the last copy.
  const data=JSON.parse(text);
  const objects=[],colon=/\s*:/uy;
  for(const {0:part,index} of text.matchAll(/"(?:[^"\\]|\\[\s\S])*"|[\[\]{}]/gu)){
    if(part==='{')objects.push(new Set());
    else if(part==='[')objects.push(null);
    else if(part==='}'||part===']')objects.pop();
    else if(objects.at(-1)){
      colon.lastIndex=index+part.length;
      if(colon.test(text)){
        const name=JSON.parse(part),current=objects.at(-1);
        if(current.has(name))fault('ambiguous');
        current.add(name);
      }
    }
  }
  return data;
}
function stateShape(x){
  return exact(x,['id','name','position'],['initial','final'])&&token(x.id)&&text(x.name,256)&&
    exact(x.position,['x','y'])&&Number.isFinite(x.position.x)&&Number.isFinite(x.position.y)&&
    ['initial','final'].every(k=>!Object.hasOwn(x,k)||typeof x[k]==='boolean');
}
function indexes(data){
  if(!exact(data,['states','transitions'])||!Array.isArray(data.states)||!Array.isArray(data.transitions))fault('format');
  const states=new Map(),edges=new Map();
  for(const state of data.states){
    if(!stateShape(state))fault('format');
    if(states.has(state.id))fault('duplicates');
    states.set(state.id,state);
  }
  for(const edge of data.transitions){
    if(!exact(edge,['id','from','to','event'])||!token(edge.id)||!token(edge.from)||!token(edge.to)||!text(edge.event,256))
      fault('format');
    if(edges.has(edge.id))fault('duplicates');
    if(!states.has(edge.from)||!states.has(edge.to))fault('dangling');
    edges.set(edge.id,edge);
  }
  return {states,edges};
}
const instructions={
  file:['が開けません。場所を確認し、StateInkの「JSON」で書き出した元ファイルを指定してください。',
    ' cannot be read. Check its location and choose an unchanged StateInk JSON export.'],
  bound:['は通常のファイル（1 MiB以内）にしてください。',' must be a regular file of at most 1 MiB.'],
  text:['はUTF-8のJSONとして読めません。元の書き出しを保存し直してください。',
    ' is not readable UTF-8 JSON. Download the original export again.'],
  ambiguous:['に同じ項目名が重複しています。編集していない書き出しを使ってください。',
    ' contains duplicate JSON fields. Use an unchanged export.'],
  duplicates:['に重複IDがあります。状態／遷移のIDが一意の図を書き出してください。',
    ' has duplicate IDs. Export a graph with unique state and transition IDs.'],
  dangling:['に対応する状態がない矢印があります。図の接続を確認して書き出してください。',
    ' has a transition referencing a missing state. Check the graph and export again.'],
  format:['は対応形式ではありません。「EXPORT」の「JSON」で図を書き出してください。',
    ' does not match the supported StateInk structure. Use the JSON export button.'],
};
export function stateInkInputError(side,type,en=false){
  const stem=en?(side==='before'?'Before export':'After export'):(side==='before'?'反転前のファイル':'反転後のファイル');
  return new Error(stem+instructions[type][en?1:0]);
}
export function parseStateInkExport(bytes,side,en=false){
  if(!(bytes instanceof Uint8Array)||bytes.byteLength>maxStateInkBytes)
    throw stateInkInputError(side,'bound',en);
  let data;
  try{data=uniqueJSON(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}
  catch(e){throw stateInkInputError(side,e?.message==='ambiguous'?'ambiguous':'text',en);}
  try{return indexes(data);}
  catch(e){throw stateInkInputError(side,Object.hasOwn(instructions,e?.message)?e.message:'format',en);}
}

const verdict=(status,reason)=>({status,reason});
const pair=(edge,from,to)=>edge?.from===from&&edge?.to===to;
const sameState=(a,b)=>a.name===b.name&&a.position.x===b.position.x&&a.position.y===b.position.y&&
  Boolean(a.initial)===Boolean(b.initial)&&Boolean(a.final)===Boolean(b.final);
function directional(snapshot,edge,from,to){
  if(!edge)return verdict('UNVERIFIED','edge_missing');
  if(!snapshot.states.has(from)||!snapshot.states.has(to))return verdict('UNVERIFIED','expected_state_missing');
  return pair(edge,from,to)?verdict('PASS','direction_matched'):verdict('REVIEW','direction_differs');
}
function preserve(before,after,a,b,from,to){
  if(!a||!b||![before,after].every(s=>s.states.has(from)&&s.states.has(to)))
    return verdict('UNVERIFIED','identity_missing');
  if(![a,b].every(e=>pair(e,from,to)||pair(e,to,from)))return verdict('REVIEW','other_endpoints');
  if(a.event!==b.event)return verdict('REVIEW','event_changed');
  if(![from,to].every(k=>sameState(before.states.get(k),after.states.get(k))))
    return verdict('REVIEW','state_changed');
  return verdict('PASS','transition_preserved');
}
export function validateStateInkIntent({transition,from,to,en=false}){
  if(![transition,from,to].every(v=>token(v))||from===to)
    throw new Error(en?'Provide one transition ID and two different expected state IDs (after: FROM TO).':
      '遷移IDを1つ、反転後の移動元・移動先に異なる状態IDを指定してください。');
}
export function compareStateInkData(before,after,{transition,from,to,sameBytes=false,en=false}){
  validateStateInkIntent({transition,from,to,en});
  const a=before.edges.get(transition),b=after.edges.get(transition);
  const items=[
    {id:'before-direction',...directional(before,a,to,from)},
    {id:'after-direction',...directional(after,b,from,to)},
    {id:'transition-identity',...preserve(before,after,a,b,from,to)},
  ];
  const counts={pass:0,review:0,unverified:0};
  for(const item of items)counts[item.status.toLowerCase()]++;
  const status=counts.pass===3?'PASS':'HOLD';
  let next='scope_complete';
  if(status!=='PASS'){
    if(sameBytes)next='same_files';
    else if(pair(a,from,to)&&pair(b,to,from))next='check_file_order';
    else if(!a||!b)next='find_selected_edge';
    else if(items.some(item=>item.reason==='expected_state_missing'))next='check_expected_states';
    else if(items[0].status!=='PASS')next='capture_before';
    else if(items[1].status!=='PASS')next='capture_after';
    else next='isolate_direction_change';
  }
  return {schema:1,kind:'stateink_export_pair',scope:'one_declared_transition',status,counts,items,next,
    source:{mode:'saved_json_only',stateInkExecuted:false,ocrExecuted:false,networkUsed:false,originAuthenticated:false}};
}
