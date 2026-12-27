import test from 'node:test'
import assert from 'node:assert/strict'
import {startSession} from '../dist/session.mjs'
const s=startSession()
const photo={id:s.add(new File(['a'],'road.jpg',{type:'image/jpeg'}))}
const frame={id:s.add(new File(['b'],'road.mp4',{type:'video/mp4'})),seconds:2}
const bike={label:'bike',score:.9,box:[0,0,.6,1]}
test('missing and empty results differ',()=>{
 assert.equal(s.inspect(photo),null)
 s.record(photo.id,[])
 assert.deepEqual(s.inspect(photo),[])
 assert.throws(()=>s.compare(photo,frame))
})
test('comparison and filtering apply across media',()=>{
 s.record(photo.id,[bike])
 s.record(frame.id,[bike,{...bike,score:.5}],2)
 assert.deepEqual(s.compare(photo,frame),[{label:'bike',left:1,right:2,change:1}])
 assert.equal(s.compare(photo,frame,.6)[0].change,0)
 assert.equal(s.inspect({id:frame.id}),null)
 assert.equal(s.list('BIKE').length,2)
})
test('invalid input and clearing',()=>{
 assert.throws(()=>s.record(photo.id,[{...bike,score:2}]))
 assert.throws(()=>s.record(photo.id,[bike],1))
 assert.throws(()=>s.add(new Blob()))
 s.clear()
 assert.equal(s.list().length,0)
 assert.throws(()=>s.inspect(frame))
})
