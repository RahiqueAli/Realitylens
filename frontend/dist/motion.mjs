// Motion is independent of the detector vocabulary. Work on a small image
// and compensate for camera translation and overall exposure changes first.
export const W=320,H=192
export function luminance(rgba){
 const gray=new Uint8Array(W*H)
 // Include a chroma cue for objects with similar brightness to the background.
 const color=gray.chroma=new Uint8Array(W*H)
 for(let i=0;i<gray.length;i++){
   gray[i]=(rgba[4*i]+2*rgba[4*i+1]+rgba[4*i+2])>>2
   color[i]=(255+rgba[4*i]-rgba[4*i+2])>>1
 }
 return gray
}
const abs=Math.abs
function align(a,b){
 let best=Infinity,dx=0,dy=0,light=0
 const offsets=new Int16Array(720)
 let n=0
 for(let y=16;y<H-16;y+=8)for(let x=16;x<W-16;x+=8)offsets[n++]=b[y*W+x]-a[y*W+x]
 offsets.sort();light=offsets[n>>1]
 function test(u,v){
   let delta=0
   for(let y=16;y<H-16;y+=8){
     const k=y*W
     for(let x=16;x<W-16;x+=8){
       delta+=Math.min(36,abs(b[k+x]-a[k+x-u-v*W]-light))
     }
   }
   const cost=delta/720+.065*(abs(u)+abs(v))
   if(cost<best){best=cost;dx=u;dy=v}
 }
 test(0,0)
 const baseline=best
 if(best>2.2){
   for(let y=-10;y<=10;y++)for(let x=-14;x<=14;x++)test(x,y)
   const ox=dx,oy=dy
   for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++)test(ox+x,oy+y)
 }
 // A moving foreground can bias alignment on plain backgrounds.
 // Accept camera translation only when it helps across the image.
 if(dx||dy){
   let support=0
   for(let y=16;y<176;y+=40)for(let x=16;x<304;x+=72){
     let raw=0,aligned=0
     for(let j=y;j<y+40;j+=4)for(let i=x;i<x+72;i+=4){
       const k=j*W+i
       raw+=Math.min(36,abs(b[k]-a[k]-light))
       aligned+=Math.min(36,abs(b[k]-a[k-dx-dy*W]-light))
     }
     if(aligned<raw*.85)support++
   }
   if(support<5||best>baseline*.88)return {dx:0,dy:0,light,best:baseline}
 }
 return {dx,dy,light,best}
}
const S=4,cols=W/S,rows=H/S
// A subpixel shift of a static edge only mixes colors already present
// next to it. Check both directions to retain newly exposed background.
function outsideRange(value,frame,i,tolerance){
 return value<Math.min(frame[i],frame[i-1],frame[i+1],frame[i-W],frame[i+W])-tolerance||
        value>Math.max(frame[i],frame[i-1],frame[i+1],frame[i-W],frame[i+W])+tolerance
}
export function changes(a,b){
 const {dx,dy,light,best}=align(a,b)
 const out={dx,dy,cut:false,regions:[]}
 const novel=new Uint8Array(cols*rows),cells=new Uint8Array(cols*rows),sign=new Int8Array(cols*rows)
 const gate=Math.min(46,Math.max(16,Math.round(10+best*2.7)))
 let total=0
 for(let y=Math.max(1,dy+1);y<H-1+Math.min(0,dy);y++){
   for(let x=Math.max(1,dx+1);x<W-1+Math.min(0,dx);x++){
     const k=y*W+x,j=k-dx-dy*W
     const delta=2*(b[k]-a[j])+b[k-1]-a[j-1]+b[k+1]-a[j+1]+b[k-W]-a[j-W]+b[k+W]-a[j+W]
     if(abs(delta-6*light)>6*gate||(b.chroma&&a.chroma&&abs(b.chroma[k]-a.chroma[j])>Math.max(30,gate*1.7))){
       const cell=(y>>2)*cols+(x>>2)
       if(outsideRange(b[k]-light,a,j,gate)||outsideRange(a[j]+light,b,k,gate)||
          (a.chroma&&b.chroma&&(outsideRange(b.chroma[k],a.chroma,j,30)||outsideRange(a.chroma[j],b.chroma,k,30))))novel[cell]++
       cells[cell]++;sign[cell]+=Math.sign(delta-6*light);total++
     }
   }
 }
 // A hard cut or a large camera sweep should not become one giant object.
 if(total>W*H*.38||best>22){
   out.cut=true
   return out
 }
 if(total<9)return out
 for(let i=0;i<cells.length;i++){
   if(cells[i]<3)continue
   const stack=[i]
   let l=cols,t=rows,r=0,d=0,n=0,mass=0,polarity=0,evidence=0
   while(stack.length){
     const k=stack.pop()
     if(cells[k]<3)continue
     n++;evidence+=novel[k];mass+=cells[k];polarity+=sign[k];cells[k]=0
     const x=k%cols,y=Math.floor(k/cols)
     l=Math.min(l,x);t=Math.min(t,y);r=Math.max(r,x+1);d=Math.max(d,y+1)
     for(let j=Math.max(0,y-2);j<=Math.min(rows-1,y+2);j++){
       for(let h=Math.max(0,x-2);h<=Math.min(cols-1,x+2);h++){
         if(cells[j*cols+h]>=3)stack.push(j*cols+h)
       }
     }
   }
   if(n<2||mass<11||(r-l)*(d-t)>.74*cells.length)continue
   if(Math.max(r-l,d-t)>=10&&evidence<Math.max(3,mass*.035))continue
   const box=[Math.max(0,l-1)/cols,Math.max(0,t-1)/rows,Math.min(cols,r+1)/cols,Math.min(rows,d+1)/rows]
   // Match the leading and trailing edges of a translating solid shape.
   const twin=out.regions.find(q=>{
     if(q.polarity*polarity>=0||Math.min(mass,q.mass)<.45*Math.max(mass,q.mass))return false
     const [x,y,r,b]=q.box
     const gapX=Math.max(x-box[2],box[0]-r),gapY=Math.max(y-box[3],box[1]-b)
     return (gapX*W<=Math.min(32,Math.max(10,1.65*H*(b-y)))&&-gapY>.78*Math.max(b-y,box[3]-box[1]))||
            (gapY*H<=Math.min(32,Math.max(10,1.65*W*(r-x)))&&-gapX>.78*Math.max(r-x,box[2]-box[0]))
   })
   if(twin){
     twin.box=box.map((v,k)=>k<2?Math.min(v,twin.box[k]):Math.max(v,twin.box[k]))
     twin.mass+=mass;twin.polarity=0
   }else out.regions.push({box,mass,polarity})
 }
 // Frame subtraction also highlights the space a moving object left.
 // On smooth backgrounds, keep the foreground in the current frame.
 if(out.regions.length<=45)out.regions=out.regions.filter(q=>refine(b,q))
 out.regions.sort((a,b)=>b.mass-a.mass)
 // Suppress spatially distributed noise, e.g. focus and auto-exposure changes.
 if(out.regions.length>45)out.regions=out.regions.filter(q=>q.mass>60)
 return out
}

