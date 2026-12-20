// Fictional pickup desk. Selection is pure and reads only the fixed scenario records.
const baseline = {
  filter: [['locker.width','gte','parcel.width']],
  orderBy: [],
};
const compare = (a,b) => a === b ? 0 : (a < b ? -1 : 1);
function field(locker, parcel, key) {
  switch (key) {
    case 'locker.id': return locker.id;
    case 'locker.state': return locker.state;
    case 'locker.width': return locker.width;
    case 'locker.height': return locker.height;
    case 'locker.area': return locker.width * locker.height;
    case 'parcel.width': return parcel.width;
    case 'parcel.height': return parcel.height;
    case 'free': case 'held': case 'offline': return key;
    default: throw Error('unknown-field');
  }
}
function test(a, op, b) {
  switch (op) {
    case 'eq': return a === b;
    case 'gte': return a >= b;
    case 'gt': return a > b;
    case 'lte': return a <= b;
    case 'lt': return a < b;
    default: throw Error('unknown-comparison');
  }
}
export function selectLocker({parcel,lockers}, rule=baseline) {
  const eligible = lockers.filter(locker =>
    rule.filter.every(([left,op,right]) =>
      test(field(locker,parcel,left),op,field(locker,parcel,right))));
  eligible.sort((a,b)=>{
    for(const [key,dir] of rule.orderBy){
      const score=compare(field(a,parcel,key),field(b,parcel,key));
      if(score) return dir==='asc'?score:-score;
    }
    return 0;
  });
  return eligible.at(0)?.id ?? null;
}
