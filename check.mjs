import {chromium} from 'playwright-core'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {Motion} from './motion.mjs'
import assert from 'node:assert/strict'
const browser=await chromium.launch({
  executablePath:process.env.CHROMIUM || undefined,
  args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--enable-unsafe-swiftshader']
})
try{
 const p=await browser.newPage({viewport:{width:1360,height:870}})
 p.on('pageerror',e=>console.log('error',e))
 p.on('console',e=>{if(e.type()!=='debug')console.log(e.type(),e.text().slice(0,360))})
 p.on('response',r=>{if(!r.ok())console.log(r.url(),r.status())})
 // Simulated device. Never send test gestures to the real controller.
 const last={on:true,bri:165,seg:[{id:0,col:[[143,81,255]],sx:152,ix:128,fx:15}]}
 await p.routeWebSocket('**/ws',socket=>{
   const motion=new Motion(150,last.seg[0],0)
   const show=()=>socket.send(JSON.stringify({state:last,count:150,ip:'wled.local'}))
   show()
   let t=0
   const timer=setInterval(()=>{
     const frame=motion.frame(last.seg[0],t+=40)
     socket.send(Buffer.concat([Buffer.from([76,1]),frame.subarray(11)]))
   },40)
   socket.onClose(()=>clearInterval(timer))
   timer.unref()
   socket.onMessage(text=>{
     const patch=JSON.parse(text)
     const seg=last.seg[0]
     if(patch.rgb)seg.col=[patch.rgb]
     for(const k of ['sx','ix','fx'])if(k in patch)seg[k]=patch[k]
     if(patch.bri)last.bri=patch.bri
     show()
   })
 })
 await p.goto('http://127.0.0.1:'+(process.env.AIRWAVE_PORT || 3417))
 await p.waitForTimeout(900)
 console.log('connection',await p.locator('#connection').innerText())
 await p.screenshot({path:join(tmpdir(),'air1.png')})
 await p.click('#camera')
 await p.waitForFunction(()=>!document.querySelector('#camera').disabled,null,{timeout:15000})
 await p.waitForTimeout(1300)
 console.log('cam',await p.locator('#monitor output').textContent(),await p.locator('#message').innerText())
 assert.ok(await p.locator('#monitor').isVisible())
 // After a real model startup with a test stream, feed known points into the gesture logic.
 await p.evaluate(async()=>{
   const {HandLandmarker}=await import('/vision.mjs')
   const point=(x,y,d)=>{
     const p=Array.from({length:21},()=>({x,y}))
     p[4].x+=d;p[5].x+=.1
     return p
   }
   HandLandmarker.prototype.detectForVideo=()=>({landmarks:[point(.755,.67,.01),point(.18,.55,.12)]})
 })
 await p.waitForFunction(()=>document.querySelector('#monitor output').textContent==='2/2',null,{timeout:5000})
 await p.waitForTimeout(950)
 const picker=await p.locator('#wheel .picker').boundingBox()
 const cursor=await p.locator('#left .handcursor.grab').boundingBox()
 const separation=Math.hypot(picker.x+picker.width/2-cursor.x-cursor.width/2,
   picker.y+picker.height/2-cursor.y-cursor.height/2)
 console.log('pinch separation in pixels',separation)
 assert.ok(separation<1)
 await p.screenshot({path:join(tmpdir(),'airhands.png')})
 await p.click('#camera')
 await p.waitForTimeout(750)
 console.log('two hand commands',last.seg[0].col[0],last.seg[0].sx,last.seg[0].ix)
 assert.ok(Math.abs(last.seg[0].sx-181)<3)
 assert.ok(Math.abs(last.seg[0].ix-101)<3)
 assert.equal(last.seg[0].col[0][1],255)
 await p.click('#sound')
 const pad=await p.locator('#pad').boundingBox()
 await p.mouse.move(pad.x+pad.width*.2,pad.y+pad.height*.35)
 await p.mouse.down()
 await p.mouse.move(pad.x+pad.width*.52,pad.y+pad.height*.48,{steps:12})
 await p.mouse.up()
 await p.click('#sound')
 const r=await p.locator('#wheel').boundingBox()
 await p.mouse.click(r.x+r.width*.29,r.y+r.height*.18)
 await p.waitForTimeout(1100)

 assert.ok(Math.abs(last.seg[0].sx-133)<3)
 assert.equal(last.seg[0].col[0][2],255)
 assert.ok(await p.locator('#monitor').isHidden())
 await p.screenshot({path:join(tmpdir(),'air2.png')})
 await p.setViewportSize({width:800,height:600})
 await p.screenshot({path:join(tmpdir(),'air3.png'),fullPage:true})
 await p.setViewportSize({width:390,height:844})
 await p.screenshot({path:join(tmpdir(),'air4.png'),fullPage:true})
}finally{await browser.close()}
