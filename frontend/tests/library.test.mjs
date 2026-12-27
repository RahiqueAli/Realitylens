import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import clips from '../dist/clips.js'
import {timeline,activity,clock} from '../dist/activity.mjs'
import {tracker,W,H} from '../dist/tracking.mjs'
test('all demo entries have MP4 media, measured motion and usable comparison frames',()=>{
 assert.equal(clips.length,6)
 for(const {url,duration,poster,time,values,rows} of clips){
   const media=fs.readFileSync(new URL('../dist/'+url,import.meta.url))
   assert.equal(media.toString('ascii',4,8),'ftyp')
   assert(fs.existsSync(new URL('../dist/'+poster,import.meta.url)))
   assert(time>=0&&time<duration&&rows.length)
   assert(Math.abs(values.length-duration*6)<1)
   assert(values.every(v=>v>=0&&v<=100))
   assert(new Set(values).size>6)
 }
})
test('measures percentage of changed pixels, ignoring faint noise',()=>{
 const before=new Uint8Array(16)
 const after=before.slice()
 after[0]=12;after[4]=250;after[8]=240
 assert.equal(activity(before,before),0)
 assert.equal(activity(before,after),50)
 assert.equal(activity(null,after),0)
})
test('seek graph stays finite on empty, still and active clips',()=>{
 assert.equal(timeline([]).path,'')
 assert.equal(timeline([0,0]).path,'M0,100 L1000,100')
 assert.equal(timeline([0,3,0]).index,1)
 assert.equal(clock(67.8),'1:07')
})
test('unclassified movement inside a stationary object is visible',()=>{
 const tr=tracker()
 const base=new Uint8Array(W*H).fill(50)
 const at=tr.push(base,0)
 tr.detect([{l:.1,r:.9,t:.1,b:.9,label:'tv',score:.91}],at)
 tr.push(base,.5)
 const scene=base.slice()
 for(let y=48;y<66;y++)scene.fill(227,y*W+55,y*W+75)
 tr.push(scene,.6)
 assert(tr.results().some(x=>x.label==='Motion'))
})
test('a track can travel more than twelve pixels between slow frames',()=>{
 const tr=tracker()
 function frame(x){
   const im=new Uint8Array(W*H).fill(40)
   for(let y=50;y<120;y++)for(let u=0;u<24;u++)im[y*W+x+u]=130+(u+y)%95
   return im
 }
 const start=tr.push(frame(80),0)
 tr.detect([{l:80/W,t:50/H,r:104/W,b:120/H,label:'person',score:.94}],start)
 tr.push(frame(106),.42)
 const person=tr.results().find(r=>r.label==='person')
 assert(Math.abs(person.box[0]*W-106)<3)
 assert.equal(person.motion,'Moving')
})
test('a moving foreground cannot shift stationary background edges',()=>{
 const frame=x=>{
   const pixels=new Uint8Array(W*H).fill(70)
   for(let y=1;y<H-1;y++){
     pixels.fill(165,y*W+37,y*W+42)
     if(y>90)pixels.fill(200,y*W+x,y*W+x+61)
   }
   return pixels
 }
 const tr=tracker()
 tr.push(frame(100),0)
 const {delta}=tr.push(frame(109),.25)
 assert.equal(delta.dx,0)
 assert(delta.regions.length>0)
 assert(delta.regions.every(r=>r.box[0]>.2))
})
test('edge shimmer is ignored while a small translating object stays visible',()=>{
 const tr=tracker()
 for(let i=0;i<2;i++){
   const im=new Uint8Array(W*H).fill(40)
   for(let y=15;y<130;y++){
     im.fill(210,y*W+60,y*W+73)
     im[y*W+60]=i?110:210
   }
   for(let y=90;y<97;y++)im.fill(145,y*W+145+4*i,y*W+152+4*i)
   tr.push(im,i/10)
 }
 const rows=tr.results()
 assert.equal(rows.length,1)
 assert(rows[0].box[0]>.4)
})
