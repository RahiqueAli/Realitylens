import test from 'node:test'
import assert from 'node:assert/strict'
import {hex,identity,mergeReview,reviewClient} from '../dist/sync.mjs'

const token=()=>hex(crypto.getRandomValues(new Uint8Array(32)))
test('file identity is stable on reimport, private per browser, and opaque',async()=>{
 const key=token(),file={name:'private.mp4',bytes:1234,modified:17000,url:'blob://example'}
 const id=await identity(key,file)
 assert.match(id,/^[0-9a-f]{64}$/)
 assert.equal(id,await identity(key,{...file,url:'blob://different'}))
 assert.notEqual(id,await identity(key,{...file,modified:17001}))
 assert.notEqual(id,await identity(token(),file))
})
test('merge is chronological and preserves a local edit at the same timestamp',()=>{
 const local={starred:false,notes:[{time:3,text:'mine'}]}
 const saved={starred:true,notes:[{time:1,text:'first'},{time:3,text:'previous'}]}
 assert.deepEqual(mergeReview(local,saved),{starred:true,notes:[{time:1,text:'first'},{time:3,text:'mine'}]})
})
test('request uses HTTPS, omits cookies and keeps secrets out of the URL',async()=>{
 const key=token(),origin='https://example.onrender.com'
 assert.throws(()=>reviewClient('http://example.com',key))
 assert.throws(()=>reviewClient(origin+'/path',key))
 const calls=[]
 const client=reviewClient(origin,key,async(url,options)=>{
   assert.equal(url,origin+'/v1/reviews')
   assert.equal(options.headers.Authorization,'Bearer '+key)
   assert.equal(options.redirect,'error')
   assert.equal(options.credentials,'omit')
   calls.push(options.method)
   if(options.method==='GET')return Response.json({reviews:{},revision:0})
   if(options.method==='DELETE')return new Response(null,{status:204})
   return Response.json({error:'conflict'},{status:409})
 })
 assert.equal((await client.read()).revision,0)
 await assert.rejects(client.save(1,{}),/409/)
 await client.remove(2)
 assert.deepEqual(calls,['GET','PUT','DELETE'])
})
