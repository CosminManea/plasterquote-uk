export function access(started, now, subscribed=false, purchased=false){
 const end=Date.parse(started)+7*86400000
 if(!Number.isFinite(end))throw Error('Missing trial date')
 const remaining=Math.max(0,end-now)
 return {remaining, end:new Date(end).toISOString(), mode:purchased?'owner':subscribed?'subscriber':remaining?'trial':'expired'}
}
