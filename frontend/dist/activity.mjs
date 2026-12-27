// Percentage of sampled pixels that change visibly between consecutive samples.
// This is image activity, including camera motion, not a count of objects.
export function activity(before,after){
 if(!before||before.length!==after.length)return 0
 let changed=0
 for(let i=0;i<after.length;i+=4){
   if(Math.abs(before[i]-after[i])+Math.abs(before[i+1]-after[i+1])+Math.abs(before[i+2]-after[i+2])>68)changed++
 }
 return Math.round(changed*4000/after.length)/10
}
export function timeline(values){
 const peak=Math.max(0,...values)
 const top=Math.max(1,Math.ceil(peak/2)*2)
 const points=values.map((v,i)=>[+(1000*i/Math.max(1,values.length-1)).toFixed(2),+(100-v*100/top).toFixed(2)])
 return {peak,top,index:values.indexOf(peak),path:points.length?'M'+points.join(' L'):''}
}
export function clock(t){
 const n=Math.max(0,Math.floor(t||0))
 return Math.floor(n/60)+':'+String(n%60).padStart(2,'0')
}
