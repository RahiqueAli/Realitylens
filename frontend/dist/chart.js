import {activity,timeline,clock} from './activity.mjs'
const $=id=>document.getElementById(id)
const preview=$('preview'),scrub=$('chartSeek'),menu=$('chartSource')
let clips=[],current=null,analysis=null
const seconds=(i,n,t)=>i*t/Math.max(1,n-1)
function draw(id,values){
 const graph=timeline(values)
 $(id?'pulseLine':'line').setAttribute('d',graph.path)
 $(id?'pulseArea':'area').setAttribute('d',graph.path?graph.path+' L1000 100 L0 100 Z':'')
 return graph
}
export function pulse(values){
 $('pulseText').textContent=values.length?values.at(-1).toFixed(1)+'% changed':'Waiting for frames'
 draw(true,values)
}
function sync(){
 if(!current)return
 const {values=[],duration=0}=current
 const ratio=Math.min(1,preview.currentTime/(duration||1))
 $('previewTime').textContent=clock(preview.currentTime)+' / '+clock(duration)
 $('cursor').style.left=ratio*100+'%'
 scrub.value=preview.currentTime
 const value=values[Math.round(ratio*(values.length-1))]
 $('currentValue').textContent=value==null?'—':value.toFixed(1)+'%'
}
function plot(){
 const {values=[],duration=0}=current
 const {peak,index,top}=draw(false,values)
 const time=seconds(index,values.length,duration)
 $('maxTick').textContent=top+'%';$('midTick').textContent=top/2+'%'
 $('peak').hidden=$('peakDot').hidden=!values.length
 $('peak').textContent='Peak '+peak.toFixed(1)+'% · '+clock(time)
 $('peak').onclick=()=>seek(time)
 $('peakDot').style.left=100*index/Math.max(1,values.length-1)+'%'
 $('peakDot').style.bottom=100*peak/top+'%'
 scrub.max=duration;scrub.disabled=!duration
 $('ticks').replaceChildren(...Array.from({length:5},(_,i)=>{
   const span=document.createElement('span');span.textContent=clock(i*duration/4);return span
 }))
 sync()
}
function seek(t){
 if(!current||!current.duration)return
 preview.currentTime=Math.min(t,Math.max(0,current.duration-.08))
 sync()
}
scrub.oninput=()=>seek(+scrub.value)
preview.ontimeupdate=sync
preview.onerror=()=>{if(current)$('chartStatus').textContent='Preview unavailable. Try an H.264 MP4.'}
preview.onloadedmetadata=()=>{
 if(!current)return
 if(Number.isFinite(preview.duration))current.duration=preview.duration
 plot()
}
function wait(video,event,signal){
 return new Promise((resolve,reject)=>{
   const ctrl=new AbortController()
   const finish=done=>{clearTimeout(timer);ctrl.abort();done()}
   const fail=()=>finish(reject),timer=setTimeout(fail,10000)
   video.addEventListener(event,()=>finish(resolve),{signal:ctrl.signal})
   video.addEventListener('error',fail,{signal:ctrl.signal})
   signal.addEventListener('abort',fail,{signal:ctrl.signal})
 })
}
// Decode a bounded set of frames independently of preview playback.
async function measure(clip,signal){
 const v=document.createElement('video'),canvas=document.createElement('canvas')
 v.playsInline=v.muted=true;v.preload='auto'
 canvas.width=160;canvas.height=90
 const ctx=canvas.getContext('2d',{willReadFrequently:true})
 try{
   $('chartStatus').textContent='Sampling video on this device…'
   const ready=wait(v,'loadeddata',signal);v.src=clip.url;await ready
   const duration=Number.isFinite(v.duration)?v.duration:clip.duration
   if(!(duration>0))throw Error('Missing duration')
   const n=Math.max(2,Math.min(48,Math.round(duration*5)))
   let prev
   const values=[]
   for(let i=0;i<n;i++){
     if(signal.aborted)return
     // Some decoders return a blank surface on loadeddata. Always seek
     // into a real frame before measuring the first change.
     const done=wait(v,'seeked',signal)
     v.currentTime=duration*(i+.5)/n
     await done
     if(signal.aborted)return
     if(i%4===0)$('chartStatus').textContent='Sampling video · '+Math.round(i/n*100)+'%'
     ctx.clearRect(0,0,160,90)
     ctx.drawImage(v,0,0,160,90)
     const pixels=ctx.getImageData(0,0,160,90).data
     if(!pixels[3])throw Error('Frame unavailable')
     if(prev)values.push(activity(prev,pixels))
     prev=pixels
   }
   if(signal.aborted)return
   values.unshift(values[0])
   clip.values=values;clip.duration=duration
   $('chartStatus').textContent=''
   plot()
 }catch{
   if(!signal.aborted)$('chartStatus').textContent='No motion graph available for this clip.'
 }finally{
   v.removeAttribute('src');v.load()
 }
}
export function endPreview(){
 current=null;analysis?.abort();preview.pause()
 preview.removeAttribute('src');preview.removeAttribute('poster');preview.load()
}
export function showClip(clip,play=false){
 if(!clip)return
 if(current!==clip){
   endPreview()
   current=clip
   menu.value=String(clip.id)
   $('chartStatus').textContent=''
   if(clip.poster)preview.poster=clip.poster
   preview.src=clip.url
   plot()
   if(!clip.values){
     analysis=new AbortController()
     measure(clip,analysis.signal)
   }
 }
 if(play)preview.play().catch(()=>{})
}
export function setupChart(open,icon){
 preview.muted=true
 function controls(){
   const btn=$('previewToggle')
   btn.ariaLabel=preview.paused?'Play preview':'Pause preview'
   icon(btn,preview.paused?'play':'pause')
 }
 controls()
 preview.onplay=preview.onpause=preview.onemptied=preview.onloadeddata=controls
 preview.onclick=$('previewToggle').onclick=()=>preview.paused?preview.play().catch(()=>{}):preview.pause()
 $('analyzeClip').onclick=()=>{if(current)open(current,preview.currentTime)}
 menu.onchange=()=>showClip(clips.find(e=>e.id===+menu.value),!preview.paused)
}
export function chart(list,active){
 clips=list.filter(e=>e.video)
 $('activity').hidden=!clips.length
 if(!clips.length){endPreview();return}
 const selected=[current,active,...clips].find(e=>clips.includes(e))
 menu.replaceChildren(...clips.map(e=>new Option(e.name.replace(/\.[^.]+$/,''),String(e.id))))
 menu.value=String(selected.id)
 showClip(selected)
}
