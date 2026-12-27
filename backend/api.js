import {createHash} from 'node:crypto'
import {createServer} from 'node:http'

const limit = 256 * 1024
const object = x => x !== null && typeof x === 'object' && !Array.isArray(x)
const validRevision = x => Number.isInteger(x) && x >= 0 && x < 2147483647

export function validReviews(data) {
  if (!object(data) || Object.keys(data).length > 256) return false
  return Object.entries(data).every(([id, entry]) => {
    if (!/^[a-f0-9]{64}$/.test(id) || !object(entry) || Object.keys(entry).length !== 2 ||
        typeof entry.starred !== 'boolean' || !Array.isArray(entry.notes) || entry.notes.length > 500) return false
    return entry.notes.every((note, i) => object(note) && Object.keys(note).length === 2 &&
      Number.isFinite(note.time) && note.time >= 0 && note.time <= 604800 &&
      (!i || note.time > entry.notes[i - 1].time) && typeof note.text === 'string' &&
      note.text.length <= 160 && !!note.text.trim() && !note.text.includes('\0'))
  })
}

function limiter() {
  const clients = new Map()
  let until = 0
  return req => {
    if (Date.now() >= until) { clients.clear(); until = Date.now() + 60000 }
    const ip = req.headers['x-forwarded-for']?.split(',').at(-1).trim() || req.socket?.remoteAddress || 'anonymous'
    if (clients.size >= 5000 && !clients.has(ip)) return false
    clients.set(ip, (clients.get(ip) || 0) + 1)
    return clients.get(ip) <= 90
  }
}

export function handler(db, origin) {
  const accept = limiter()
  return async req => {
    const headers = new Headers({
      'Content-Type':'application/json',
      'Cache-Control':'private, no-store',
      'X-Content-Type-Options':'nosniff',
      Vary:'Origin'
    })
    const send = (status, data) => new Response(JSON.stringify(data), {status,headers})
    if (req.method === 'GET' && req.url === '/healthz') return send(200, {ok:true})
    if (req.headers.origin && req.headers.origin !== origin) return send(403,{error:'origin'})
    headers.set('Access-Control-Allow-Origin',origin)
    if (!accept(req)) return send(429,{error:'rate_limit'})
    try {
      if (req.method === 'GET' && req.url === '/readyz') {
        await db.ready()
        return send(200,{database:'ready'})
      }
      if (req.url !== '/v1/reviews') return send(404,{error:'route'})
      if (req.method === 'OPTIONS') {
        headers.set('Access-Control-Allow-Headers','Authorization, Content-Type')
        headers.set('Access-Control-Allow-Methods','GET, PUT, DELETE, OPTIONS')
        headers.set('Access-Control-Max-Age','600')
        return send(204)
      }
      const token = /^Bearer ([0-9a-f]{64})$/.exec(req.headers.authorization || '')?.[1]
      if (!token) return send(401,{error:'access_key_required'})
      const hash = createHash('sha256').update(token).digest('hex')
      if (req.method === 'GET') return send(200,await db.read(hash))
      if (!['PUT','DELETE'].includes(req.method)) return send(405,{error:'method'})
      if (req.headers['content-type']?.split(';')[0] !== 'application/json') return send(415,{error:'json_required'})
      if (Number(req.headers['content-length']) > limit) return send(413,{error:'too_large'})
      let size = 0
      const chunks = []
      for await (const part of req.body || []) {
        size += part.length
        if (size > limit) return send(413,{error:'too_large'})
        chunks.push(part)
      }
      let data
      try { data = JSON.parse(Buffer.concat(chunks).toString()) }
      catch { return send(400,{error:'invalid_json'}) }
      if (!object(data) || !validRevision(data.revision)) return send(400,{error:'revision'})
      const {revision,reviews} = data
      if (req.method === 'DELETE') {
        if (Object.keys(data).length !== 1) return send(400,{error:'invalid_delete'})
        if (!await db.remove(hash,revision)) return send(409,{error:'conflict'})
        return send(204)
      }
      if (Object.keys(data).length !== 2 || !validReviews(reviews)) return send(400,{error:'invalid_reviews'})
      const result = await db.save(hash,revision,reviews)
      return result ? send(200,result) : send(409,{error:'conflict'})
    } catch {
      // Never log database URLs, tokens or review contents.
      return send(503,{error:'temporarily_unavailable'})
    }

  }
}

export function server(db, origin) {
  const route=handler(db,origin)
  return createServer({requestTimeout:15000,headersTimeout:10000}, async (req,res)=>{
    try{
      const result=await route({method:req.method,url:req.url,headers:req.headers,socket:req.socket,body:req})
      res.writeHead(result.status,Object.fromEntries(result.headers))
      res.end(await result.text())
    }catch{
      res.writeHead(503).end()
    }
  })
}
