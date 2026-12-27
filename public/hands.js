const clamp=n=>Math.max(0,Math.min(1,n))
export function makeMapper(){
  const last={left:null,right:null},missed={left:0,right:0}
  return (hands,aspect=4/3)=>{
    const next={left:null,right:null}
    for(const pts of hands){
      const tip=pts[8]
      const gap=(a,b)=>Math.hypot((pts[a].x-pts[b].x)*aspect,pts[a].y-pts[b].y)
      const ratio=gap(4,8)/Math.max(.01,gap(5,17))
      const mirrored=1-tip.x
      if(Math.abs(mirrored-.5)<.012)continue
      const side=mirrored<.5?'left':'right'
      const old=last[side]
      const pinch=ratio<(old?.pinch ? .49 : .32)
      const raw=clamp((mirrored-(side==='left' ? .065 : .54))/.395)
      const u=old?old.raw*.58+raw*.42:raw
      const v=clamp((tip.y-.14)/.68)
      const target=side==='right'?'pad':old?.pinch&&pinch?old.target:
        u>(old?.target==='track' ? .73 : .8)?'track':'wheel'
      next[side]={raw:u,u:target==='wheel'?clamp(u/.75):u,
        v:old?old.v*.58+v*.42:v,pinch,target,level:pinch?0:clamp((ratio-.32)/.95)}
    }
    // Retain the filter history through two dropped frames, without inventing input.
    for(const side of ['left','right']){
      if(next[side]){last[side]=next[side];missed[side]=0}
      else if(++missed[side]>2)last[side]=null
    }
    return next
  }
}
let modelPromise
async function initModel(){
  const {FilesetResolver,HandLandmarker}=await import('/vision.mjs')
  const files=await FilesetResolver.forVisionTasks('/wasm')
  const create=delegate=>HandLandmarker.createFromOptions(files,{
    baseOptions:{modelAssetPath:'/hand_landmarker.task',delegate},
    runningMode:'VIDEO',numHands:2,minHandDetectionConfidence:.53,minTrackingConfidence:.52
  })
  try{return await create('GPU')}catch{return create('CPU')}
}
export async function startTracking(video,apply,onFail){
  const stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{
    facingMode:'user',width:{ideal:640},height:{ideal:480},frameRate:{ideal:25}
  }})
  video.srcObject=stream
  let run=true,frame,lastTime=-1,lastFrame=-100
  const stop=()=>{
    run=false
    cancelAnimationFrame(frame)
    stream.getTracks().forEach(t=>t.stop())
    video.srcObject=null
  }
  try{
    await video.play()
    modelPromise??=initModel().catch(e=>{modelPromise=null;throw e})
    const model=await modelPromise
    const map=makeMapper()
    stream.getVideoTracks()[0].onended=()=>{if(run)onFail(Error('Camera disconnected.'))}
    function tick(time){
      if(!run)return
      if(time-lastFrame>39 && lastTime!==video.currentTime && video.readyState>=2 && !document.hidden){
        lastFrame=time
        lastTime=video.currentTime
        try{
          const result=model.detectForVideo(video,time)
          apply(map(result.landmarks,video.videoWidth/video.videoHeight))
        }catch(e){stop();onFail(e);return}
      }
      frame=requestAnimationFrame(tick)
    }
    frame=requestAnimationFrame(tick)
    return stop
  }catch(e){stop();throw e}
}