function refine(gray,region){
 const [l,t,r,b]=region.box.map((v,i)=>Math.round(v*(i%2?H:W)))
 if(r-l<12||b-t<12||l===0||t===0||r===W||b===H)return true
 const border=[],color=gray.chroma
 for(let x=l;x<r;x++)border.push(t*W+x,(b-1)*W+x)
 for(let y=t+1;y<b-1;y++)border.push(y*W+l,y*W+r-1)
 const avg=ch=>border.reduce((sum,i)=>sum+ch[i],0)/border.length
 const bg=avg(gray),hue=color?avg(color):0
 const diff=i=>Math.max(abs(gray[i]-bg),color?abs(color[i]-hue):0)
 if(border.some(i=>diff(i)>22))return true
 let x0=r,x1=l,y0=b,y1=t,count=0,peak=0
 for(let y=t;y<b;y++)for(let x=l;x<r;x++){
   const d=diff(y*W+x)
   peak=Math.max(peak,d)
   if(d<28)continue
   count++
   x0=Math.min(x,x0);x1=Math.max(x,x1);y0=Math.min(y,y0);y1=Math.max(y,y1)
 }
 if(peak<19)return false
 if(count>=15&&count>.65*(x1-x0+1)*(y1-y0+1)&&peak>50)
   region.box=[(x0-1)/W,(y0-1)/H,(x1+2)/W,(y1+2)/H]
 return true
}
