import test from 'node:test'
import assert from 'node:assert/strict'
import {setupSync} from '../dist/cloud.js'

function harness(t){
 const nodes=new Map()
 const values=new Map()
 const byId=id=>{
   if(!nodes.has(id))nodes.set(id,{id,dataset:{},setAttribute(){},hidden:true})
   return nodes.get(id)
 }
 const existing={document:globalThis.document,fetch:globalThis.fetch,localStorage:globalThis.localStorage}
 t.after(()=>{Object.assign(globalThis,existing)})
 globalThis.document={getElementById:byId}
 globalThis.localStorage={
  setItem:(k,v)=>values.set(k,v),getItem:k=>values.get(k),removeItem:k=>values.delete(k)
 }
 const calls=[]
 let snapshot={reviews:{},revision:0}
 globalThis.fetch=async(url,init)=>{
   calls.push(init)
   if(init.method==='GET')return Response.json(snapshot)
   const body=JSON.parse(init.body)
   if(snapshot.revision!==body.revision)return Response.json({error:'conflict'},{status:409})
   // jsonb can change the order of properties.
   const reviews=Object.fromEntries(Object.entries(body.reviews).map(([k,v])=>[k,{notes:v.notes,starred:v.starred}]))
   snapshot={reviews,revision:snapshot.revision+1}
   return Response.json({revision:snapshot.revision})
 }
 return {byId,calls}
}
test('sync stays off without a service and until the user enables it',async t=>{
 const {byId,calls}=harness(t)
 const entry={name:'private.mp4',bytes:300,modified:42,starred:true,notes:[]}
 const items=new Map([[1,entry]])
 setupSync(items,()=>{},'').changed(entry)
 assert(byId('sync').hidden)
 const origin='https://example.onrender.com'
 const sync=setupSync(items,()=>{},origin)
 assert(!byId('sync').hidden)
 assert.equal(calls.length,0)
 await byId('syncStart').onclick()
 assert.equal(byId('syncText').textContent,'Synced')
 assert(!calls[1].body.includes('private.mp4'))
 entry.notes=[{time:4.5,text:'Check movement'}]
 sync.changed(entry)
 await new Promise(resolve=>setImmediate(resolve))
 assert.equal(calls.length,3)
 const copy={...entry,notes:[],starred:false}
 delete copy.cloudId
 await new Promise(resolve=>setupSync(new Map([[2,copy]]),resolve,origin))
 assert.deepEqual(copy.notes,entry.notes)
 assert(copy.starred)
 assert.equal(calls.length,4)
 byId('syncStop').onclick()
 const last=calls.length
 setupSync(items,()=>{},origin)
 assert.equal(calls.length,last)
})
