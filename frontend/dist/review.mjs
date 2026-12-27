import {clock} from './activity.mjs'

// Keep the highest local maximum in each neighborhood, then show in time order.
export function peaks(samples,duration,limit=3,preselected=false){
 const spacing=Math.max(.45,Math.min(2,duration/5))
 const candidates=preselected?samples.slice():samples.filter(({value},i)=>value>0&&
   value>=(samples[i-1]?.value??0)&&value>(samples[i+1]?.value??0))
 const result=[]
 for(const point of candidates.sort((a,b)=>b.value-a.value||a.time-b.time)){
   if(result.every(p=>Math.abs(p.time-point.time)>=spacing))result.push(point)
   if(result.length===limit)break
 }
 return result.sort((a,b)=>a.time-b.time)
}
export function highlights({values,duration}){
 if(!values?.length||!duration)return []
 // Match the seek slider precision so notes at a highlight have the same timestamp.
 const lastFrame=Math.max(0,duration-.1)
 const interval=duration/Math.max(1,values.length-1)
 const points=values.map((value,i)=>({
   time:Math.round(100*Math.min(lastFrame,i*interval))/100,value
 }))
 return peaks(points,duration)
}
export function timecode(t){
 const tenths=Math.round(Math.max(0,t)*10)
 return clock(tenths/10)+'.'+tenths%10
}
export function putNote(notes,time,text){
 const key=Math.round(time*10)/10
 const clean=text.trim().slice(0,160)
 return [...notes.filter(n=>n.time!==key),...(clean?[{time:key,text:clean}]:[])].sort((a,b)=>a.time-b.time)
}
export function exportName(name,time,ext){
 const base=name.replace(/\.[^.]+$/,'').replace(/[\\/:*?"<>|]/g,'_')
 return base+'-'+timecode(time).replace(':','m')+'s.'+ext
}
