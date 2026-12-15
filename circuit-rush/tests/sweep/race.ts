import {tracks} from '../../src/tracks'
import R from '@dimforge/rapier3d-compat'
import * as T from 'three'
import {Track,Surface,wrap} from '../../src/world/Track'
import {buildTrack} from '../../src/world/TrackBuilder'
import {Crashes} from '../../src/vehicle/Crashes'
import {Vehicle} from '../../src/vehicle/Vehicle'
import {BotDriver} from '../../src/ai/BotDriver'
import {RacingLine} from '../../src/ai/RacingLine'
import {RaceManager} from '../../src/race/RaceManager'
import {WearMode,Compound} from '../../src/vehicle/Tires'
import {Repair} from '../../src/vehicle/PitStop'
import {writeFileSync} from 'node:fs'
const id=+process.argv[2],def=tracks[id],dt=1/60
function save(name:string,data:any){writeFileSync('tests/sweep/'+name+id+'.json',JSON.stringify(data,null,2));console.log(name,id,def.name,JSON.stringify(data).slice(0,800))}
let seed=4721+id
Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
function setup(){
 const world=new R.World({x:0,y:-9.81,z:0}),tr=new Track(def),line=new RacingLine(tr),scene=new T.Scene()
 buildTrack(scene,world,tr)
 return {world,tr,line,scene}
}
R.init().then(async()=>{

const {world,tr,line,scene}=setup()
const bots=Array.from({length:7},(_,i)=>new BotDriver(new Vehicle(world,tr,1,i,true),line,i+1))
const cars=bots.map(b=>b.car),cr=new Crashes(world,scene,cars),r=new RaceManager(3,cars.map(c=>c.t),tr.length,def.startT)
const stats=cars.map(c=>{c.tires.mode=WearMode.Fast;return {resets:0,pits:0,slow:0,max:0,frames:0,bad:0,below:0,events:[] as any[]}})
for(let k=0;k<60*600;k++){
 r.time+=dt
 bots.forEach((b,i)=>b.tick(0,false,isFinite(r.drivers[i].finish)))
 cr.step()
 cars.forEach((c,i)=>{
 c.sync()
 const s=stats[i],d=r.drivers[i]
 if(!Number.isFinite(c.pos.lengthSq()))s.bad++
 if(isFinite(d.finish))return
 if(c.pos.y < -10)s.below++
 if(c.pit.remaining&&!s["active"])s.pits++;s["active"]=!!c.pit.remaining
 if(c.pit.serviced&&!s['done']){s['services']=(s['services']||0)+1}
 s['done']=c.pit.serviced
 if(c.resets-1>s.resets){s.events.push([r.time,c.t,c.damage.points]);s.resets++}
 if(!c.pit.remaining&&c.speed*3.6<5){
 s.frames++;if(s.frames%60===1)s.events.push({time:r.time,t:c.t,d:tr.lateralOffset(c.pos,c.t),v:c.speed,damage:c.damage.points,surface:[...c.surface],near:cars.map(a=>a.pos.distanceTo(c.pos)),pit:c.pit.limited});if(s.frames===181)s.slow+=181;else if(s.frames>181)s.slow++
 s.max=Math.max(s.frames,s.max)
 }else s.frames=0
 r.sample(i,c.t,c.speed>1?c.forward.dot(tr.tangentAt(c.t,new T.Vector3()))*Math.sign(c.signed):0,dt)
 })
 if(r.drivers.every(d=>isFinite(d.finish)))break
}
save('race',stats.map((s,i)=>({...s,finish:r.drivers[i].finish,laps:r.drivers[i].laps,t:cars[i].t,damage:cars[i].damage.points})))
cr.dispose();world.free()
})