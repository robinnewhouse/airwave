import test from 'node:test'
import assert from 'node:assert/strict'
import {wheelPoint,wheelRGB,rgbPoint} from '../public/color.js'
test('Anchor colors follow the displayed wheel clockwise from red',()=>{
  const colors=[[255,0,0],[255,255,0],[0,255,0],[0,255,255],[0,0,255],[255,0,255]]
  colors.forEach((rgb,i)=>{
    const a=i*Math.PI/3
    assert.deepEqual(wheelRGB(.5+.5*Math.cos(a),.5+.5*Math.sin(a)),rgb)
  })
  assert.deepEqual(wheelRGB(.5,.5),[255,255,255])
})
test('Pinch in the screenshot selects mint, and the selection follows the pinch',()=>{
  const u=.5-113/786,v=.5+90/786
  const rgb=wheelRGB(u,v)
  assert.deepEqual(rgb,[161,255,195])
  const p=rgbPoint(rgb)
  assert.ok(Math.hypot(p.u-u,p.v-v)*786<1)
})
test('Every angle round-trips to the fingertip within color rounding, including the rim',()=>{
  for(let degrees=0;degrees<360;degrees++){
    const angle=degrees*Math.PI/180
    for(const r of [0,.025,.21,.39,.5,.62]){
      const u=.5+r*Math.cos(angle),v=.5+r*Math.sin(angle)
      const tip=wheelPoint(u,v)
      const picker=rgbPoint(wheelRGB(tip.u,tip.v))
      assert.ok(Math.hypot(picker.u-tip.u,picker.v-tip.v)<.002)
    }
  }
})
