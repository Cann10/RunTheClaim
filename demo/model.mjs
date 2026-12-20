import {gateHash} from '../review-policy.mjs';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {platform,release,arch} from 'node:os';
export const fixture=readFileSync(new URL('./fixture.html',import.meta.url),'utf8');
const sha=x=>createHash('sha256').update(x).digest('hex');
export const build={id:'notebook-demo-2',commit:sha('synthetic source identity: '+fixture).slice(0,40),sha256:sha(fixture)};
export const before={id:'notebook-demo-1',commit:sha('synthetic previous revision').slice(0,40),sha256:sha(fixture.replace('<title>','<title>old '))};
export const browser={kind:'browser',platform:platform(),osVersion:release(),device:'local host '+arch(),runtime:process.env.DEMO_RUNTIME??'Chromium headless'};
export const phone={kind:'physical',platform:'iOS',osVersion:'demo OS 1',device:'demo phone',runtime:'native'};
export const sim={...phone,kind:'simulator'};
export const plan={schema:1,release:'Fictional Notebook 2',build,gates:[
  {id:'save-migration',scenario:'Saved notes survive migration from schema 1 to 2.',category:'save',priority:1,environment:browser,sources:['playwright']},
  {id:'first-link',scenario:'First launch from a Travel link opens Travel.',category:'behavior',priority:1,environment:browser,sources:['playwright']},
  {id:'physical-feedback',scenario:'A physical device responds to one tap with sound and haptics.',category:'spec',priority:1,environment:phone,sources:['manual','unity-manual','xctest-manual']},
  {id:'keyboard-preview',scenario:'Keyboard reaches and activates the paper-sound preview.',category:'ux',priority:2,environment:browser,sources:['playwright']},
  {id:'phone-latency',scenario:'On the physical target, first interactive frame is within the team’s measured threshold.',category:'performance',priority:2,environment:phone,sources:['manual','unity-manual','xctest-manual']}
]};
export const rules=plan.gates.filter(g=>g.environment.kind==='browser').map(g=>({
  ...g,required:true,...(g.id==='keyboard-preview'?{priority:1,next:'Press Tab twice: focus never reaches Preview. Replace the mouse-only span with a native button and retest Tab then Enter.'}:{})
}));
export const protocols=Object.fromEntries(rules.map(g=>[g.id,gateHash(g,build)]));
const example={reviewer:'Synthetic fixture',observedAt:'2026-01-01T00:00:00Z',kind:'manual',status:'pass'};
export const synthetic={schema:1,records:[
  {...example,gate:'physical-feedback',build,environment:sim,reference:'Synthetic: software simulator (not a physical measurement)'},
  {...example,gate:'phone-latency',build:before,environment:phone,reference:'Synthetic: prior build (not a real timing trace)'},
  {...example,gate:'phone-latency',build,environment:phone,kind:'ai',reference:'Synthetic: unverified AI assessment'}
]};

