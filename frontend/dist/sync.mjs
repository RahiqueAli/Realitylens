export const hex = bytes => Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('')

export async function identity(key,entry){
 // Never send file names, paths, frames, or media bytes.
 const label=entry.sample ? ['sample',entry.url] : ['import',entry.name,entry.bytes,entry.modified]
 const data=new TextEncoder().encode(JSON.stringify([key,...label]))
 return hex(new Uint8Array(await crypto.subtle.digest('SHA-256',data)))
}

export function mergeReview(local,remote){
 const notes=new Map((remote?.notes||[]).map(n=>[n.time,n]))
 for(const note of local.notes||[])notes.set(note.time,note)
 return {starred:!!(remote?.starred||local.starred),notes:[...notes.values()].sort((a,b)=>a.time-b.time)}
}

export function reviewClient(origin,key,transport=fetch){
 if(!/^https:\/\/[a-z0-9.-]+$/.test(origin)||!/^[0-9a-f]{64}$/.test(key))throw Error('Invalid sync configuration')
 async function send(method,body){
   const response=await transport(origin+'/v1/reviews',{
     method,redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',
     signal:AbortSignal.timeout(90000),
     headers:{Authorization:'Bearer '+key,...(body?{'Content-Type':'application/json'}:{})},
     body:body?JSON.stringify(body):undefined
   })
   if(!response.ok)throw Error(String(response.status))
   if(response.status!==204)return response.json()
 }
 return {read:()=>send('GET'), save:(revision,reviews)=>send('PUT',{revision,reviews}),
         remove:revision=>send('DELETE',{revision})}
}
