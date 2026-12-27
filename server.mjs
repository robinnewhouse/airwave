import {Motion,animated} from './motion.mjs'
import http from 'node:http'
import {readFile} from 'node:fs/promises'
import {extname} from 'node:path'
import {WebSocket, WebSocketServer} from 'ws'

import {existsSync} from 'node:fs'

const local = new URL('.env',import.meta.url)
if (existsSync(local)) process.loadEnvFile(local)
const port = Number(process.env.AIRWAVE_PORT || 3417)
if (!Number.isInteger(port) || port<1 || port>65535) throw Error('Invalid AIRWAVE_PORT')
const board = process.env.WLED_HOST || 'wled.local'
if (!/^[a-z0-9][a-z0-9.-]*$/i.test(board)) throw Error('Use a WLED hostname or IP without a URL scheme or port.')
const normalize = value => String(value || '').toLowerCase().replace(/[:-]/g,'')
const expectedMac = normalize(process.env.WLED_MAC)
if (expectedMac && !/^[a-f0-9]{12}$/.test(expectedMac)) throw Error('Invalid WLED_MAC')
const hosts = ['localhost', '127.0.0.1'].map(h => h+':'+port)
const assets = {
  '/manrope.woff2': '@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2',
  '/mono.woff2': '@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2',
  '/vision.mjs': '@mediapipe/tasks-vision/vision_bundle.mjs',
}
const types = {'.js':'text/javascript','.mjs':'text/javascript','.html':'text/html','.css':'text/css','.woff2':'font/woff2','.wasm':'application/wasm','.svg':'image/svg+xml'}
const server = http.createServer(async (req,res)=>{
  if (!hosts.includes(req.headers.host) || req.method!=='GET') return res.writeHead(403).end()
  const path = req.url.split('?')[0]
  let file = assets[path] && 'node_modules/'+assets[path]
  if (path==='/') file='public/index.html'
  else if (/^\/[a-zA-Z0-9_-]+\.(html|js|css|svg|task)$/.test(path)) file='public'+path
  else if (/^\/wasm\/vision_\w+\.(wasm|js)$/.test(path)) file='node_modules/@mediapipe/tasks-vision'+path
  else if (/^\/icons\/[a-z0-9-]+\.svg$/.test(path)) file='node_modules/lucide-static'+path
  if (!file) return res.writeHead(404).end()
  try {
    const data=await readFile(new URL(file,import.meta.url))
    res.writeHead(200,{
      'Content-Type':types[extname(file)] || 'application/octet-stream',
      'Cache-Control':'no-cache','X-Frame-Options':'DENY',
      'Permissions-Policy':'camera=(self), microphone=()',
      'Content-Security-Policy':"default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; connect-src 'self' ws://127.0.0.1:"+port+" ws://localhost:"+port+"; img-src 'self' data:; frame-ancestors 'none'"
    }).end(data)
  } catch {res.writeHead(404).end()}
})

