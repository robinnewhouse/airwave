// The wheel starts at red on the right and turns clockwise toward yellow.
// Project corner gestures onto the circular rim before picking a color.
export function wheelPoint(u,v){
  const dx=u-.5,dy=v-.5
  const scale=Math.max(1,2*Math.hypot(dx,dy))
  return {u:.5+dx/scale,v:.5+dy/scale}
}
export function wheelRGB(u,v){
  const dx=2*u-1,dy=2*v-1
  const h=(Math.atan2(dy,dx)*3/Math.PI+6)%6
  const saturation=Math.min(1,Math.hypot(dx,dy))
  // HSV at full value. Channel offsets are in sixths of a turn.
  return [5,3,1].map(offset=>{
    const k=(offset+h)%6
    return Math.round(255*(1-saturation*Math.max(0,Math.min(k,4-k,1))))
  })
}
export function rgbPoint([r,g,b]){
  const max=Math.max(r,g,b),diff=max-Math.min(r,g,b)
  if(!diff)return {u:.5,v:.5}
  const hue=max===r?(g-b)/diff:max===g?2+(b-r)/diff:4+(r-g)/diff
  const angle=hue*Math.PI/3, radius=.5*diff/max
  return {u:.5+radius*Math.cos(angle),v:.5+radius*Math.sin(angle)}
}
