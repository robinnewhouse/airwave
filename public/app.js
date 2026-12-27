import {wheelRGB,rgbPoint,wheelPoint} from './color.js'
import {startTracking} from './hands.js'
const $=s=>document.querySelector(s)
const clamp=(v,lo=0,hi=1)=>Math.max(lo, Math.min(v,hi))
const now=()=>performance.now()
const wheel=$('#wheel'), track=$('#track'), pad=$('#pad'), power=$('#power')
const effectButtons=[...document.querySelectorAll('[data-fx]')]
const icon=(el,name)=>el.style.setProperty('--icon','url(/icons/'+name+'.svg)')
document.querySelectorAll('[data-icon]').forEach(i=>icon(i,i.dataset.icon))
const pressed=(el,b)=>el.setAttribute('aria-pressed',String(b))
function message(text=''){$('#message').textContent=text;$('#message').hidden=!text}
const help=$('dialog')
$('#help').onclick=()=>{stopTone();help.showModal()}
$('#close').onclick=()=>help.close()
let holdOff=false, connected=false, ws, frameAt=-1e5, lastInput=-1e5, pending={}
let rgb=[150,122,255],bri=120,fx=15,on=true,x=.5,y=.5,volume=0
const pct=n=>Math.max(1,Math.round(100*n/255))+'%'
function status(ok){
  connected=ok
  document.body.classList.toggle('connected',ok)
  $('#connection').textContent=ok?'ESP32 connected':'Reconnecting…'
  if(!ok){pending={};frameAt=-1e5;pixels=null;$('#count').textContent='Offline';drawPeek()}
}
function connect(){
  ws=new WebSocket('ws://'+location.host+'/ws')
  ws.binaryType='arraybuffer'
  ws.onclose=()=>{status(false);setTimeout(connect,1600)}
  ws.onmessage=({data})=>{
    if(typeof data!=='string'){
      const b=new Uint8Array(data)
      if(b[0]!==76)return
      pixels=b.subarray(b[1]===2?4:2)
      frameAt=now()
      $('#resume').hidden=true
      drawPeek()
      return
    }
    const msg=JSON.parse(data)
    if(msg.offline)return status(false)
    if(!msg.state)return
    const fresh=!connected
    status(true)
    $('#count').textContent=msg.count+' LEDs'
    if(msg.ip && $('#board span').textContent!==msg.ip){
      $('#board span').textContent=msg.ip
      $('#board').href='http://'+msg.ip+'/'
      $('#board').hidden=false
    }
    $('#release').hidden=!msg.smooth
    if(!fresh && (now()-lastInput<450 || active.size || Object.keys(pending).length))return
    const s=msg.state,a=s.seg[0]
    fx=a.fx;rgb=a.col[0].slice(0,3);bri=s.bri;on=s.on;if(on)holdOff=false
    x=a.sx/255;y=1-a.ix/255
    render()
  }
}
function update(changes,enable=true){
  lastInput=now()
  if(enable && !on && !holdOff){on=true;changes.on=true}
  if(connected)Object.assign(pending,changes)
  render()
}
// Coalesce simultaneous gestures. Never queue old movement while disconnected.
setInterval(()=>{
  if(ws.readyState===1 && connected && !ws.bufferedAmount && Object.keys(pending).length){
    ws.send(JSON.stringify(pending));pending={}
  }
},65)
setInterval(()=>{
  const stale=now()-frameAt>2200
  $('#resume').hidden=!stale
  $('#resume').disabled=!connected
  $('#resume').textContent=connected?'Show Peek here':'Waiting for ESP32…'
  if(stale&&pixels){pixels=null;drawPeek()}
},450)
$('#resume').onclick=()=>{if(connected)ws.send('{"peek":true}')}
function render(){
  const hex='#'+rgb.map(c=>c.toString(16).padStart(2,'0')).join('').toUpperCase()
  document.documentElement.style.setProperty('--tone',hex)
  $('#hex span').textContent=hex
  const {u,v}=rgbPoint(rgb)
  $('.picker').style.left=100*u+'%'
  $('.picker').style.top=100*v+'%'
  $('#handle').style.top=(1-bri/255)*100+'%'
  $('#percent').textContent=pct(bri)
  track.setAttribute('aria-valuenow',parseInt(pct(bri)))
  $('#speed').textContent=Math.round(100*x)+'%'
  const midi=45+(1-y)*36,notes='C C♯ D D♯ E F F♯ G G♯ A A♯ B'.split(' ')
  $('#note').textContent=notes[Math.round(midi)%12]+(Math.floor(Math.round(midi)/12)-1)
  $('#freq').textContent=Math.round(hz())+' Hz'
  pressed(power,on)
  for(const b of effectButtons)pressed(b,+b.dataset.fx===fx)
}
function choose(effect){
  fx=effect
  update({fx,rgb,sx:Math.round(255*x),ix:Math.round(255*(1-y))})
}
for (const b of effectButtons)b.onclick=()=>choose(+b.dataset.fx)
power.onclick=()=>{on=!on;holdOff=!on;update({on},false)}
function colorAt(u,v){
  rgb=wheelRGB(u,v)
  if(!effectButtons.some(b=>+b.dataset.fx===fx)){fx=15;update({rgb,fx})}
  else update({rgb})
}
function lightAt(v){
  bri=Math.max(1,Math.round(255*(1-clamp(v))))
  update({bri})
}

