// Framework-independent session. A detector adapter supplies predictions.
export function startSession() {
  const media = new Map()
  let sequence = 0
  function get(id) {
    const item = media.get(id)
    if (!item) throw new Error('Media unavailable')
    return item
  }
  function add(file) {
    if (!(file instanceof Blob) || !/^(image|video)\//.test(file.type)) throw new TypeError('Choose an image or video')
    const id = ++sequence
    media.set(id, {file, results:new Map()})
    return id
  }
  function record(id, detections, seconds=0) {
    const item=get(id)
    if (!Number.isFinite(seconds) || seconds<0 || (seconds && item.file.type.startsWith('image/'))) throw new RangeError('Invalid frame time')
    const rows=detections.map(({label,score,box})=>{
      const unit=v=>Number.isFinite(v)&&v>=0&&v<=1
      if(typeof label!=='string'||!label.trim()||!unit(score)||!Array.isArray(box)||box.length!==4||
         !Array.from(box).every(unit)||box[0]>=box[2]||box[1]>=box[3]) throw new TypeError('Invalid detection')
      return {label:label.trim(),score,box:[...box]}
    })
    item.results.set(seconds,rows)
  }
  function inspect({id,seconds=0}, threshold=0) {
    if(!Number.isFinite(threshold)||threshold<0||threshold>1)throw new RangeError('Invalid confidence')
    const rows=get(id).results.get(seconds)
    if(!rows) return null
    return structuredClone(rows.filter(row=>row.score>=threshold))
  }
  function compare(a,b,threshold=0) {
    const counts = new Map()
    for(const [i,frame] of [a,b].entries()){
      const rows=inspect(frame,threshold)
      if(!rows)throw new Error('Analyze both frames first')
      for(const {label} of rows){
        if(!counts.has(label))counts.set(label,[0,0])
        counts.get(label)[i]++
      }
    }
    return Array.from(counts,([label,[left,right]])=>({label,left,right,change:right-left}))
  }
  function list(search=''){
    const query=search.trim().toLowerCase()
    return Array.from(media,([id,{file,results}])=>({
      id,file,frames:[...results.keys()].sort((a,b)=>a-b),
      labels:[...new Set([...results.values()].flat().map(row=>row.label))]
    })).filter(({file,labels})=>[file.name||'',...labels].some(value=>value.toLowerCase().includes(query)))
  }
  return {add,record,inspect,compare,list,remove:id=>media.delete(id),clear:()=>media.clear()}
}
