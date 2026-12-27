import {W,H,changes} from './motion.mjs'
export {W,H,luminance} from './motion.mjs'
const clamp=x=>Math.min(1,Math.max(0,x))
function displacement(a,b,[l,t,r,d],dt){
 const x0=Math.round((.82*l+.18*r)*W),x1=Math.round((.18*l+.82*r)*W)
 const y0=Math.round((.84*t+.16*d)*H),y1=Math.round((.16*t+.84*d)*H)
 const sx=Math.max(1,Math.floor((x1-x0)/11)),sy=Math.max(1,Math.floor((y1-y0)/13))
 let best=Infinity,dx=0,dy=0
 function search(u,v){
   if(x0+u<0||x1+u>W||y0+v<0||y1+v>H)return
   let sum=0,n=0
   for(let y=y0;y<y1;y+=sy){
     for(let x=x0;x<x1;x+=sx){
       const i=y*W+x
       const j=i+u+v*W
       sum+=Math.abs(a[i]-b[j])
       if(a.chroma&&b.chroma)sum+=.65*Math.abs(a.chroma[i]-b.chroma[j])
       n++
     }
   }
   const cost=sum/n+Math.max(.08,Math.min(.32,.04/dt))*(Math.abs(u)+Math.abs(v))
   if(cost<best){best=cost;dx=u;dy=v}
 }
 search(0,0)
 if(best>2){
   // Cover the distance traveled when frames are skipped on slow devices.
   const reach=Math.min(40,Math.max(12,Math.ceil(dt*80)))
   const step=reach>20?4:2
   const rx=Math.ceil(reach/step)*step,ry=Math.ceil(reach*.65/step)*step
   for(let y=-ry;y<=ry;y+=step)for(let x=-rx;x<=rx;x+=step)search(x,y)
   const ox=dx,oy=dy
   for(let y=oy-step/2;y<=oy+step/2;y++)for(let x=ox-step/2;x<=ox+step/2;x++)search(x,y)
 }
 return best>(dt>.2?70:42)?[0,0]:[dx,dy]
}
function area([l,t,r,b]){return (r-l)*(b-t)}
function common(a,b){
 return Math.max(0,Math.min(a[2],b[2])-Math.max(a[0],b[0]))*
        Math.max(0,Math.min(a[3],b[3])-Math.max(a[1],b[1]))
}
function overlap(a,b){
 const i=common(a,b)
 return i/(area(a)+area(b)-i||1)
}
function covers(a,b){
 const [l,t,r,d]=a,w=(r-l)*.26,h=(d-t)*.2
 const intersection=common([l-w,t-h,r+w,d+h],b)
 return intersection>.36*area(b)||common(a,b)>.58*area(a)
}
function shift(track,a,b){
 const {dx,dy,regions}=b.delta
 const [l,t,r,d]=track.box
 const [u,v]=displacement(a.gray,b.gray,track.box,b.time-a.time)
 const x=clamp(l+u/W),y=clamp(t+v/H)
 track.box=[x,y,clamp(r+u/W),clamp(d+v/H)]
 const moved=regions.some(q=>common(track.box,q.box)>Math.min(area(track.box)*.07,area(q.box)*.3))
 track.history.push({time:b.time,x:u-dx,y:v-dy,moved})
 while(track.history[0]?.time<b.time-.48)track.history.shift()
 let tx=0,ty=0,active=0
 for(const h of track.history){tx+=h.x;ty+=h.y;active+=Number(h.moved)}
 if((active&&Math.hypot(tx,ty)>=2)||(active>=3&&track.label==='person'&&Math.hypot(tx,ty)>=1))track.movingUntil=b.time+.24
 track.motion=track.movingUntil>b.time?'Moving':b.time-track.start>.32?'Still':'Checking'
}
function duplicate(row,other){
 if(row.label!==other.label)return false
 const a=row.box,b=other.box
 return overlap(a,b)>.56||(common(a,b)>.85*Math.min(area(a),area(b))&&
   Math.abs(a[0]+a[2]-b[0]-b[2])<.55*Math.max(a[2]-a[0],b[2]-b[0]))
}
export function tracker(){
 let frames=[],tracks=[],regions=[],lastCut=-1
 function results(){
   const named=tracks.map(({label,box,score,motion})=>({label,box,score,motion}))
   for(const q of regions){
     // A moving hand or tool can be inside a much larger stationary box.
     if(named.some(row=>covers(row.box,q.box)&&(row.motion==='Moving'||row.motion==='Checking'||area(q.box)>.6*area(row.box))))continue
     named.push({label:'Motion',motion:'Moving',box:q.box,score:null})
   }
   return named
 }
 return {
  push(gray,time){
    const prev=frames.at(-1),next={gray,time,focus:null}
    if(prev&&time>prev.time){
      const delta=next.delta=changes(prev.gray,gray)
      if(delta.cut){
        frames=[];tracks=[];regions=[];lastCut=time
      }else{
        for(const track of tracks)shift(track,prev,next)
        tracks=tracks.filter(row=>area(row.box)>0)
        const fresh=delta.regions.map(q=>({...q,time}))
        // Keep brief gaps between decoded frames from flickering.
        regions=fresh.length?fresh:regions.filter(old=>time-old.time<.10)
      }
    }
    // A cut invalidates pending detections from the previous scene.
    frames.push(next)
    if(frames.length>90)frames.shift()
    return next
  },
  detect(rows,at,crop=false){
    const i=frames.indexOf(at)
    if(i<0||at.time<lastCut)return false
    const now=frames.at(-1).time,remaining=tracks.slice(),updated=[]
    for(const {label,score,l,t,r,b} of rows){
      const row={label,score,box:[l,t,r,b],motion:'Checking',history:[],start:at.time,seen:at.time,movingUntil:0}
      for(let k=i+1;k<frames.length;k++)shift(row,frames[k-1],frames[k])
      if(area(row.box)<=0||updated.some(m=>duplicate(row,m)))continue
      let match=-1,best=.18
      remaining.forEach((old,j)=>{
        if(old.label!==label)return
        const sim=overlap(old.box,row.box)
        // Re-associate fast narrow objects when their boxes no longer overlap.
        const a=old.box,b=row.box
        const relative=Math.hypot((a[0]+a[2]-b[0]-b[2])/(a[2]-a[0]+b[2]-b[0]),(a[1]+a[3]-b[1]-b[3])/(a[3]-a[1]+b[3]-b[1]))
        const affinity=Math.max(sim,relative<.94&&area(b)/area(a)>.38&&area(a)/area(b)>.38 ? .27-relative*.09:0)
        if(affinity>best){best=affinity;match=j}
      })
      if(match>=0){
        const old=remaining.splice(match,1)[0]
        row.history=old.history;row.start=old.start;row.motion=old.motion;row.movingUntil=old.movingUntil
        const drift=Math.hypot((old.box[0]+old.box[2]-row.box[0]-row.box[2])*W/2,
          (old.box[1]+old.box[3]-row.box[1]-row.box[3])*H/2)
        if(drift>Math.max(4,(row.box[2]-row.box[0])*W*.12)&&row.history.some(h=>h.moved)){
          row.motion='Moving';row.movingUntil=now+.22
        }
      }else{
        // Weak detections can maintain an existing person without
        // independently creating boxes on the background.
        if(score<(label==='person' ? .18 : .42))continue
      }
      updated.push(row)
    }
    for(const old of remaining){
      if(!crop&&(at.time-old.seen>.72||old.missed||old.box[2]>.99||old.box[0]<.01))continue
      if(updated.some(row=>duplicate(row,old)))continue
      if(!crop)old.missed=true
      updated.push(old)
    }
    tracks=updated
    return true
  },
  results,
  // Prioritize unclassified motion and weak people for a closer second pass.
  focus(){
    const weak=tracks.find(q=>q.label==='person'&&q.score<.45)
    const region=regions.find(q=>area(q.box)<.09&&!tracks.some(t=>covers(t.box,q.box)))
    return (region||weak)?.box
  }
 }
}
