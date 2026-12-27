// Accept a connection string through stdin only. Never echo it, even on failure.
import {neon} from '@neondatabase/serverless'
import {spawnSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
console.log('Ready')
const url=readFileSync(0,'utf8').trim()
try{
 const sql=neon(url)
 const [info]=await sql`select current_database() as database`
 if(info.database!=='realitylens')throw Error()
 console.log('Connected to the RealityLens database')
 if(process.argv[2]==='test'){
   const p=spawnSync(process.execPath,['--use-env-proxy','--test','--test-isolation=none','--test-name-pattern=Neon integration'],{env:{...process.env,REVIEW_TEST_URL:url},timeout:90000})
   if(p.status!==0) throw Error()
   console.log('HTTP integration passed')
 }
}catch(e){
 console.error('Database check failed',e.code||e.cause?.code||e.name)
 process.exitCode=1
}
