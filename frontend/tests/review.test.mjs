import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import clips from '../dist/clips.js'
import {peaks,highlights,putNote,exportName,timecode} from '../dist/review.mjs'

test('separate motion clusters, prefer the strongest and keep time order',()=>{
 const points=[0,4,2,8,0,3,0,9,0,2,0].map((value,time)=>({time,value}))
 assert.deepEqual(peaks(points,10),[points[1],points[3],points[7]])
 assert.deepEqual(peaks([{time:1,value:3},{time:1.1,value:5},{time:9,value:1}],12,3,true).map(p=>p.time),[1.1,9])
})
test('blank charts give no highlights and the last peak is inside the clip',()=>{
 assert.deepEqual(highlights({values:[0,0],duration:10}),[])
 assert.deepEqual(highlights({duration:10}),[])
 assert.deepEqual(highlights({values:[1,2,5],duration:10}),[{time:9.9,value:5}])
 assert.equal(highlights({values:[1],duration:.05})[0].time,0)
})
test('every shipped highlight resolves to a JPEG preview and time within the same clip',()=>{
 for(const clip of clips){
   const moments=highlights(clip)
   assert(moments.length>=2&&moments.length<=3)
   moments.forEach(({time},i)=>{
     assert(time>=0&&time<clip.duration)
     assert.equal(timecode(time),timecode(Number(time.toFixed(2))))
     const preview=fs.readFileSync(new URL('../dist/'+clip.url.replace('.mp4','-moment'+i+'.jpg'),import.meta.url))
     assert.equal(preview.readUInt16BE(),0xffd8)
     assert.equal(preview.readUInt16BE(preview.length-2),0xffd9)
   })
 }
})
test('notes can be edited and removed at tenth-second precision without changing other notes',()=>{
 const initial=putNote([],14.08,' test ')
 const before=putNote(initial,2.2,'Earlier')
 assert.deepEqual(putNote(before,14.12,'edited'),[{time:2.2,text:'Earlier'},{time:14.1,text:'edited'}])
 assert.deepEqual(putNote(before,2.2,' '),initial)
 assert.equal(putNote([],0,'x'.repeat(190))[0].text.length,160)
})
test('timestamps wrap to the next minute, filenames omit path separators',()=>{
 assert.equal(timecode(59.99),'1:00.0')
 assert.equal(exportName('camera/a:1.mp4',61.25,'png'),'camera_a_1-1m01.3s.png')
})