// A continuous oscillator, audible only with explicit opt-in and an active gesture.
let audio,voice,harmonic,gain,blend,sound=false
const hz=()=>110*2**(3*(1-y))
function stopTone(){
  volume=0
  if(audio)gain.gain.setTargetAtTime(0,audio.currentTime,.04)
}
function play(u,v,level){
  x=clamp(u);y=clamp(v);volume=clamp(level)
  if(sound){
    const t=audio.currentTime
    voice.frequency.setTargetAtTime(hz(),t,.025)
    harmonic.frequency.setTargetAtTime(2*hz(),t,.025)
    blend.gain.setTargetAtTime(.01+.25*x,t,.025)
    gain.gain.setTargetAtTime(.085*volume,t,.025)
  }
  const patch={sx:Math.round(x*255),ix:Math.round((1-y)*255)}
  if(!effectButtons.some(b=>+b.dataset.fx===fx)){fx=15;Object.assign(patch,{fx,rgb})}
  update(patch)
}
function toggleSound(){
  if(!audio){
    audio=new AudioContext()
    voice=audio.createOscillator();harmonic=audio.createOscillator()
    gain=audio.createGain();blend=audio.createGain()
    gain.gain.value=0;gain.connect(audio.destination)
    voice.connect(gain);harmonic.connect(blend);blend.connect(gain)
    voice.start();harmonic.start()
  }
  sound=!sound
  if(sound)audio.resume()
  else stopTone()
  pressed($('#sound'),sound)
  $('#sound span').textContent=sound?'Sound on':'Sound off'
  icon($('#sound i'),sound?'volume-2':'volume-x')
}
$('#sound').onclick=toggleSound
const active=new Set()
for(const el of [wheel,track,pad]){
  const move=e=>{
    const r=el.getBoundingClientRect(),u=(e.clientX-r.left)/r.width,v=(e.clientY-r.top)/r.height
    if(el===pad)play(u,v,.78)
    else if(el===track)lightAt(v)
    else colorAt(u,v)
  }
  el.onpointerdown=e=>{
    if(e.button!==0)return
    el.setPointerCapture(e.pointerId);active.add(el);move(e)
  }
  el.onpointermove=e=>{if(el.hasPointerCapture(e.pointerId))move(e)}
  el.onlostpointercapture=()=>{active.delete(el);if(el===pad)stopTone()}
  el.onkeydown=e=>{
    const d={ArrowRight:[1,0],ArrowLeft:[-1,0],ArrowDown:[0,1],ArrowUp:[0,-1]}[e.key]
    if(!d)return
    e.preventDefault()
    if(el===pad)play(x+d[0]*.02,y+d[1]*.02,.78)
    if(el===track)lightAt(1-bri/255+(d[1]-d[0])*.02)
    if(el===wheel)colorAt(parseFloat($('.picker').style.left)/100+.025*d[0],parseFloat($('.picker').style.top)/100+.025*d[1])
  }
}
pad.onkeyup=pad.onblur=()=>stopTone()
window.addEventListener('blur',stopTone)

