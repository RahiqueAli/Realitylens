// Zoom around weak detections or unclassified motion. Never use predictions
// truncated by an interior crop boundary as complete objects.
export function zoomWindow(width,height,[l,t,r,b]){
 const side=Math.round(Math.min(width,height,Math.max(Math.min(width,height)*.55,2.6*Math.max((r-l)*width,(b-t)*height))))
 if(side<80||side*side>=width*height*.9)return
 const fit=(v,max)=>Math.max(0,Math.min(max-side,Math.round(v-side/2)))
 return [fit((l+r)*width/2,width),fit((t+b)*height/2,height),side,side]
}
export function restore(rows,[x,y,w,h],width,height){
 return rows.filter(o=>o.label==='person'&&o.score>=.25&&
  !(x>0&&o.l<.02||y>0&&o.t<.02||x+w<width&&o.r>.98||y+h<height&&o.b>.98))
  .map(o=>({...o,l:(x+o.l*w)/width,t:(y+o.t*h)/height,r:(x+o.r*w)/width,b:(y+o.b*h)/height}))
}
