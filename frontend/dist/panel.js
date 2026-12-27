import {clock} from './activity.mjs'
import {highlights,peaks,timecode,putNote,exportName} from './review.mjs'

const $=id=>document.getElementById(id)
function element(type,text){
 const node=document.createElement(type)
 if(text!=null)node.textContent=text
 return node
}

// Use the presented frame and visible overlays, even if decoding has advanced.
function snapshot(media,name){
 const source=$('frame').querySelector('canvas:not([hidden])')||media
 const out=element('canvas')
 out.width=source.videoWidth||source.width
 out.height=source.videoHeight||source.height
 const ctx=out.getContext('2d')
 ctx.drawImage(source,0,0)
 const rect=$('frame').getBoundingClientRect()
 ctx.scale(out.width/rect.width,out.height/rect.height)
 for(const node of $('marks').querySelectorAll('.track,.track-label')){
   const box=node.getBoundingClientRect(),style=getComputedStyle(node)
   const x=box.left-rect.left,y=box.top-rect.top
   if(node.classList.contains('track')){
     ctx.lineWidth=parseFloat(style.borderTopWidth)
     ctx.strokeStyle=style.borderTopColor
     ctx.setLineDash(style.borderTopStyle==='dashed'?[5,4]:[])
     ctx.strokeRect(x,y,box.width,box.height)
   }else{
     ctx.fillStyle=style.backgroundColor
     ctx.fillRect(x,y,box.width,box.height)
     ctx.fillStyle=style.color
     ctx.font=style.fontWeight+' '+style.fontSize+' '+style.fontFamily
     ctx.textBaseline='middle'
     ctx.fillText(node.innerText,x+parseFloat(style.paddingLeft),y+box.height/2)
   }
 }
 const file=exportName(name,media.currentTime,'png')
 out.toBlob(blob=>{
   if(!blob)return
   const link=element('a')
   link.download=file;link.href=URL.createObjectURL(blob)
   link.click()
   setTimeout(()=>URL.revokeObjectURL(link.href),30000)
 },'image/png')
}

export function reviewPanel(icon,pulse,onEdit){
 let entry,video,notesMode=false,events,editing
 const dialog=$('noteDialog'),memo=$('memo'),list=$('moments'),jump=$('jump')
 const duration=()=>Number.isFinite(video.duration)?video.duration:entry.duration||0
 function sync(){
   if(!entry.values?.length)return
   const ratio=Math.min(1,video.currentTime/(duration()||1))
   $('head').style.left=100*ratio+'%'
   jump.value=video.currentTime
   $('pulseText').textContent=entry.values[Math.round(ratio*(entry.values.length-1))].toFixed(1)+'% changed'
 }
 function setupGraph(){
   const measured=!!entry.values?.length
   jump.hidden=$('head').hidden=!measured
   if(measured){
     pulse(entry.values)
     jump.max=duration()
     sync()
   }else pulse([])
   $('startTick').textContent=measured?'0:00':'Recent frames'
   $('endTick').textContent=measured?clock(duration()):'Now'
 }
 function seek(time){
   if(!video.readyState)return
   video.pause()
   $('seek').value=Math.max(0,Math.min(time,duration()-.001))
   $('seek').dispatchEvent(new Event('input'))
   sync()
 }
 jump.oninput=()=>seek(+jump.value)
 function edit(time){
   video.pause()
   editing=Math.round(time*10)/10
   const note=entry.notes.find(n=>n.time===editing)
   memo.value=note?.text||''
   $('noteTitle').textContent=(note?'Edit note':'Add note')+' · '+timecode(editing)
   $('deleteNote').hidden=!note
   $('keepNote').disabled=!memo.value.trim()
   dialog.returnValue=''
   dialog.showModal()
 }
 memo.oninput=()=>{$('keepNote').disabled=!memo.value.trim()}
 dialog.onclose=()=>{
   if(!['save','delete'].includes(dialog.returnValue))return
   entry.notes=putNote(entry.notes,editing,dialog.returnValue==='save'?memo.value:'')
   onEdit(entry)
   render(true)
 }
 $('snapshot').onclick=()=>snapshot(video,entry.name)
 $('addNote').onclick=()=>edit(video.currentTime)
 $('notes').onclick=()=>render(true)
 $('highlights').onclick=()=>render(false)
 function render(notes){
   notesMode=notes
   $('highlights').setAttribute('aria-pressed',!notes)
   $('notes').setAttribute('aria-pressed',notes)
   $('noteCount').textContent=entry.notes.length
   const points=notes?entry.notes:entry.values?highlights(entry):entry.peaks||[]
   list.replaceChildren()
   if(!points.length){
     const hint=notes?'Pause on a frame and choose + Note to mark it.':entry.values?'No motion peaks in this clip.':'Play the video to find motion highlights.'
     list.append(element('p',hint))
   }
   for(const [i,point] of points.entries()){
     const row=element('div'),go=element('button'),info=element('span')
     row.className='moment'
     go.onclick=()=>seek(point.time)
     if(!notes&&entry.sample){
       const preview=element('img')
       preview.src=entry.url.replace('.mp4','-moment'+i+'.jpg')
       preview.alt=''
       go.append(preview)
     }
     info.append(element('strong',timecode(point.time)),element('small',notes?point.text:point.value.toFixed(1)+'% changed'))
     go.append(info)
     row.append(go)
     if(notes){
       const change=element('button')
       icon(change,'edit');change.ariaLabel='Edit note at '+timecode(point.time)
       change.onclick=()=>edit(point.time)
       row.append(change)
     }else{
       const tag=element('i')
       icon(tag,'scan')
       go.title='View frame at '+timecode(point.time)
       go.append(tag)
     }
     list.append(row)
   }
 }
 function open(next,media){
   events?.abort()
   entry=next;video=media
   $('snapshot').hidden=!entry.video
   if(!entry.video)return
   events=new AbortController()
   const listen=(event,fn)=>media.addEventListener(event,fn,{signal:events.signal})
   entry.notes??=[]
   $('snapshot').disabled=$('addNote').disabled=true
   $('journal').hidden=!!entry.stream
   $('liveHint').hidden=!entry.stream
   setupGraph()
   if(!entry.stream)render(false)
   listen('loadedmetadata',()=>{setupGraph();if(!entry.stream)render(false)})
   listen('timeupdate',sync)
   for(const event of ['loadeddata','canplay','seeking','seeked','error']){
     listen(event,()=>{
       $('snapshot').disabled=$('addNote').disabled=!!media.error||media.seeking||media.readyState<2
     })
   }
 }
 function activity(values){
   if(entry.values?.length){
     if(jump.hidden){setupGraph();render(notesMode)}
     sync()
     return
   }
   pulse(values)
   if(entry.stream||!values.length||!duration())return
   // Only retain a bounded set of candidate peaks for unmeasured imports.
   const time=video.currentTime,value=values.at(-1)
   if(!value)return
   const next=peaks([...(entry.peaks||[]),{time,value}].sort((a,b)=>a.time-b.time),duration(),3,true)
   if(next.some((p,i)=>p!==entry.peaks?.[i])){
     entry.peaks=next
     if(!notesMode&&!list.contains(document.activeElement))render(false)
   }
 }
 return {open,activity,refresh(){if(entry.video&&!entry.stream)render(notesMode)}}
}
