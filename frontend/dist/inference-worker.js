importScripts('ort.wasm.min.js','detector.js')
self.onmessage=async ({data})=>{
  try{
    const session=await model()
    self.postMessage({rows:await inferPixels(session,data)})
  }catch(error){self.postMessage({error:String(error)})}
}
