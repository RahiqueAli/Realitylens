import {setupSync} from './cloud.js'
import {reviewPanel} from './panel.js'
import {live} from './live.js'
let player=null
import clips from './clips.js'
import {chart,setupChart,showClip,endPreview,pulse} from './chart.js'
import {clock} from './activity.mjs'
import {startSession} from './session.mjs'
const $=id=>document.getElementById(id)
const paths={
cloud:'M7 18a5 5 0 0 1-1-9.9A7 7 0 0 1 19.5 10a4 4 0 0 1-.5 8ZM12 16V9m-3 3 3-3 3 3',
star:'M12 2l3 6.5 7 1-5 5 1 7-6-3.4-6 3.4 1-7-5-5 7-1z',
edit:'M4 16l13-13 4 4-13 13-5 1zM14 6l4 4',
pulse:'M2 12h5l3-9 4 18 3-9h5',
upload:'M12 16V3m-5 5 5-5 5 5M4 15v6h16v-6',
play:'M6 4v16l13-8Z',
pause:'M8 5v14M16 5v14',
addPhoto:'M21 12v7q0 2-2 2H5q-2 0-2-2V5q0-2 2-2h7M3 17l6-6 5 5 3-3 4 4M19 2v6m-3-3h6',
video:'M3 5h12v14H3zM15 10l6-4v12l-6-4z',
down:'M6 9l6 6 6-6',
camera:'M3 7h4l2-3h6l2 3h4v13H3zM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
scan:'M3 9V5q0-2 2-2h4m6 0h4q2 0 2 2v4M3 15v4q0 2 2 2h4m6 0h4q2 0 2-2v-4M6 12h12',
grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
split:'M3 4h18v16H3zM12 2v20',plus:'M12 4v16M4 12h16',
moon:'M21 14A9.5 9.5 0 0 1 10 3a9.5 9.5 0 1 0 11 11Z',
sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M19 5l-1 1',
photo:'M3 4h18v16H3zM3 17l6-6 5 5 3-3 4 4M15 8h1v1h-1z',
download:'M12 3v12m-5-5 5 5 5-5M3 16v5h18v-5',
box:'M6 4h12M6 20h12M4 6v12M20 6v12M2 2h4v4H2zM18 2h4v4h-4zM2 18h4v4H2zM18 18h4v4h-4z',
tag:'M3 3h10l9 9-10 10-9-9zM8 8h1v1H8z',
expand:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
close:'M5 5l14 14M5 19 19 5',
reset:'M3 4v6h6M3 10a9 9 0 1 1 1 7',
chip:'M5 5h14v14H5zM9 9h6v6H9zM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3',
lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
swap:'M3 7h18l-4-4M21 17H3l4 4',
eye:'M2 12Q12-3 22 12Q12 27 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
off:'M3 3l18 18M9 5Q16 3 22 12l-3 4M5 8l-3 4q6 9 14 6'}
function icon(node,name){
 node.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[name]+'"/></svg>'
}
for(const i of document.querySelectorAll('[data-i]'))icon(i,i.dataset.i)
const make=(tag,text)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;return el}
const pressed=(el,on)=>el.setAttribute('aria-pressed',on)
function theme(){
 const dark=document.documentElement.classList.contains('dark')
 icon($('theme'),dark?'sun':'moon')
 $('theme').ariaLabel=dark?'Light theme':'Dark theme'
}
theme()
$('theme').onclick=()=>{const dark=document.documentElement.classList.toggle('dark');theme();try{localStorage.rlAppearance=dark?'dark':'light'}catch{}}
const panel=reviewPanel(icon,pulse,entry=>sync.changed(entry))
const session=startSession(),items=new Map()
for(const clip of clips){
 const id=session.add(new File([],clip.name,{type:'video/mp4'}))
 const entry={...clip,id,video:true,sample:true,stills:new Map([[clip.time,clip.poster]])}
 try{entry.starred=localStorage.getItem('rl.star.'+entry.url)==='1'}catch{}
 items.set(id,entry)
 session.record(id,clip.rows,clip.time)
}
const first=items.get(1),demo=items.get(2)
let lastPhoto=null,lastVideo=first
$('demo').onclick=()=>{if(!item.video||item.stream)select(lastVideo)}
$('photo').onclick=()=>{if(lastPhoto)select(lastPhoto);else $('imagePick').click()}
$('imagePick').onchange=e=>{if(e.target.files.length)add(e.target.files);e.target.value=''}
$('fold').onclick=()=>{
 const closed=$('fold').getAttribute('aria-expanded')==='true'
 $('fold').setAttribute('aria-expanded',!closed)
 $('inspector').classList.toggle('collapsed',closed)
}
let item,source,rows=null,chosen=-1,showBoxes=true,showLabels=true,job=0,seconds=0,ready=false
const muted=new Set()
const threshold=()=>+$('range').value/100
let movingOnly=false,autoHighlight=true
const visible=()=>rows?.filter(row=>item.video?(!movingOnly||row.motion==='Moving'):row.score>=threshold())||[]
$('moving').onclick=()=>{movingOnly=!movingOnly;pressed($('moving'),movingOnly);renderVideo()}
const frame=$('frame'),stage=$('stage')
function fit(){
 const w=source?.videoWidth||source?.naturalWidth,h=source?.videoHeight||source?.naturalHeight
 if(!w||!h)return
 item.width=w;item.height=h
 stage.style.setProperty('--ratio',w+'/'+h)
 const scale=Math.min(stage.clientWidth/w,stage.clientHeight/h)
 frame.style.width=w*scale+'px';frame.style.height=h*scale+'px'
 $('dims').textContent=w+' × '+h
}
new ResizeObserver(()=>{fit();if(item?.video)renderVideo()}).observe(stage)
function renderVideo(){
 $('marks').replaceChildren()
 $('export').disabled=!rows
 pressed($('boxes'),showBoxes);pressed($('original'),!showBoxes);pressed($('labels'),showLabels)
 if(!rows||!showBoxes)return
 const placed=[],tags=[],width=frame.clientWidth,height=frame.clientHeight
 for(const {box:[x,y,r,b],label,motion} of visible()){
   const mark=make('div')
   mark.className=label==='Motion'?'track unknown':'track'
   const color=label==='Motion'?'#7ce3ff':motion==='Moving'?'#34ffc2':motion==='Still'?'#ffcf59':'#d4deff'
   mark.style.cssText='--color:'+color+';left:'+x*100+'%;top:'+y*100+'%;width:'+(r-x)*100+'%;height:'+(b-y)*100+'%'
   $('marks').append(mark)
   if(!showLabels)continue
   const tag=make('span',label==='Motion'||motion==='Checking'?label:label+' · '+motion)
   tag.className='track-label';tag.style.setProperty('--color',color)
   $('marks').append(tag)
   tags.push({tag,x,y,r,b})
 }
 // Measure labels together to avoid a full layout per detection.
 for(const t of tags){t.w=t.tag.offsetWidth;t.h=t.tag.offsetHeight}
 for(const {tag,x,y,r,b,w,h} of tags){
   const center=(x+r)*width/2
   let point
   for(const top of [y*height-h,b*height,y*height-2*h,b*height+h,y*height,y*height-3*h]){
     if(top<0||top+h>height)continue
     for(const start of [center-w/2,x*width,r*width-w]){
       const left=Math.max(0,Math.min(width-w,start))
       if(placed.some(p=>left<p.x+p.w&&left+w>p.x&&top<p.y+h&&top+h>p.y))continue
       point={x:left,y:top,w};break
     }
     if(point)break
   }
   if(!point){tag.remove();continue}
   placed.push(point)
   tag.style.left=point.x+'px';tag.style.top=point.y+'px'
 }
}
function position([x,y,r,b]){
 return 'left:'+x*100+'%;top:'+y*100+'%;width:'+(r-x)*100+'%;height:'+(b-y)*100+'%'
}
function render(){
 if(item.video){renderVideo();return}
 $('marks').replaceChildren();$('results').replaceChildren()
 $('score').textContent=$('range').value+'%'
 $('count').textContent=visible().length
 $('export').disabled=!rows
 pressed($('boxes'),showBoxes);pressed($('original'),!showBoxes);pressed($('labels'),showLabels)
 if(!rows)return
 $('status').textContent=visible().length?'':rows.length?'No matches. Try lowering the threshold.':'No objects detected at or above 35%.'
 if(chosen<0&&rows.length&&visible().length===rows.length&&!muted.size&&autoHighlight)chosen=0
 for(const [i,row] of rows.entries()){
   if(row.score<threshold())continue
   const [x,y,r,b]=row.box
   const pct=Math.round(row.score*100)+'%'
   const name=row.label[0].toUpperCase()+row.label.slice(1)
   const mark=make('button')
   mark.ariaLabel='Inspect '+name+' '+pct
   mark.className='mark'+(y<.075?' inside':'')+(x>.67?' right':'')+(chosen<0?'':chosen===i?' chosen':' dim')
   mark.style.cssText=position(row.box)
   if(showLabels)mark.append(make('span',name+' '+pct))
   if(showBoxes&&!muted.has(i))$('marks').append(mark)
   const line=make('div'),pick=make('button'),toggle=make('button'),dot=make('span')
   line.className='row'+(chosen===i&&showBoxes?' selected':'');dot.className='dot'
   const crop=make('canvas'),w=source.videoWidth||source.naturalWidth,h=source.videoHeight||source.naturalHeight
   crop.width=crop.height=96
   const size=Math.max(1,Math.min((r-x)*w,(b-y)*h))
   if(w&&h)crop.getContext('2d').drawImage(source,((x+r)*w-size)/2,((y+b)*h-size)/2,size,size,0,0,96,96)
   const info=make('span')
   info.append(make('em',name),make('small',Math.round((r-x)*w)+' × '+Math.round((b-y)*h)+' px'))
   pick.append(dot,crop,info,make('strong',pct))
   pressed(pick,chosen===i)
   mark.onclick=pick.onclick=()=>{autoHighlight=false;chosen=chosen===i?-1:i;muted.delete(i);showBoxes=true;render()}
   const hidden=muted.has(i)||!showBoxes
   toggle.ariaLabel=(hidden?'Show ':'Hide ')+name+' box';icon(toggle,hidden?'off':'eye')
   toggle.onclick=()=>{showBoxes=true;hidden?muted.delete(i):muted.add(i);if(chosen===i)chosen=-1;render()}
   line.append(pick,toggle);$('results').append(line)
 }
}
function reset(){
 muted.clear();chosen=-1;autoHighlight=true;showBoxes=showLabels=true;$('range').value=65;render()
}
$('range').oninput=()=>{chosen=-1;render()}
$('reset').onclick=reset
$('boxes').onclick=()=>{showBoxes=true;muted.clear();render()}
$('original').onclick=()=>{showBoxes=false;render()}
$('labels').onclick=()=>{showLabels=!showLabels;if(showLabels)showBoxes=true;render()}
function expand(on){
 document.body.classList.toggle('full',on)
 $('expand').title=$('expand').ariaLabel=on?'Close expanded view':'Expand image'
 icon($('expand'),on?'close':'expand')
}
$('expand').onclick=()=>expand(!document.body.classList.contains('full'))
window.addEventListener('keydown',e=>{if(e.key==='Escape')expand(false)})
function thumbnail(entry){
 const m=make(entry.video?'video':'img')
 if(entry.video)m.className='movie'
 if(entry.video){
   m.preload=entry.poster?'none':'metadata';m.muted=true;m.playsInline=true
   if(entry.poster)m.poster=entry.poster
 }
 else{m.alt='';m.loading='lazy'}
 m.src=entry.url
 return m
}
function strip(){
 $('strip').replaceChildren()
 $('total').textContent=items.size
 for(const entry of items.values()){
   const btn=make('button');btn.title=btn.ariaLabel=entry.name
   pressed(btn,item===entry);btn.append(thumbnail(entry));btn.onclick=()=>select(entry)
   if(entry.video){const play=make('i');icon(play,'play');btn.append(play)}
   $('strip').append(btn)
   if(item===entry)requestAnimationFrame(()=>{if(btn.isConnected)$('strip').scrollLeft=btn.offsetLeft-$('strip').offsetLeft-$('strip').clientWidth/2})
 }
 const add=make('button');add.id='more';add.ariaLabel='Add media';icon(add,'plus');add.onclick=()=>$('picker').click();$('strip').append(add)
}
let cameraRequest=0,previousMedia
function select(entry,startAt=0){
 finishRecording()
 $('pulse').hidden=!entry.video

 $('liveFlag').hidden=!entry.stream
 $('camera').ariaLabel=$('camText').textContent=entry.stream?'Stop camera':'Live camera'
 $('camera').classList.toggle('streaming',!!entry.stream)
 $('flip').hidden=true
 $('recordLive').hidden=!entry.stream||!window.MediaRecorder
 $('sound').hidden=!!entry.sample

 cameraRequest++
 if(!entry.stream){
   if(entry.video)lastVideo=entry
   else lastPhoto=entry
 }
 pressed($('photo'),!entry.video);pressed($('demo'),!!entry.video)
 if(item?.stream){item.stream.getTracks().forEach(track=>track.stop());source.srcObject=null}
 if(entry.stream&&!item?.stream)previousMedia=item
 $('moving').hidden=!entry.video;movingOnly=false;pressed($('moving'),false)
 $('stop').hidden=!entry.stream
 player?.dispose();player=null
 const isVideo=!!entry.video
 document.body.classList.toggle('video',isVideo)
 $('transport').hidden=$('save').hidden=!isVideo||!!entry.stream
 $('retry').hidden=true;stage.style.removeProperty('--ratio')
 $('results').replaceChildren();$('marks').replaceChildren();$('score').textContent=$('range').value+'%'
 job++;ready=false;rows=null;seconds=0
 const prev=source
 item=entry;source=make(item.video?'video':'img');prev?.pause?.();prev?.remove()
 const target=source
 panel.open(entry,target)
 frame.prepend(target);$('dims').textContent=''
 $('filename').textContent=item.name;$('sample').hidden=!item.sample
 $('sample').title=item===demo?'OpenCV sample video':'Intel sample video · CC BY 4.0'
 $('run').hidden=true;$('status').textContent='Opening media…'
 autoHighlight=true;chosen=-1;muted.clear();showBoxes=showLabels=true;render()
 target.onerror=()=>{
   if(target!==source)return
   job++;rows=null;render();ready=false;target.hidden=true;$('run').hidden=true
   $('status').textContent='Could not open this file. Try JPEG, PNG or H.264 MP4.'
 }
 if(item.video){
   if(item.poster)target.poster=item.poster
   if(startAt>0)target.addEventListener('loadedmetadata',()=>{target.currentTime=startAt},{once:true})
   player=live(target,{fit,pulse:panel.activity,duration:item.duration,update:next=>{rows=next;seconds=target.currentTime;renderVideo()},
     save:(time,result)=>{
       const c=make('canvas')
       c.width=Math.min(1280,target.videoWidth)
       c.height=Math.max(1,Math.round(c.width*target.videoHeight/target.videoWidth))
       c.getContext('2d').drawImage(target,0,0,c.width,c.height)
       entry.stills.set(time,c.toDataURL('image/jpeg',.85))
       entry.saved=time
       session.record(entry.id,result.filter(row=>row.score!==null),time)
     }})
 }else{
   target.alt=entry.name
   target.onload=()=>{
     if(source!==target)return
     ready=true;fit()
     if(!entry.sample){
       const still=make('canvas'),s=Math.min(1,4096/Math.max(target.naturalWidth,target.naturalHeight))
       still.width=still.naturalWidth=Math.max(1,Math.round(s*target.naturalWidth))
       still.height=still.naturalHeight=Math.max(1,Math.round(s*target.naturalHeight))
       try{still.getContext('2d').drawImage(target,0,0,still.width,still.height)}catch{target.onerror();return}
       still.setAttribute('role','img');still.ariaLabel=entry.name;target.replaceWith(still);source=still;fit()
     }
     rows=session.inspect({id:item.id})
     if(rows)render();else scan()
   }
 }
 if(entry.stream){
   target.srcObject=entry.stream
   target.play().catch(()=>{if(item===entry)stopCamera()})
   for(const track of entry.stream.getTracks())track.onended=()=>{if(item===entry)stopCamera()}
 }else target.src=item.url
 strip()
}
async function scan(){
 if(!ready)return
 const token=++job,at=seconds
 $('run').hidden=true;$('status').textContent='Preparing local detector…'
 try{
   const network=await model()
   if(token!==job)return
   $('status').textContent='Analyzing…'
   const predictions=await detect(network,source)
   if(token!==job||item.video&&(!source.paused||source.currentTime!==at))return
   const result=predictions.map(({label,score,l,t,r,b})=>({label,score,box:[l,t,r,b]}))
   session.record(item.id,result,at);rows=result;render()
   if(!$('library').hidden)library()
   if(!$('compare').hidden)compare()
 }catch(error){
   if(token!==job)return
   $('status').textContent='Analysis failed. Check the connection and retry.'
   $('run').hidden=false;$('run').disabled=false;$('run').textContent='Retry analysis'
 }
}
$('run').onclick=scan
$('export').onclick=()=>{
 const a=make('a')
 a.href=URL.createObjectURL(new Blob([JSON.stringify({name:item.name,seconds,notes:item.notes,model:'YOLO11n',threshold:item.video?undefined:threshold(),coordinates:'normalized left, top, right, bottom',detections:visible()},null,2)],{type:'application/json'}))
 a.download=item.name+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
function add(files,open=true,duration){
 const entries=[]
 for(let file of files){
   if(!file.type&&/\.(mp4|m4v|mov|webm|3gp|ogv)$/i.test(file.name))file=new File([file],file.name,{type:'video/'+file.name.split('.').pop()})
   if(!/^(image|video)\//.test(file.type))continue
   const id=session.add(file),video=file.type.startsWith('video/')
   const entry={id,name:file.name,bytes:file.size,modified:file.lastModified,url:URL.createObjectURL(file),video,stills:new Map(),duration}
   entries.push(entry)
 }
 if(!entries.length){alert('Choose photos or videos supported by your browser.');return}
 const old=[...items];items.clear()
 for(const entry of entries){items.set(entry.id,entry);sync.added(entry)}
 for(const [id,entry] of old)items.set(id,entry)
 if(open){select(entries[0]);location.hash='analyze'}
 else{strip();if(!$('library').hidden)library()}
}
let recording=null,facing='environment',pending=false
function finishRecording(open=false){
 if(!recording)return
 const r=recording
 recording=null;r.open=open;r.duration=(performance.now()-r.start)/1000
 clearInterval(r.timer)
 if(r.rec.state!=='inactive')r.rec.stop()
 $('recordLive').textContent='Record'
 $('flip').disabled=false
 $('liveFlag').textContent='LIVE'
}
function stopCamera(){
 if(!item?.stream)return
 select(previousMedia||first)
}
$('stop').onclick=stopCamera
function cancelCamera(){
 cameraRequest++
 if($('choices').open)$('choices').close()
 pending=false
 stopCamera()
}
window.addEventListener('pagehide',cancelCamera)
document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelCamera()})
$('camera').onclick=()=>item?.stream?stopCamera():startCamera()
$('record').onclick=()=>{$('choices').close();$('capture').click()}
$('capture').onchange=e=>{if(e.target.files.length)add(e.target.files);e.target.value=''}
$('choices').onclose=()=>{if(!$('choices').open){cameraRequest++;pending=false}}
$('watch').onclick=()=>startCamera()
$('flip').onclick=()=>{
 if(recording)return
 const next=facing==='environment'?'user':'environment'
 stopCamera()
 startCamera(next)
}
async function startCamera(side='environment'){
 if(pending)return
 pending=true
 const request=++cameraRequest
 const dialog=$('choices')
 $('cameraError').hidden=true
 $('watch').disabled=true
 $('watch').textContent='Waiting for camera…'
 if(!dialog.open)dialog.showModal()
 try{
   const stream=await navigator.mediaDevices.getUserMedia({
     video:{facingMode:{ideal:side},width:{ideal:1280},height:{ideal:720}},audio:false
   })
   if(request!==cameraRequest||document.hidden||!dialog.open){
     stream.getTracks().forEach(track=>track.stop());return
   }
   facing=stream.getVideoTracks()[0].getSettings().facingMode||side
   pending=false
   dialog.close()
   select({name:'Live camera',video:true,stream})
   location.hash='analyze'
   navigator.mediaDevices.enumerateDevices().then(devices=>{
     if(item.stream===stream)$('flip').hidden=devices.filter(d=>d.kind==='videoinput').length<2
   }).catch(()=>{})
 }catch(error){
   if(request!==cameraRequest)return
   pending=false
   $('cameraError').hidden=false
   $('cameraError').textContent=error.name==='NotAllowedError'?'Camera access was blocked. Allow it in your browser settings or use a recorded clip.':'No camera available. Try your phone browser or choose a video.'
   $('watch').disabled=!navigator.mediaDevices?.getUserMedia
   $('watch').textContent='Try again'
 }
}
$('recordLive').onclick=()=>{
 if(recording){finishRecording(true);return}
 if(!item.stream)return
 try{
   const rec=new MediaRecorder(item.stream),chunks=[]
   const r={rec,start:performance.now(),open:false}
   rec.ondataavailable=ev=>{if(ev.data.size)chunks.push(ev.data)}
   rec.onstop=()=>{
     if(recording===r)finishRecording()
     if(!chunks.length)return
     const type=chunks[0].type||rec.mimeType,ext=type.includes('mp4')?'mp4':'webm'
     const file=new File(chunks,['Recording',Date.now()].join(' ')+'.'+ext,{type})
     add([file],r.open&&item?.stream===rec.stream,r.duration)
   }
   rec.start(1000)
   recording=r
   $('recordLive').textContent='Finish recording'
   $('liveFlag').textContent='REC 0:00'
   $('flip').disabled=true
   r.timer=setInterval(()=>{$('liveFlag').textContent='REC '+clock((performance.now()-r.start)/1000)},500)
 }catch{
   alert('This browser cannot record the camera. Live detection is still available.')
 }
}
$('open').onclick=()=>$('picker').click()
$('picker').onchange=e=>{if(e.target.files.length)add(e.target.files);e.target.value=''}
document.ondragover=e=>e.preventDefault()
document.ondrop=e=>{e.preventDefault();if(e.dataTransfer.files.length)add(e.dataTransfer.files)}
let mediaFilter='All',picked=[],pendingPair=null
const libFilters=document.querySelectorAll('.libtools .segments button')
for(const btn of libFilters)btn.onclick=()=>{
 mediaFilter=btn.textContent
 for(const sibling of libFilters)pressed(sibling,sibling===btn)
 library()
}
function updatePicks(){
 $('picked').textContent='('+picked.length+')'
 $('compareSelected').disabled=picked.length!==2
 for(const c of $('grid').querySelectorAll('input')){
   c.checked=picked.includes(c.value)
   c.disabled=!c.checked&&picked.length===2
   c.closest('article').classList.toggle('selected',c.checked)
 }
}
$('compareSelected').onclick=()=>{
 if(picked.length===2){pendingPair=picked.slice();location.hash='compare'}
}
setupChart((entry,time)=>{select(entry,time);location.hash='analyze'},icon)
function library(){
 const list=[]
 $('photoFilter').hidden=![...items.values()].some(e=>!e.video)
 $('clear').hidden=![...items.values()].some(e=>!e.sample)
 const type=$('type').value
 picked=picked.filter(key=>{
   const e=items.get(Number(key.split('@')[0]))
   return e&&(!e.video||Number(key.split('@')[1])===(e.saved??e.time))
 })
 const matches=new Map(session.list($('query').value).map(r=>[r.id,r]))
 $('grid').replaceChildren()
 $('clear').disabled=![...items.values()].some(e=>!e.sample)
 for(const e of items.values()){
   if(!matches.has(e.id)||type==='Samples'&&!e.sample||type==='Imports'&&e.sample||mediaFilter==='Photos'&&e.video||mediaFilter==='Videos'&&!e.video||mediaFilter==='Starred'&&!e.starred)continue
   list.push(e)
   const card=make('article'),btn=make('button'),r=matches.get(e.id)
   const cover=make('div'),meta=make('div'),badge=make('span',e.sample?'Sample':e.video?'Video':'Photo')
   badge.className='badge';cover.className='cover';meta.className='meta'
   const thumb=thumbnail(e)
   cover.append(thumb,badge)
   const stamp=make('span')
   if(e.video){
     const play=make('i')
     play.className='playIcon';icon(play,'play')
     stamp.className='duration'
     cover.append(play,stamp)
     btn.ariaLabel='Analyze '+e.name
   }
   const dims=make('small')
   function dimensions(){
     const w=thumb.naturalWidth||thumb.videoWidth||e.width,h=thumb.naturalHeight||thumb.videoHeight||e.height
     dims.textContent=w?w+' × '+h:''
     if(e.video){
       if(Number.isFinite(thumb.duration))e.duration=thumb.duration
       stamp.textContent=e.duration?clock(Math.round(e.duration)):'Video'
     }
   }
   thumb.onload=thumb.onloadedmetadata=dimensions
   dimensions()
   const time=e.saved??e.time??r.frames.at(-1),key=e.id+'@'+time
   const hits=time===undefined?[]:session.inspect({id:e.id,seconds:time},threshold())
   const description=e.video?(r.frames.length?'Frame '+clock(time)+' · '+hits.length+(hits.length===1?' object':' objects'):'Open and save a frame to compare'):
     time===undefined?'Open to analyze':hits.length?hits.length+(hits.length===1?' object · ':' objects · ')+[...new Set(hits.map(h=>h.label))].join(', '):'No matching objects'
   meta.append(make('strong',e.name),dims,make('p',description))
   btn.append(cover,meta)
   btn.onclick=()=>{select(e);location.hash='analyze'}
   card.append(btn)
   if(time!==undefined){
     const check=make('input'),label=make('label','Compare')
     check.type='checkbox';check.value=key;check.ariaLabel='Compare '+e.name
     check.onchange=()=>{
       picked=check.checked?[...picked,key]:picked.filter(id=>id!==key)
       updatePicks()
     }
     label.prepend(check);card.append(label)
   }else{
     const action=make('button',e.video?'Open video':'Analyze photo')
     action.onclick=btn.onclick;card.append(action)
   }
   if(e.video){
     const previewBtn=make('button','Preview')
     const glyph=make('i');icon(glyph,'pulse')
     previewBtn.prepend(glyph)
     previewBtn.className='showChart';previewBtn.ariaLabel='Preview '+e.name
     previewBtn.onclick=()=>{
       showClip(e,true)
       $('activity').scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'})
     }
     card.append(previewBtn)
   }
   const star=make('button')
   star.className='star';icon(star,'star')
   star.ariaLabel='Star '+e.name
   function refreshStar(){
     pressed(star,!!e.starred)
     star.title=e.starred?'Remove star':'Star this file'
   }
   refreshStar()
   star.onclick=()=>{
     e.starred=!e.starred
     sync.changed(e)
     if(e.sample)try{localStorage.setItem('rl.star.'+e.url,e.starred?'1':'0')}catch{}
     if(mediaFilter==='Starred')library()
     else refreshStar()
   }
   card.append(star)
   $('grid').append(card)
 }
 updatePicks()
 const n=$('grid').childElementCount
 const videos=list.filter(e=>e.video)
 $('libTotals').textContent=videos.length+(videos.length===1?' video':' videos')+(list.length>videos.length?' · '+(n-videos.length)+' photos':'')
 $('summary').textContent=n?'':mediaFilter==='Starred'?'No matching favorites. Use the star on a file to add it here.':'No matches. Change the filter or search term.'
 chart(list,item)
}
$('query').oninput=$('type').onchange=library
$('clear').onclick=()=>{$('confirm').returnValue='';$('confirm').showModal()}
$('confirm').onclose=()=>{
 if($('confirm').returnValue!=='yes')return
 for(const [id,e] of items)if(!e.sample){URL.revokeObjectURL(e.url);items.delete(id);session.remove(id)}
 $('a').replaceChildren();$('b').replaceChildren()
 $('left').replaceChildren();$('right').replaceChildren()
 lastVideo=first;lastPhoto=null;picked=[];pendingPair=null
 $('query').value='';$('type').selectedIndex=0;select(first);libFilters[0].click()
}
const frames=new Map(),selectors=[$('left'),$('right')]
let annotated=true
$('compareFile').onclick=()=>{
 if(item&&!item.video&&rows)pendingPair=[item.id+'@0',$('right').value]
}
function compare(){
 frames.clear()
 const entries=new Map(session.list().map(e=>[e.id,e]))
 for(const e of items.values()){
   for(const t of entries.get(e.id).frames){
     frames.set(e.id+'@'+t,{id:e.id,seconds:t,url:e.video?e.stills.get(t):e.url,name:e.name+(e.video?' · '+t.toFixed(2)+' s':''),sample:e.sample})
   }
 }
 for(const [i,sel] of selectors.entries()){
   const last=pendingPair?.[i]||sel.value
   sel.replaceChildren()
   for(const [key,f] of frames)sel.add(new Option((i?'B · ':'A · ')+f.name,key))
   if(frames.has(last))sel.value=last
   else if(!i&&frames.has(item.id+'@'+seconds))sel.value=item.id+'@'+seconds
   if(i&&sel.value===$('left').value)sel.selectedIndex=$('left').selectedIndex===0?1:0
 }
 pendingPair=null
 $('pairThreshold').value=$('range').value
 differences()
}
function differences(){
 const [a,b]=selectors.map(sel=>frames.get(sel.value))
 const min=Number($('pairThreshold').value)/100
 $('pairScore').textContent=$('pairThreshold').value+'%'
 $('samplePair').hidden=!a.sample&&!b.sample
 $('samplePair').textContent=a.sample&&b.sample?'Sample data':'Includes sample'
 for(const [i,entry] of [a,b].entries()){
   const panel=$(i?'b':'a'),hits=session.inspect(entry,min)
   const count=$(i?'countB':'countA')
   count.textContent=hits.length+(hits.length===1?' object':' objects')
   if(!panel.firstChild||panel.dataset.key!==selectors[i].value){
     const img=make('img')
     img.alt=entry.name;img.src=entry.url
     const wrap=make('div');wrap.className='compareFrame';wrap.append(img)
     panel.replaceChildren(wrap);panel.dataset.key=selectors[i].value
   }
   const wrap=panel.firstChild
   wrap.querySelectorAll('.mark').forEach(node=>node.remove())
   if(annotated)for(const row of hits){
     const mark=make('div')
     mark.className='mark'+(row.box[1]<.10?' inside':'')+(row.box[0]>.67?' right':'')
     mark.style.cssText=position(row.box)
     mark.append(make('span',row.label+' '+Math.round(row.score*100)+'%'))
     wrap.append(mark)
   }
 }
 const table=make('table'),head=table.createTHead().insertRow()
 for(const title of ['Object class','File A','File B','Delta'])head.append(make('th',title))
 const body=table.createTBody()
 for(const row of session.compare(a,b,min)){
   const tr=body.insertRow()
   for(const value of [row.label,row.left,row.right,(row.change>0?'+':'')+row.change])tr.insertCell().textContent=value
 }
 $('diff').replaceChildren(make('h2','Class breakdown'))
 if(body.rows.length)$('diff').append(table)
 else $('diff').append(make('p','No detections at this confidence. Lower the threshold to see more.'))
}
$('pairThreshold').oninput=differences
for(const btn of [$('annotatePair'),$('originalPair')])btn.onclick=()=>{
 annotated=btn===$('annotatePair')
 pressed($('annotatePair'),annotated);pressed($('originalPair'),!annotated)
 differences()
}
for(const [i,btn] of [...$('ab').children].entries())btn.onclick=()=>{
 for(const sibling of $('ab').children)pressed(sibling,sibling===btn)
 $('compare').classList.toggle('viewB',!!i)
}
for(const [i,sel] of selectors.entries())sel.onchange=()=>{
 const other=selectors[1-i]
 if(other.value===sel.value)other.value=$(i?'b':'a').dataset.key
 differences()
}
$('swap').onclick=()=>{const v=$('left').value;$('left').value=$('right').value;$('right').value=v;differences()}
function route(){
 const page=['library','compare'].includes(location.hash.slice(1))?location.hash.slice(1):'analyze'
 for(const a of document.querySelectorAll('nav a')){
   const id=a.hash.slice(1);$(id).hidden=id!==page
   if(id===page){a.setAttribute('aria-current','page');document.title='RealityLens · '+a.textContent}
   else a.removeAttribute('aria-current')
 }
 expand(false)
 if(page!=='library')endPreview()
 if(page!=='analyze'){cancelCamera();source.pause?.()}else player?.resume()
 if(page==='compare')compare()
 if(page==='library')library()
 scrollTo(0,0)
}
select(location.hash==='#video'?demo:first);route();window.addEventListener('hashchange',route)

const sync=setupSync(items,()=>{
 panel.refresh()
 if(!$('library').hidden)library()
})
