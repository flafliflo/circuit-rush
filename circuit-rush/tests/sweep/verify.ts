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
world.step()
const misses:any[]=[]
for(let i=0;i<tr.length*2;i++){
 const t=i/(tr.length*2)
 for(const d of [0,...[-1,1].map(s=>s*(tr.barrier(t,s)-2))]){
 const p=tr.offset(t,d);p.y+=2
 const hit=world.castRay(new R.Ray(p,new T.Vector3(0,-1,0)),4,true)
 if(!hit)misses.push({t,d,s:Surface[tr.surfaceAt(t,d)]})
 }
}
const real=[]
for(const s of [Surface.Grass,Surface.Gravel,Surface.Runoff]){
 let best=Infinity,at=0,lane=0
 for(let j=0;j<2000;j++)for(const side of [-1,1]){
 const t=j/2000,d=side*(tr.width(t)/2+Math.min(10,(tr.barrier(t,side)-tr.width(t)/2+1)/2))
 if([-3,0,5,11,17,20].some(x=>{
 const u=wrap(t+x/tr.length)
 return tr.pitRoad(u,d)||tr.surfaceAt(u,d)!==s||tr.barrier(u,d)<Math.abs(d)+1.5
 }))continue
 const score=tr.curvatureAt(t)+tr.curvatureAt(t+10/tr.length)+Math.abs(tr.tangentAt(t).y)
 if(score<best){best=score;at=t;lane=d}
 }
 if(!lane)continue
 const c=new Vehicle(world,tr,1,0),cr=new Crashes(world,scene,[c])
 c.place(at,lane)
 for(let k=0;k<90;k++){c.control(0,0,1);cr.step();c.sync()}
 c.body.setLinvel(tr.tangentAt(at).multiplyScalar(100/3.6),true);c.sync()
 let contact=0
 for(let k=0;k<30;k++){c.control(0,0,0);cr.step();c.sync();if(c.surface.every(x=>x===s))contact++}
 real.push({s:Surface[s],at,lane,a:2*(100/3.6-c.speed),contact,damage:c.damage.points})
 cr.dispose();c.dispose()
}
const pocket:any=[]
if(!id)for(const mode of ['gas','bot']){
 const c=new Vehicle(world,tr,1,0,true),cr=new Crashes(world,scene,[c])
 c.place(.244,-20)
 const b=new BotDriver(c,line,1),r=c.resets
 for(let k=0;k<90;k++){c.control(0,0,1);cr.step();c.sync()}
 const p=c.pos.clone()
 for(let k=1;k<=1800;k++){
 if(mode==='gas')c.control(0,1,0);else b.tick()
 cr.step();c.sync()
 if(k%60===0)pocket.push({mode,k,t:c.t,d:tr.lateralOffset(c.pos,c.t),dist:c.pos.distanceTo(p),v:c.speed,r:c.resets-r})
 }
 cr.dispose();c.dispose()
}
save('verify',{length:tr.length,misses,real,pocket})
world.free()
})