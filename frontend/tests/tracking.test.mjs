import test from 'node:test'
import assert from 'node:assert/strict'
import {tracker,W,H} from '../dist/tracking.mjs'
import {zoomWindow,restore} from '../dist/zoom.mjs'
import {changes} from '../dist/motion.mjs'
const scene=(n,offset=0,exposure=0)=>Uint8Array.from({length:W*H},(_,i)=>{
 const x=i%W-offset,y=Math.floor(i/W)
 if(Math.hypot(x-80-n,y-100)<9)return 221+exposure
 if(Math.abs(x-205+n)<8&&Math.abs(y-50)<11)return 240+exposure
 return 55+exposure+Math.floor((1+Math.sin(x*.32+y*.08))*38)
})
test('unclassified moving objects without a detector',()=>{
 const tr=tracker()
 for(let i=0;i<6;i++)tr.push(scene(3*i),i*.1)
 const rows=tr.results()
 assert.equal(rows.length,2)
 assert(rows.every(e=>e.label==='Motion'&&e.score===null))
 for(let i=6;i<12;i++)tr.push(scene(15),i*.1)
 assert.equal(tr.results().length,0)
})
test('compensates camera shift, exposure and static frames',()=>{
 for(const x of [0,2,-4,5]){
   const result=changes(scene(0),scene(0,x,9))
   assert.equal(result.regions.length,0)
   assert.equal(result.dx,x)
 }
})
test('drops stale boxes after a scene cut',()=>{
 const tr=tracker()
 const old=tr.push(scene(0),0)
 const at=tr.push(Uint8Array.from({length:W*H},(_,i)=>i%256),.1)
 assert(at.delta.cut);assert.equal(tr.detect([],old),false)
})
const person=(l,score=.8)=>({label:'person',l,r:l+.05,t:.4,b:.6,score})
test('keeps two similar neighbors, suppresses duplicates and recovers weak people',()=>{
 const tr=tracker()
 tr.detect([person(.2),person(.201),person(.23,.3)],tr.push(scene(0),0))
 assert.equal(tr.results().length,2)
 tr.detect([person(.2,.13)],tr.push(scene(0),.2))
 assert.equal(tr.results().length,2)
 tr.detect([],tr.push(scene(0),.4))
 assert.equal(tr.results().length,1)
 tr.detect([],tr.push(scene(0),.6))
 assert.equal(tr.results().length,0)
})
test('closer scans preserve full frame and reject cut-off crops',()=>{
 const roi=zoomWindow(1280,720,[.5,.5,.55,.6])
 const people=restore([person(0),person(.5)],roi,1280,720)
 assert.equal(people.length,1)
 assert(Math.abs(people[0].l-.525)<.002)
 const tr=tracker()
 tr.detect([person(.25)],tr.push(scene(0),0))
 tr.detect(people,tr.push(scene(0),.1),true)
 assert.equal(tr.results().length,2)
})
test('static objects are still, and moving objects update while inference is pending',()=>{
 const tr=tracker()
 tr.detect([{...person(.22),t:.47,b:.58}],tr.push(scene(0),0))
 for(let i=1;i<6;i++)tr.push(scene(0),i/10)
 assert.equal(tr.results()[0].motion,'Still')
 for(let i=6;i<10;i++)tr.push(scene(3*(i-5)),i/10)
 assert.equal(tr.results()[0].motion,'Moving')
})
import {luminance} from '../dist/motion.mjs'
import fs from 'node:fs'
test('movement between colors of equal brightness',()=>{
 const rgb=new Uint8Array(W*H*4)
 for(let i=0;i<W*H;i++)rgb[i*4]=240
 const before=luminance(rgb)
 for(let y=80;y<90;y++)for(let x=40;x<52;x++){
  const k=(y*W+x)*4;rgb[k]=0;rgb[k+2]=240
 }
 assert.equal(changes(before,luminance(rgb)).regions.length,1)
})
test('video parser passes weak people for matching and supports crowds over 20',()=>{
 const predict=new Function(fs.readFileSync(new URL('../dist/detector.js',import.meta.url),'utf8')+';return predictions')()
 const n=30,data=new Float32Array(n*84)
 for(let i=0;i<n;i++){data[i]=12+20*i;data[n+i]=80;data[2*n+i]=12;data[3*n+i]=60;data[4*n+i]=i===0?.2:.8}
 const input=[{data,dims:[1,84,n]},640,640,0,0,640,640]
 const rows=predict(...input,true)
 assert.equal(rows.length,n);assert.equal(rows.at(-1).label,'person')
 assert.equal(predict(...input).length,20)
})
test('fast objects leave no ghost boxes over their former locations',()=>{
 const tr=tracker()
 for(const [i,x] of [40,90,148,156,165].entries()){
   const frame=new Uint8Array(W*H).fill(36)
   for(let y=25;y<48;y++)frame.fill(190,y*W+x,y*W+x+24)
   for(let y=135;y<152;y++)frame.fill(184,y*W+270-x,y*W+302-x)
   for(let y=80;y<103;y++)frame.fill(195,y*W+149,y*W+172)
   tr.push(frame,i*.1)
   if(!i)continue
   const rows=tr.results()
   assert.equal(rows.length,2)
   for(const [cx,cy] of [[x+12,37],[286-x,144]]){
     assert(rows.some(({box:[l,t,r,b]})=>l*W<=cx&&cx<=r*W&&t*H<=cy&&cy<=b*H))
   }
 }
})
