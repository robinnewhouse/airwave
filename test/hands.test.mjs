import test from 'node:test'
import assert from 'node:assert/strict'
import {makeMapper} from '../public/hands.js'

function point(u,y,ratio){
  const x=1-u
  const p=[]
  p[8]={x,y}
  p[4]={x:x+.1*ratio,y}
  p[5]={x:.2,y:.6}
  p[17]={x:.3,y:.6}
  return p
}
test('Two hands use mirrored zones regardless of detection order',()=>{
  const map=makeMapper()
  const color=point(.18,.3,.2), music=point(.78,.65,1.3)
  const a=map([music,color]), b=map([color,music])
  assert.equal(a.left.target,'wheel')
  assert.equal(a.left.pinch,true)
  assert.equal(a.right.target,'pad')
  assert.equal(a.right.level,1)
  assert.equal(b.left.target,a.left.target)
  assert.equal(b.right.target,a.right.target)
  assert.equal(map([point(.8,.6,.2)]).right.level,0)
  assert.deepEqual(map([]),{left:null,right:null})
})
test('Pinch stays locked to brightness even with jitter and sideways travel',()=>{
  const map=makeMapper()
  const track=map([point(.44,.13,.2)]).left
  assert.equal(track.target,'track')
  assert.equal(track.v,0)
  for(let i=0;i<5;i++){
    const hand=map([point(.15,.8,.4)]).left
    assert.ok(hand.pinch)
    assert.equal(hand.target,'track')
  }
  const open=map([point(.15,.7,.8)]).left
  assert.equal(open.pinch,false)
  assert.equal(open.target,'wheel')
})
test('Resting on the center line or dropping the hands stops input',()=>{
  const map=makeMapper()
  assert.deepEqual(map([point(.5,.2,.2)]),{left:null,right:null})
})