// One connection to WLED, shared by local tabs. Never accept a target URL from a page.
const tabs = new WebSocketServer({noServer:true, maxPayload:1024})
let device, last, retry, heartbeat, alive
const broadcast = data => {
  for(const tab of tabs.clients) if (tab.readyState===1 && tab.bufferedAmount<16384) tab.send(data)
}
const send = obj => {if (device?.readyState===1) device.send(JSON.stringify(obj))}
// One clock for every control source. Only start on a gesture, never on page load.
let motion, owner, preview, target, timer, boardState, settling, sawLive=false
function release(restore=true){
  clearInterval(timer)
  if(motion && restore)send({live:false,tt:0,seg:[target]})
  motion=owner=target=null
  sawLive=false
}
function startMotion(tab,seg){
  owner=tab
  if(motion){Object.assign(target,seg);return}
  const {fx,sx,ix,col}=boardState.state.seg[0]
  target={id:0,fx,sx,ix,col:[col[0]],pal:0,...seg}
  motion=new Motion(boardState.count,target,performance.now(),preview)
  timer=setInterval(()=>{
    if(device?.readyState!==1 || device.bufferedAmount)return
    // ws may still be using the previous buffer while the next frame is computed.
    device.send(Buffer.from(motion.frame(target,performance.now())))
  },40)
}
function publish(){
  const view=structuredClone(boardState)
  if(motion)Object.assign(view.state.seg[0],target)
  view.smooth=!!motion
  last=JSON.stringify(view)
  broadcast(last)
}
function connect(){
  if (device || !tabs.clients.size) return
  const ws = device = new WebSocket('ws://'+board+'/ws',{handshakeTimeout:3500})
  ws.on('error',()=>ws.terminate())
  ws.on('open',()=>{
    alive=true
    heartbeat=setInterval(()=>{
      if(!alive) return ws.terminate()
      alive=false
      ws.send('p')
    },6000)
  })
  ws.on('message',(data,binary)=>{
    alive=true
    if (binary) {
      if (!last) return
      if(data[0]===76 && data[1]===1)preview=data.subarray(2)
      return broadcast(data)
    }
    if(data.toString()==='pong') return
    let msg
    try {msg=JSON.parse(data)} catch {return}
    if (msg.info && msg.state) {
      if (expectedMac && normalize(msg.info.mac)!==expectedMac) return ws.terminate()
      if (!msg.info.leds?.count || !msg.state.seg?.[0]?.col?.[0]) return ws.terminate()
      if(!last) send({lv:true})
      boardState={state:msg.state,count:msg.info.leds.count,ip:board}
      if(motion){
        if(msg.info.live && msg.info.lm==='DDP')sawLive=true
        if(!msg.state.on || msg.state.lor || (sawLive && !msg.info.live))release(false)
      }
      publish()
    }
  })
  ws.on('close',()=>{
    release(false);clearTimeout(settling);preview=boardState=null
    clearInterval(heartbeat)
    last=null
    device=null
    broadcast('{"offline":true}')
    if(tabs.clients.size) retry=setTimeout(connect,2200)
  })
}
server.on('upgrade',(req,socket,head)=>{
  if (req.url!='/ws'|| !hosts.includes(req.headers.host) || req.headers.origin!=='http://'+req.headers.host)
    return socket.destroy()
  tabs.handleUpgrade(req,socket,head,tab=>{
    tab.on('error',()=>tab.terminate())
    if(last) tab.send(last)
    clearTimeout(retry)
    connect()
    tab.on('close',()=>{
      if (owner===tab){release();if(boardState)publish()}
      if (!tabs.clients.size) {clearTimeout(retry);device?.terminate()}
    })
    tab.on('message',data=>{
      if (!last) return
      let v
      try {v=JSON.parse(data)} catch {return}
      if(!v || typeof v!=='object')return
      if(v.peek) return send({lv:true})
      if(v.release){release();publish();return}
      const byte=x=>Number.isInteger(x)&&x>=0&&x<256
      const patch={tt:0},seg={id:0}
      if(typeof v.on==='boolean')patch.on=v.on
      if(byte(v.bri)&&v.bri>0)patch.bri=v.bri
      if(byte(v.sx))seg.sx=v.sx
      if(byte(v.ix))seg.ix=v.ix
      if([0,10,15,20,92].includes(v.fx)) Object.assign(seg,{fx:v.fx,pal:0})
      if(Array.isArray(v.rgb)&&v.rgb.length===3&&v.rgb.every(byte))seg.col=[v.rgb]
      const state=boardState.state, current=state.seg[0]
      const fx=seg.fx??target?.fx??current.fx
      const eligible=boardState.count===150 && state.seg.length===1 && current.start===0 && current.stop===150 && !state.lor
      const moving=eligible && animated(fx) && (patch.on??state.on)
      if(!moving && motion){
        Object.assign(target,seg)
        release()
        publish()
      }
      if(moving && (motion || seg.sx!==undefined || seg.ix!==undefined || seg.fx!==undefined)){
        startMotion(tab,seg)
        publish()
        // Store the last setting for standalone playback without re-triggering
        // the native effect for every single camera sample.
        clearTimeout(settling)
        settling=setTimeout(()=>{if(motion)send({tt:0,seg:[target]})},350)
      }else if(Object.keys(seg).length>1)patch.seg=[seg]
      if(Object.keys(patch).length>1)send(patch)
    })
  })
})
server.listen(port,'127.0.0.1',()=>console.log('Airwave • http://127.0.0.1:'+port))
