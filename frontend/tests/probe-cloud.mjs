import {reviewClient,hex} from '../dist/sync.mjs'
import assert from 'node:assert/strict'
const base=process.argv[2]
const origin='https://realitylens-pocket-61bc.botanicalstoat1024.chatgpt.site'
const token=()=>hex(crypto.getRandomValues(new Uint8Array(32)))
const url=base+'/v1/reviews'
const probe=async path=>{
 const res=await fetch(base+path)
 console.log(path,res.status,res.headers.get('content-type'))
 if(!res.ok)throw Error('Endpoint failed')
}
await probe('/healthz')
await probe('/readyz')
const options=await fetch(url,{method:'OPTIONS',headers:{Origin:origin,'Access-Control-Request-Method':'PUT','Access-Control-Request-Headers':'content-type,authorization'}})
console.log('Preflight',options.status,options.headers.get('access-control-allow-origin'))
assert.equal(options.headers.get('access-control-allow-origin'),origin)
assert.equal((await fetch(url,{headers:{Origin:'https://foreign.invalid'}})).status,403)
const transport=async (url,init)=>{
 const res=await fetch(url,{...init,headers:{...init.headers,Origin:origin}})
 if(res.headers.get('access-control-allow-origin')!==origin)throw Error('Missing origin '+res.status)
 return res
}
const a=reviewClient(base,token(),transport),b=reviewClient(base,token(),transport)
const test={[token()]:{starred:true,notes:[{time:3.4,text:'Temporary integration test'}]}}
assert.equal((await a.read()).revision,0)
const {revision}=await a.save(0,test)
try{
 assert.deepEqual((await a.read()).reviews,test)
 assert.deepEqual((await b.read()).reviews,{})
 await assert.rejects(a.save(0,{}),/409/)
 console.log('Saved, restored, isolated and rejected stale change')
}finally{
 await a.remove(revision)
}
assert.equal((await a.read()).revision,0)
console.log('Test record removed')
