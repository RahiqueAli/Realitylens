import {apiOrigin} from './cloud-config.js'
import {hex,identity,mergeReview,reviewClient} from './sync.mjs'

export function setupSync(items,refresh,origin=apiOrigin){
 const $=id=>document.getElementById(id)
 const button=$('sync'),dialog=$('syncDialog'),start=$('syncStart'),erase=$('syncErase'),stop=$('syncStop')
 const tokenName='rl.cloud.key',enabledName='rl.cloud.enabled'
 let key,client,remote={},revision=0,connected=false,busy=false,dirty=false,failed=false
 if(!origin)return {added(){},changed(){}}
 button.hidden=false
 function state(label,description){
   $('syncText').textContent=label
   $('syncDetails').textContent=description
   button.setAttribute('aria-label',label==='Cloud sync'?label:'Cloud sync · '+label)
   button.title='Cloud sync · '+label
   button.dataset.state=failed?'error':busy?'busy':connected?'ok':'off'
   start.hidden=connected&&!failed
   start.textContent=failed?'Retry':'Enable sync'
   stop.hidden=!connected&&!failed
   erase.hidden=!connected||!revision
   start.disabled=erase.disabled=stop.disabled=busy
   $('syncNotice').textContent=connected?'Notes sync to this browser’s cloud space. Check sync status before closing.':'Unsynced notes clear on reload. Export JSON to keep a copy.'
 }
 function idle(){
   state('Cloud sync','Sync is off. Notes stay in this tab until reload.')
 }
 function error(e){
   busy=false;failed=true
   const reason=e.message==='409'?'A different tab saved a newer version. Export local notes before reloading.':
     ['400','413'].includes(e.message)?'The review is too large or invalid. Remove some notes and retry.':
     'Could not connect. Keep this tab open and retry, or export your notes.'
   state('Sync failed',reason)
   start.hidden=e.message==='409'
 }
 function sameReview(a,b){
   return !!a?.starred===!!b.starred && (a?.notes.length||0)===b.notes.length &&
     b.notes.every((n,i)=>n.time===a.notes[i].time&&n.text===a.notes[i].text)
 }
 function apply(entry,value){
   entry.notes=value.notes
   entry.starred=value.starred
   if(entry.sample)try{localStorage.setItem('rl.star.'+entry.url,value.starred?'1':'0')}catch{}
 }
 function changed(entry){
   if(!connected||!entry.cloudId)return
   const id=entry.cloudId
   const next={starred:!!entry.starred,notes:entry.notes||[]}
   if(sameReview(remote[id],next))return
   if(next.notes.length||next.starred)remote[id]=next
   else delete remote[id]
   dirty=true
   if(!busy&&!failed)flush()
 }
 async function flush(){
   busy=true
   state('Saving…','Keep this tab open until your reviews are saved.')
   try{
     do {
       dirty=false
       revision=(await client.save(revision,remote)).revision
     }while(dirty)
     busy=false
     state('Synced','Notes and stars are up to date in this browser.')
   }catch(e){dirty=true;error(e)}
 }
 async function added(entry){
   if(!key)return
   const current=key
   const id=await identity(current,entry)
   if(current!==key)return
   entry.cloudId=id
   if(connected){
     const saved=remote[id]
     if(saved){apply(entry,mergeReview(entry,saved));refresh()}
     if(entry.notes?.length||entry.starred)changed(entry)
   }
 }
 async function connect(){
   if(busy)return
   failed=false
   if(connected&&dirty)return flush()
   busy=true
   state('Connecting…','Opening your private review space. The server may take a minute to wake up.')
   try{
     key=localStorage.getItem(tokenName)||hex(crypto.getRandomValues(new Uint8Array(32)))
     localStorage.setItem(tokenName,key)
     localStorage.setItem(enabledName,'1')
     client=reviewClient(origin,key)
     const data=await client.read()
     remote=data.reviews;revision=data.revision
     let merged=false
     await Promise.all([...items.values()].map(added))
     for(const entry of items.values()){
       if(!entry.cloudId)continue
       const id=entry.cloudId,existing=remote[id]
       const value=mergeReview(entry,existing)
       if(!sameReview(existing,value)){remote[id]=value;merged=true}
       if(existing)apply(entry,value)
     }
     connected=true;busy=false
     refresh()
     if(merged)return flush()
     state('Synced','Notes and stars are up to date in this browser.')
   }catch(e){error(e)}
 }
 function disconnect(){
   try{localStorage.removeItem(enabledName)}catch{}
   connected=busy=failed=dirty=false
   key=client=null;revision=0;remote={}
   idle()
 }
 button.onclick=()=>dialog.showModal()
 start.onclick=connect
 stop.onclick=disconnect
 erase.onclick=async()=>{
   if(!confirm('Delete all cloud notes and stars saved by this browser? Local copies in this tab will remain.'))return
   busy=true
   state('Removing…','Deleting your cloud copy.')
   try{
     await client.remove(revision)
     disconnect();localStorage.removeItem(tokenName)
   }catch(e){error(e)}
 }
 idle()
 try{if(localStorage.getItem(enabledName)==='1')connect()}catch{}
 return {added,changed}
}