function context(canvas){
  const w=canvas.clientWidth,h=canvas.clientHeight,scale=Math.min(2,devicePixelRatio)
  if(canvas.width!==Math.round(w*scale)||canvas.height!==Math.round(h*scale)){
    canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale)
  }
  const c=canvas.getContext('2d')
  c.setTransform(scale,0,0,scale,0,0)
  c.clearRect(0,0,w,h)
  return {w,h,c}
}
// WLED sends unscaled pixel colors. Approximate the master dimmer on screen.
let pixels
function drawPeek(){
  const {w,h,c}=context($('#peek'))
  if(!pixels)return
  const n=pixels.length/3,step=(w-32)/n
  for(let i=0;i<n;i++){
    const r=pixels[i*3],g=pixels[i*3+1],b=pixels[i*3+2]
    const left=16+i*step
    const alpha=Math.sqrt(bri/255)
    c.fillStyle='rgb('+[r*alpha+19,g*alpha+19,b*alpha+27].join(',')+')'
    c.fillRect(left,h*.33,Math.max(.8,step*.72),h*.34)
  }
  c.save()
  c.globalCompositeOperation='lighter'
  c.filter='blur(12px)';c.globalAlpha=.9
  c.drawImage(c.canvas,0,-h*.35,w,h*1.7)
  c.restore()
}
let phase=0,lastDraw=0,displayX=x,displayY=y,displayVolume=0
function wave(t){
  requestAnimationFrame(wave)
  if(t-lastDraw<30)return
  const {w,h,c}=context($('#wave'))
  const dt=Math.min(65,t-lastDraw)
  const ease=1-Math.exp(-dt/65)
  displayX+=(x-displayX)*ease
  displayY+=(y-displayY)*ease
  displayVolume+=(volume-displayVolume)*ease
  phase+=dt*(.0008+displayX*.0045)
  lastDraw=t
  const cx=15+displayX*(w-30), cy=18+displayY*(h-36)
  c.strokeStyle='#d2c6ff60'
  c.setLineDash([3,6])
  c.beginPath();c.moveTo(cx,0);c.lineTo(cx,h);c.moveTo(0,cy);c.lineTo(w,cy);c.stroke()
  c.setLineDash([])
  const grad=c.createLinearGradient(0,0,w,0)
  for(const [i,col] of [[0,'#7261ff'],[.28,'#a27aff'],[.55,'#e1aeff'],[.75,'#9988ff'],[1,'#64ddfc']])grad.addColorStop(i,col)
  c.globalCompositeOperation='lighter'
  c.strokeStyle=grad
  for(let k=-15;k<=15;k++){
    c.beginPath()
    c.lineWidth=k===0?2:1
    c.globalAlpha=k===0?.94:.14
    for(let i=0;i<=w;i+=2){
      const u=i/w,d=(i-cx)/w
      const env=Math.sin(Math.PI*u)**.68
      const amplitude=h*(.19+.09*displayVolume)*env
      const a=(1.1+2.4*(1-displayY))*Math.PI*2*d
      const point=cy+amplitude*(Math.sin(a+phase+k*.115)*Math.sin(6*d)+.46*Math.sin(a*1.6-phase*.65-k*.095)*Math.sin(9*d))
      c.lineTo(i,point)
    }
    c.stroke()
  }
  c.globalAlpha=1
  c.shadowColor='#c594ff';c.shadowBlur=16
  for(const [r,alpha] of [[28,.17],[18,.55],[8,1]]){
    c.beginPath();c.arc(cx,cy,r,0,Math.PI*2)
    c.strokeStyle='rgba(237,222,255,'+alpha+')';c.fillStyle='#fff'
    if(r===8)c.fill();else c.stroke()
  }
  c.shadowBlur=0;c.globalCompositeOperation='source-over'
}
const camera=$('#camera'), monitor=$('#monitor')
let stopTracking=null, session=0, lastHands=0, lastRight=0
$('#release').onclick=()=>{
  stopCamera()
  pending={}
  if(connected)ws.send('{"release":true}')
}
setInterval(()=>{if(lastHands && now()-lastHands>350){lastHands=0;resetHands()}},150)
const tip=$('#hint').textContent
function resetHands(){
  for(const el of document.querySelectorAll('.handcursor'))el.hidden=true
  stopTone()
}
function stopCamera(){
  lastHands=0;session++;stopTracking?.();stopTracking=null
  resetHands();monitor.hidden=true
  document.body.classList.remove('tracking')
  camera.querySelector('span').textContent='Start camera'
  pressed(camera,false)
  $('#hint').textContent=tip
}
function cameraError(e){
  console.error(e);stopCamera()
  message(e.name==='NotAllowedError'?'Camera blocked. Allow camera access in the browser’s site settings, then start again.':e.name==='NotFoundError'?'No camera found. Connect one or play with the mouse.':'Unable to start tracking. '+e.message+' Try again or use the mouse.')
}
function hands({left,right}){
  lastHands=now()
  if(help.open||document.hidden){resetHands();return}
  $('#monitor output').textContent=Number(!!left)+Number(!!right)+'/2'
  for(const [id,hand] of [['left',left],['right',right]]){
    const cursor=$('#'+id+' .handcursor')
    cursor.hidden=!hand
    if(!hand)continue
    const panel=cursor.parentElement
    const parent=panel.getBoundingClientRect()
    const target=id==='right'?pad:hand.target==='track'?track:wheel
    const r=target.getBoundingClientRect()
    const {u,v}=target===wheel ? wheelPoint(hand.u,hand.v) : hand
    cursor.style.left=r.left-parent.left-panel.clientLeft+(target===track ? .5 : u)*r.width+'px'
    cursor.style.top=r.top-parent.top-panel.clientTop+v*r.height+'px'
    cursor.classList.toggle('grab',hand.pinch)
    if(active.has(target))continue
    if(target===pad)play(u,v,hand.level)
    else if(hand.pinch)target===wheel?colorAt(u,v):lightAt(v)
  }
  if(right)lastRight=lastHands
  // Ignore brief missed detections instead of cutting a sustained note.
  if(!right&&!active.has(pad)&&lastHands-lastRight>135)stopTone()
}
camera.onclick=async()=>{
  if(stopTracking)return stopCamera()
  message()
  const id=++session
  camera.disabled=true;camera.querySelector('span').textContent='Starting…'
  try{
    const stop=await startTracking($('video'),hands,e=>{if(session===id)cameraError(e)})
    if(session!==id)return stop()
    stopTracking=stop
    monitor.hidden=false;document.body.classList.add('tracking')
    pressed(camera,true)
    camera.querySelector('span').textContent='Stop camera'
    $('#hint').textContent='Camera mirrored · Aim with your index finger. Keep one hand on each side of the dotted line.'
  }catch(e){if(session===id)cameraError(e)}
  finally{camera.disabled=false}
}
document.addEventListener('keydown',e=>{if(e.key==='Escape'){stopCamera();if(sound)toggleSound()}})
document.addEventListener('visibilitychange',()=>{if(document.hidden)resetHands()})
window.addEventListener('pagehide',stopCamera)
window.addEventListener('resize',drawPeek)
render();connect();requestAnimationFrame(wave)
