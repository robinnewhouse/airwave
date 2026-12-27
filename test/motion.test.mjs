import {Motion} from '../motion.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
const settings=fx=>({fx,sx:72,ix:120,col:[[255,14,0]]})
for(const fx of [15,10,92,20])test('Changing controls preserves the current frame for effect '+fx,()=>{
  const seg=settings(fx)
  const m=new Motion(150,seg,0)
  for(let i=1;i<60;i++)m.frame(seg,i*40)
  const before=Buffer.from(m.frame(seg,2400))
  const phase=m.phase
  Object.assign(seg,{sx:255,ix:255})
  assert.deepEqual(m.frame(seg,2400),before)
  assert.equal(m.phase,phase)
  const after=m.frame(seg,2440)
  if(fx!==20)assert.ok((m.phase-phase+1)%1 < .08)
  assert.equal(after.length,461)
  assert.equal(after.readUInt16BE(9),450)
  assert.deepEqual([...after.subarray(0,5)],[2,65,0,11,1])
})
test('Wave speed and depth sweep only moves peaks forward',()=>{
  const seg=settings(15)
  const m=new Motion(150,seg,0)
  let peak
  for(let i=0;i<300;i++){
    seg.sx=i%2 ? 255 : 15
    seg.ix=(i*23)%256
    const p=m.frame(seg,i*40)
    const row=Array.from({length:14},(_,n)=>p[11+3*n])
    const k=row.indexOf(Math.max(...row))
    if(i>0)assert.ok((14+k-peak)%14<=2)
    peak=k
  }
})
