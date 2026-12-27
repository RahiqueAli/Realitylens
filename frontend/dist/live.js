import {activity} from './activity.mjs'
import {zoomWindow,restore} from './zoom.mjs'
import {tracker,luminance,W,H} from './tracking.mjs'

const $=id=>document.getElementById(id)
function stamp(t){
 const n=Math.floor(t||0)
 return Math.floor(n/60)+':'+String(n%60).padStart(2,'0')
}
export function live(video,{fit,update,save,pulse,duration}){
 const surface=document.createElement('canvas')
 surface.width=W;surface.height=H
 const ctx=surface.getContext('2d',{willReadFrequently:true})
 // Present the same decoded frame that motion analysis sees. Otherwise
 // the compositor can advance the video while the overlay is still pending.
 const display=document.createElement('canvas')
 display.style.pointerEvents='none'
 display.hidden=true
 video.after(display)
 const paint=display.getContext('2d',{alpha:false})
 function present(){
   const ratio=Math.min(1,1920/Math.max(video.videoWidth,video.videoHeight))
   const w=Math.max(1,Math.round(video.videoWidth*ratio)),h=Math.max(1,Math.round(video.videoHeight*ratio))
   if(display.width!==w||display.height!==h){display.width=w;display.height=h}
   paint.drawImage(video,0,0,w,h)
   display.hidden=false
 }
 const ac=new AbortController()
 const listen=(el,event,fn)=>el.addEventListener(event,fn,{signal:ac.signal})
 let worker=null,workerFailed=false,dead=false,epoch=0,raf=0,last=-1,lastScan=-1,busy=false,failed=false,started=false
 let history=[],sampleTime=-1,previous=null
 let fullScans=0,lastZoom=-1,lastFull=-1
 let tracks=tracker(),tracked=false,waiting=null
 Object.assign(video,{controls:false,playsInline:true,muted:true,preload:'auto',disablePictureInPicture:true})
 const play=$('play'),seek=$('seek'),notice=$('notice'),sound=$('sound'),saveBtn=$('save')
 const message=text=>{notice.hidden=!text;notice.textContent=text}
 function controls(){
   play.ariaLabel=video.paused?'Play':'Pause'
   sound.textContent=video.muted?'Unmute':'Mute'
   seek.max=Number.isFinite(video.duration)?video.duration:duration||0
   seek.value=video.currentTime
   $('time').textContent=stamp(video.currentTime)+' / '+stamp(+seek.max)
   saveBtn.disabled=!tracked||!video.paused||video.seeking
 }
 function reset(){
   history=[];previous=null;sampleTime=-1;pulse([])
   display.hidden=true;epoch++;last=lastScan=lastZoom=lastFull=-1;fullScans=0;tracked=false;tracks=tracker();update(null);controls()
 }
 function runWorker(data){
   return new Promise((resolve,reject)=>{
     if(!worker)worker=new Worker('inference-worker.js')
     worker.onmessage=e=>e.data.error?reject(Error(e.data.error)):resolve(e.data.rows)
     worker.onerror=()=>reject(Error('Worker unavailable'))
     worker.postMessage(data)
   })
 }
 async function infer(at){
   const ticket=epoch
   busy=true;lastScan=at.time
   try{
     const width=display.width,height=display.height
     const focus=tracks.focus()
     const closeUp=focus&&fullScans>=2&&at.time-lastFull<.55&&at.time-lastZoom>.65
     const crop=closeUp?zoomWindow(width,height,focus):null
     if(crop){lastZoom=at.time;fullScans=0}
     else{lastFull=at.time;fullScans++}
     const pixels=prepare(display,crop,true)
     let boxes
     if(!workerFailed){
       try{boxes=await runWorker(pixels)}
       catch{workerFailed=true;worker?.terminate();worker=null}
     }
     if(dead||epoch!==ticket)return
     if(!boxes)boxes=await inferPixels(await model(),pixels)
     if(dead||epoch!==ticket)return
     if(crop)boxes=restore(boxes,crop,width,height)
     if(!tracks.detect(boxes,at,!!crop)){lastScan=-1;return}
     tracked=true;message('');update(tracks.results());controls()
     if(!started){
       started=true
       if(!video.srcObject&&!$('analyze').hidden&&!document.hidden)video.play().catch(()=>message('Tap Play to start tracking'))
     }
   }catch{
     if(dead||epoch!==ticket)return
     failed=true;message('Motion only · Retry to load object labels')
     $('retry').hidden=false
     if(!video.srcObject&&!started&&!document.hidden&&!$('analyze').hidden){started=true;video.play().catch(()=>{})}
   }finally{
     busy=false
     if(!dead)schedule()
   }
 }
 function schedule(){
   if(!dead&&!raf)raf=requestAnimationFrame(tick)
 }
 function tick(){
   raf=0
   if(dead||video.seeking||$('analyze').hidden||document.hidden||video.readyState<2)return
   const t=video.srcObject?performance.now()/1000:video.currentTime
   // Seeks explicitly invalidate the track. Slow frame callbacks must not
   // discard an in-flight detection during uninterrupted playback.
   if(last>=0&&t<last-.1)reset()
   const scan=!failed&&!busy&&(lastScan<0||t-lastScan>=.145||(video.paused&&t-lastScan>.015))
   if(video.videoWidth&&video.videoHeight&&(last<0||t-last>=.029||scan||(video.paused&&t>last))){
     present()
     ctx.drawImage(display,0,0,W,H)
     const rgba=ctx.getImageData(0,0,W,H).data
     if(t-sampleTime>=.16){
       if(previous){
         history.push(activity(previous,rgba))
         if(history.length>68)history.shift()
         pulse(history)
       }
       previous=rgba;sampleTime=t
     }
     const at=tracks.push(luminance(rgba),t)
     last=t
     if(at.delta?.cut){lastScan=-1;tracked=false;fullScans=0}
     update(tracks.results())
     controls()
     if(scan)infer(at)
   }
   if(!video.paused)schedule()
 }
 function toggle(){
   started=true;message(failed?'Motion only':tracked?'':'Loading detector…')
   if(video.srcObject)return
   if(video.paused)video.play().catch(()=>message('This video could not play.'))
   else video.pause()
 }
 const speed=$('speed')
 speed.value='1'
 listen($('addNote'),'click',()=>{started=true})
 listen(speed,'change',()=>{video.playbackRate=Number(speed.value)})
 listen(document,'keydown',e=>{
   if(video.srcObject||$('analyze').hidden||document.querySelector('dialog[open]')||e.altKey||e.metaKey||e.ctrlKey||e.target.closest('input,textarea,select,button,a,[contenteditable]'))return
   if(e.key===' '){e.preventDefault();toggle()}
   if(['ArrowLeft','ArrowRight'].includes(e.key)&&+seek.max){
     e.preventDefault()
     started=true
     video.currentTime=Math.max(0,Math.min(+seek.max,video.currentTime+(e.key==='ArrowLeft'?-5:5)))
   }
 })
 listen(sound,'click',()=>{video.muted=!video.muted;controls()})
 listen(play,'click',toggle);listen(video,'click',toggle)
 listen(seek,'input',()=>{started=true;video.currentTime=Number(seek.value)})
 listen(video,'seeking',()=>{reset();message('Finding objects…')})
 listen(video,'seeked',schedule)
 listen(video,'loadedmetadata',()=>{fit();controls()})
 for(const name of ['loadeddata','canplay','play','ended','pause','resize']){
   listen(video,name,()=>{fit();controls();schedule()})
 }
 listen(saveBtn,'click',()=>{if(!saveBtn.disabled){save(video.currentTime,tracks.results());saveBtn.textContent='Saved';clearTimeout(waiting);waiting=setTimeout(()=>saveBtn.textContent='Save frame',1500)}})
 listen($('retry'),'click',()=>{failed=false;reset();$('retry').hidden=true;message('Loading detector…');schedule()})
 listen(document,'visibilitychange',()=>{if(document.hidden)video.pause();else schedule()})
 listen(video,'error',()=>{display.hidden=true;message('Cannot open this video. Try H.264 MP4.')})
 $('retry').hidden=true;saveBtn.textContent='Save frame';controls();message('Loading detector…')
 return {resume:schedule,dispose(){
   dead=true;display.remove();cancelAnimationFrame(raf);clearTimeout(waiting);ac.abort();worker?.terminate();message('')
 }}
}
