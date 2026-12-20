// Blank capture forms contain no observations. They deliberately cannot pass as-is.
export function forms(bundle,{tech,studies,repairs,lock}){
  const result={instructions:[
    'Copy a row into the named private input only when collecting evidence. Never bulk-relabel a template.',
    'Replace all blanks and defaults with actual values, including a new anonymous ID and reference.',
    'Human/manual evidence needs source observed. Record UTC time and consent at collection, not after the fact.',
    'Never infer age. Unknown age still requires a consenting adult. No names, contact details or recordings.'
  ],manual:[],playwright:[],studies:[],repairs:[]};
  for(const g of tech.gates){
    const build=g.build??tech.build;
    const kind=g.sources.find(x=>x!=='playwright');
    if(kind)result.manual.push({scenario:g.scenario,accepted:g.sources,files:bundle.technical.manual,
      record:{gate:g.id,kind,source:'synthetic',status:'skip',observedAt:'',reviewer:'',reference:'',
        protocolHash:lock.gates[g.id],build,environment:g.environment}});
    if(g.sources.includes('playwright'))result.playwright.push({gate:g.id,protocolHash:lock.gates[g.id],files:bundle.technical.playwright});
  }
  const blank=(s,t,build,protocolHash)=>({source:'synthetic',adult:false,consent:false,age:'unknown',experience:'unknown',
    observedAt:'',reference:'',protocolHash,build,environment:s.environment,
    steps:t.steps.map(({id})=>({id,outcome:''})),comprehension:'not-asked',usefulness:'not-asked',returnIntent:'not-asked'});
  for(const s of bundle.studies){
    const plan=studies.get(s.id);
    for(const task of plan.tasks){
      const matches=bundle.features.filter(f=>f.study===s.id&&f.task===task.id);
      const protocol=lock.tasks[s.id][task.id];
      result.studies.push({file:s.trials,task,requiredCohorts:matches.map(({age,experience,minObserved})=>({age,experience,minObserved})),
        trial:{id:'',task:task.id,...blank(plan,task,plan.build,protocol)}});
      for(const f of matches){
        const p=repairs.get(f.id);
        if(!p)continue;
        result.repairs.push({feature:f.id,file:f.repair.pairs,pair:{id:'',task:task.id,order:'',
          before:blank(p,task,p.before,protocol),after:blank(p,task,p.after,protocol)}});
      }
    }
  }
  return result;
}
