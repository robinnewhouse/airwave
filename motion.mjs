// Continuous motion for Airwave. Only elapsed time advances a pattern.
// The ESP32 receives RGB frames over its existing WebSocket (protocol 2, DDP).
export const animated = fx => [10,15,20,92].includes(fx)
export class Motion {
  constructor(count, seg, time, preview) {
    this.count=count
    this.fx=seg.fx
    this.speed=seg.sx/255
    this.depth=seg.ix/255
    this.color=seg.col[0].slice(0,3)
    this.phase=0
    this.time=time
    this.trail=new Float32Array(count)
    this.previous=preview?.length===count*3 ? Buffer.from(preview) : null
    this.fade=0
    this.packet=Buffer.alloc(11+3*count)
    this.packet.set([2,0x41,0,0x0b,1])
    this.packet.writeUInt16BE(3*count,9)
  }
  frame(seg,time){
    const dt=Math.min(.08,Math.max(0,(time-this.time)/1000))
    this.time=time
    if(this.fx!==seg.fx){
      this.previous=Buffer.from(this.packet.subarray(11))
      this.fade=0
      this.fx=seg.fx
      this.trail.fill(0)
    }
    const smooth=1-Math.exp(-dt/.095)
    this.speed+=(seg.sx/255-this.speed)*smooth
    this.depth+=(seg.ix/255-this.depth)*smooth
    for(let c=0;c<3;c++)this.color[c]+=(seg.col[0][c]-this.color[c])*(1-Math.exp(-dt/.06))
    this.fade=Math.min(1,this.fade+dt/.28)
    const {fx,speed,depth,count,packet,trail}=this
    const rate=fx===15 ? .06+speed*1.85 : fx===20 ? 2+speed*24 : .03+speed*speed*.73
    this.phase+=rate*dt
    if(fx===20){
      while(this.phase>=1){trail[Math.floor(Math.random()*count)]=1;this.phase--}
    }else this.phase%=1
    const head=(.5-.5*Math.cos(Math.PI*2*this.phase))*(count-1)
    const radius=1+depth*(count*.22)
    const scan=radius+(count-1-2*radius)*(head/(count-1))
    const decay=Math.exp(-dt/(.075+.64*depth))
    for(let i=0;i<count;i++){
      let value
      if(fx===15){
        // Keep spacing fixed. Height changes the shape of each crest in place.
        const wave=.5+.5*Math.cos(Math.PI*2*((i-count/2)/14-this.phase))
        value=wave**(.45+depth*depth*5.5)
      }else if(fx===10){
        value=Math.max(0,Math.min(1,radius+1-Math.abs(i-scan)))
      }else{
        trail[i]*=decay
        if(fx===92)trail[i]=Math.max(trail[i],Math.max(0,1-Math.abs(i-head)/3))
        value=trail[i]
      }
      for(let c=0;c<3;c++){
        const k=i*3+c,to=this.color[c]*value
        packet[11+k]=Math.round(this.previous && this.fade<1 ? this.previous[k]*(1-this.fade)+to*this.fade : to)
      }
    }
    return packet
  }
}
