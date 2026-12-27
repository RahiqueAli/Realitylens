// Neon Functions adapter. Render uses server.js with the same routes and database.
import {handler} from './api.js'
import {repository} from './database.js'
const {REVIEW_DATABASE_URL,APP_ORIGIN}=process.env
if(!REVIEW_DATABASE_URL || !APP_ORIGIN)throw Error('Missing review configuration')
const route=handler(repository(REVIEW_DATABASE_URL),APP_ORIGIN)
export default {
  fetch(request){
    const url=new URL(request.url)
    return route({method:request.method,url:url.pathname+url.search,headers:Object.fromEntries(request.headers),body:request.body})
  }
}
