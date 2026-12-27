const classes = 'person|bicycle|car|motorcycle|airplane|bus|train|truck|boat|traffic light|fire hydrant|stop sign|parking meter|bench|bird|cat|dog|horse|sheep|cow|elephant|bear|zebra|giraffe|backpack|umbrella|handbag|tie|suitcase|frisbee|skis|snowboard|sports ball|kite|baseball bat|baseball glove|skateboard|surfboard|tennis racket|bottle|wine glass|cup|fork|knife|spoon|bowl|banana|apple|sandwich|orange|broccoli|carrot|hot dog|pizza|donut|cake|chair|couch|potted plant|bed|dining table|toilet|tv|laptop|mouse|remote|keyboard|cell phone|microwave|oven|toaster|sink|refrigerator|book|clock|vase|scissors|teddy bear|hair drier|toothbrush'.split('|');
const size=640, area=size*size;
let loaded;
async function model(){
  if(!loaded){
    ort.env.wasm.numThreads=1;
    ort.env.wasm.proxy=false;
    loaded=(async()=>{
      const bytes=globalThis.embeddedModel || await fetch('yolo11n.onnx').then(r=>{
        if(!r.ok) throw Error('Cannot fetch model');
        return r.arrayBuffer();
      });
      if(bytes.byteLength!==10720228)throw Error('Incorrect model length');
      if(globalThis.crypto?.subtle){
        const sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
        if(sha!=='7d8fd1717d9d5bbab6986cd134afb620649c7a394303d55b1e09fc00804cc5c1') throw Error('Model checksum failed');
      }
      return ort.InferenceSession.create(new Uint8Array(bytes),{executionProviders:['wasm']});
    })().catch(e=>{loaded=null;throw e});
  }
  return loaded;
}
function overlap(a,b){
  const i=Math.max(0,Math.min(a.r,b.r)-Math.max(a.l,b.l))*Math.max(0,Math.min(a.b,b.b)-Math.max(a.t,b.t));
  return i/((a.r-a.l)*(a.b-a.t)+(b.r-b.l)*(b.b-b.t)-i);
}
function predictions(output,w,h,dx,dy,iw,ih,video=false){
  const [batch,channels,n]=output.dims;
  if(batch!==1||channels!==84||!n)throw Error('Invalid output shape');
  const a=output.data,rows=[],clip=x=>Math.max(0,Math.min(1,x));
  for(let i=0;i<n;i++){
    let score=0,label;
    for(let j=0;j<80;j++){
      const c=a[(4+j)*n+i];
      // SIMD sigmoid rounding can put near-zero scores slightly below zero.
      if(!Number.isFinite(c)||c< -1e-6||c>1+1e-6){score=0;break}
      if(c>score){score=Math.min(1,c);label=classes[j]}
    }
    if(score<(video&&label==='person' ? .10:.35))continue;
    const x=a[i]-dx,y=a[n+i]-dy,bw=a[n*2+i]/2,bh=a[n*3+i]/2;
    if(![x,y,bw,bh].every(Number.isFinite))continue;
    const l=clip((x-bw)/w),r=clip((x+bw)/w),t=clip((y-bh)/h),b=clip((y+bh)/h);
    if((r-l)*iw>=2&&(b-t)*ih>=2) rows.push({label,score,l,r,t,b});
  }
  const kept=[];
  for(const item of rows.sort((a,b)=>b.score-a.score)){
    if(!kept.some(k=>k.label===item.label&&overlap(k,item)>(video&&item.label==="person" ? .56:.45)))kept.push(item);
    if(kept.length>=(video?150:20)) break;
  }
  return kept;
}
function prepare(source,roi,video=!!source.videoWidth){
  const sw=source.videoWidth||source.naturalWidth||source.width,sh=source.videoHeight||source.naturalHeight||source.height
  const [sx,sy,iw,ih]=roi||[0,0,sw,sh];
  if(!iw||!ih)throw Error('Missing image');
  const ratio=size/Math.max(iw,ih),w=Math.max(1,Math.round(iw*ratio)),h=Math.max(1,Math.round(ih*ratio));
  const x=Math.floor((size-w)/2),y=Math.floor((size-h)/2);
  const canvas=document.createElement('canvas');canvas.width=canvas.height=size;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#727272';ctx.fillRect(0,0,size,size);
  ctx.fillStyle='#0c0e0b';ctx.fillRect(x,y,w,h);
  ctx.drawImage(source,sx,sy,iw,ih,x,y,w,h);
  const raw=ctx.getImageData(0,0,size,size).data;
  return {raw,w,h,x,y,iw,ih,video};
}
function detect(session,source){return inferPixels(session,prepare(source))}
async function inferPixels(session,{raw,w,h,x,y,iw,ih,video}){
  const pixels=new Float32Array(area*3);
  for(let i=0;i<area;i++){
    for(let c=0;c<3;c++)pixels[c*area+i]=raw[i*4+c]/255;
  }
  const tensor=new ort.Tensor('float32',pixels,[1,3,size,size]);
  let output;
  try{
    output=(await session.run({[session.inputNames[0]]:tensor}))[session.outputNames[0]];
    return predictions(output,w,h,x,y,iw,ih,video);
  }finally{tensor.dispose();output?.dispose()}
}
