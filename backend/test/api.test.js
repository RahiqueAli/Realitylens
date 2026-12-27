import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {server,validReviews} from '../api.js'
import {repository} from '../database.js'

const origin='https://realitylens-pocket-61bc.botanicalstoat1024.chatgpt.site'
function memory(){
 const data = new Map()
 return {
   ready(){},
   read(key){return data.get(key)||{revision:0,reviews:{}}},
   save(key,revision,reviews){
     if(this.read(key).revision!==revision)return null
     data.set(key,{revision:revision+1,reviews})
     return {revision:revision+1}
   },
   remove(key,revision){return this.read(key).revision===revision && data.delete(key)}
 }
}
const token=()=>randomBytes(32).toString('hex')
const sample={[token()]:{starred:true,notes:[{time:2.7,text:"Frame 27"}]}}

test('only stars and valid, ordered notes can be uploaded',()=>{
 assert(validReviews(sample))
 for(const value of [null,'x',[],{name:'x'}, {[token()]:{starred:true,notes:[],filename:'x'}},
  {[token()]:{starred:true,notes:[{time:1,text:'a'},{time:0,text:'b'}]}},
  {[token()]:{starred:true,notes:[{time:0,text:' '.repeat(20)}]}}])assert(!validReviews(value))
})

async function setup(t,db){
 const app=server(db,origin)
 await new Promise((ok,fail)=>app.once('error',fail).listen(0,'127.0.0.1',ok))
 t.after(()=>app.close())
 const base='http://127.0.0.1:'+app.address().port
 return (method='GET',key='',data,site=origin,path='/v1/reviews')=>fetch(base+path,{
   method,headers:{origin:site,authorization:'Bearer '+key,'content-type':'application/json'},
   body:JSON.stringify(data)
 })
}
test('blocks foreign origins, invalid keys and unexpected payloads',async t=>{
 const api=await setup(t,memory())
 const key=token()
 assert.equal((await api('OPTIONS')).headers.get('access-control-allow-origin'),origin)
 assert.equal((await api('GET',key,undefined,'https://other.example')).status,403)
 assert.equal((await api()).status,401)
 assert.equal((await api('PUT',key,{revision:0,reviews:sample,video:'x'})).status,400)
 assert.equal((await api('PUT',key,{revision:0,reviews:'a'.repeat(270000)})).status,413)
})
test('database errors do not leak credentials',async t=>{
 const api=await setup(t,{read(){throw new Error('hidden connection string')}})
 const res=await api('GET',token())
 assert.equal(res.status,503)
 assert.deepEqual(await res.json(),{error:'temporarily_unavailable'})
})
async function roundtrip(t,db){
 const api=await setup(t,db)
 const key=token(),second=token()
 assert.equal((await api('GET','',undefined,origin,'/readyz')).status,200)
 assert.equal((await api('PUT',key,{revision:0,reviews:sample})).status,200)
 assert.deepEqual(await (await api('GET',key)).json(),{revision:1,reviews:sample})
 assert.deepEqual(await (await api('GET',second)).json(),{revision:0,reviews:{}})
 assert.equal((await api('PUT',key,{revision:0,reviews:{}})).status,409)
 assert.equal((await api('PUT',key,{revision:1,reviews:{}})).status,200)
 assert.equal((await api('DELETE',key,{revision:1})).status,409)
 assert.equal((await api('DELETE',key,{revision:2})).status,204)
 assert.equal((await (await api('GET',key)).json()).revision,0)
}
test('private review round trip, stale edit protection and removal',t=>roundtrip(t,memory()))
if(process.env.REVIEW_TEST_URL)test('Neon integration',t=>roundtrip(t,repository(process.env.REVIEW_TEST_URL)))

test('schema migration and actual PostgreSQL storage',async t=>{
 const {PGlite}=await import('@electric-sql/pglite')
 const {postgresRepository}=await import('../database.js')
 const {readFile}=await import('node:fs/promises')
 const pg=new PGlite()
 t.after(()=>pg.close())
 const migration=await readFile(new URL('../001_reviews.sql',import.meta.url),'utf8')
 await pg.exec(migration)
 await pg.exec(migration)
 const sql=async (parts,...values)=>{
   const statement=parts.reduce((s,part,i)=>s+(i?'$'+i:'')+part,'')
   return (await pg.query(statement,values)).rows
 }
 await roundtrip(t,postgresRepository(sql))
 assert.equal((await pg.query('select * from review_spaces')).rows.length,0)
})
