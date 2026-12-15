import { Surface } from '../world/Track'
import type {Vehicle} from '../vehicle/Vehicle'
import {Vector3} from 'three'

class Motor {
 a:OscillatorNode
 b:OscillatorNode
 gain:GainNode
 pan:PannerNode
 constructor(ctx:AudioContext,master:GainNode,spatial:boolean){
  this.a=ctx.createOscillator();this.a.type='sawtooth'
  this.b=ctx.createOscillator();this.b.type='square'
  this.gain=ctx.createGain();this.gain.gain.value=0
  this.pan=ctx.createPanner();this.pan.refDistance=4
  const filter=ctx.createBiquadFilter()
  filter.frequency.value=620
  this.a.connect(filter);this.b.connect(filter);filter.connect(this.gain)
  if(spatial)this.gain.connect(this.pan).connect(master)
  else this.gain.connect(master)
  this.a.start();this.b.start()
 }
}
export class EngineSound {
 private ctx?:AudioContext
 private master!:GainNode
 private motors:Motor[]=[]
 private crunch!: GainNode
 private rumble!: GainNode
 private strike!: GainNode
 private nextStrike = 0
 private squeal!:GainNode
 private distances=new Float32Array(8)
 private d=new Vector3()
 private crash!: GainNode
 private lastHit=-1
 start(){
  if(this.ctx){void this.ctx.resume();return}
  const ctx=this.ctx=new AudioContext()
  this.master=ctx.createGain();this.master.gain.value=0;this.master.connect(ctx.destination)
  for(let i=0;i<8;i++)this.motors.push(new Motor(ctx,this.master,i>0))
  const buffer=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate)
  const data=buffer.getChannelData(0)
  for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1
  const src=ctx.createBufferSource();src.loop=true;src.buffer=buffer
  const band=ctx.createBiquadFilter();band.type='bandpass';band.frequency.value=1550;band.Q.value=5
  const roadSound = (source: AudioNode) => {
    const gain = ctx.createGain()
    gain.gain.value = 0
    source.connect(gain).connect(this.master)
    return gain
  }
  const gravel = ctx.createBiquadFilter()
  gravel.type = 'lowpass'
  gravel.frequency.value = 1100
  src.connect(gravel)
  this.crunch = roadSound(gravel)
  const metal = ctx.createBiquadFilter()
  metal.type = 'bandpass'
  metal.frequency.value = 850
  metal.Q.value = .65
  src.connect(metal)
  this.crash = roadSound(metal)
  this.strike = roadSound(src)
  const curb = ctx.createOscillator()
  curb.type = 'sawtooth'
  curb.frequency.value = 20
  this.rumble = roadSound(curb)
  curb.start()
  this.squeal=ctx.createGain();this.squeal.gain.value=0
  src.connect(band).connect(this.squeal).connect(this.master);src.start()
 }
 mute(){if(this.ctx)this.master.gain.setTargetAtTime(0,this.ctx.currentTime,.025)}
 beep(freq:number,hit=false){
  const ctx=this.ctx
  if(!ctx)return
  const t=ctx.currentTime,osc=ctx.createOscillator(),env=ctx.createGain()
  osc.frequency.value=freq
  if(hit)osc.frequency.exponentialRampToValueAtTime(32,t+.14)
  env.gain.value=hit?.7:.23;env.gain.exponentialRampToValueAtTime(.001,t+.26)
  osc.connect(env).connect(this.master);osc.start();osc.stop(t+.28)
 }
 update(cars:Vehicle[],seated:boolean,volume:number){
  const ctx=this.ctx
  if(!ctx)return
  const t=ctx.currentTime,p=cars[0],dist=this.distances
  this.master.gain.setTargetAtTime(volume*.01,t,.035)
  for(let i=1;i<cars.length;i++)dist[i]=p.pos.distanceToSquared(cars[i].pos)
  for(let i=0;i<8;i++){
   const m=this.motors[i],v=cars[i]
   let closer=0
   if(i)for(let j=1;j<cars.length;j++)if(dist[j]<dist[i]||dist[j]===dist[i]&&j<i)closer++
   if(!v||(!i&&!seated)||closer>=3){m.gain.gain.setTargetAtTime(0,t,.04);continue}
   const hz=v.drive.rpm/30
   m.a.frequency.setTargetAtTime(hz,t,.025);m.b.frequency.setTargetAtTime(hz*.506,t,.025)
   m.gain.gain.setTargetAtTime((i?.035:.115)*(.48+v.gas),t,.03)
   if(i){
    this.d.subVectors(v.pos,p.pos)
    m.pan.positionX.value=-this.d.dot(p.left);m.pan.positionZ.value=-this.d.dot(p.forward)
   }
  }
  const volumeBySpeed = Math.min(1, p.speed / 24)
  const gravel = p.surface.includes(Surface.Gravel)
  const curb = p.surface.includes(Surface.Curb) || p.surface.includes(Surface.Sausage)
  this.crunch.gain.setTargetAtTime(gravel ? volumeBySpeed * .85 : 0, t, .04)
  this.rumble.gain.setTargetAtTime(curb ? volumeBySpeed * .2 : 0, t, .02)
  if (gravel && p.speed > 4 && t > this.nextStrike) {
    this.nextStrike = t + .14 + Math.random() * .6
    this.strike.gain.setValueAtTime(.4 * volumeBySpeed, t)
    this.strike.gain.exponentialRampToValueAtTime(.001, t + .045)
  }
  this.squeal.gain.setTargetAtTime(Math.min(.55,Math.max(0,p.slip-1.6)*.085),t,.03)
  if (p.impact > 1.25 && t - this.lastHit > .22) {
    this.lastHit = t
    this.beep(145, true)
    this.crash.gain.setValueAtTime(Math.min(1.5, p.impact * .14), t)
    this.crash.gain.exponentialRampToValueAtTime(.001, t + .35)
  }
 }
}
