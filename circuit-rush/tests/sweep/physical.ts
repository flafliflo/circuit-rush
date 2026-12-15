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

const out:any={coast:[],escape:[],repair:[]}
function finite(c:Vehicle){
 const values=[...c.pos.toArray(),...c.rot.toArray(),...c.velocity.toArray(),...Object.values(c.body.angvel()),...c.suspension,...c.tires.remaining,...c.tires.temperature,...c.damage.zones]
 for(const obj of [c,c.damage,c.tires,c.drive,c.pit])for(const v of Object.values(obj))if(typeof v==='number')values.push(v)
 if(!values.every(Number.isFinite))throw Error('nonfinite '+c.t)
}
function fixture(){
 const {world,tr,line,scene}=setup(),c=new Vehicle(world,tr,1,0),cr=new Crashes(world,scene,[c])
 function step(gas=0,brake=0,steer=0){c.control(steer,gas,brake,false,1,true,true);cr.step();c.sync();finite(c)}
 function close(){cr.dispose();world.free()}
 return {world,tr,line,c,cr,step,close}
}
for(const surface of [Surface.Gravel,Surface.Grass,Surface.Runoff]){
 const {tr,c,step,close}=fixture()
 const t=def.startT
 tr.surfaceAt=()=>surface
 c.place(t,0)
 for(let k=0;k<90;k++)step(0,1)
 c.body.setLinvel(tr.tangentAt(t).multiplyScalar(100/3.6),true);c.sync()
 let contact=0
 for(let k=0;k<60;k++){step();if(c.surface.every(x=>x===surface))contact++}
 out.coast.push({surface:Surface[surface],contact,v:c.speed*3.6,a:100/3.6-c.speed,damage:c.damage.points})
 close()
}
for(const zone of def.gravel){
 const {tr,c,step,close}=fixture()
 const t=(zone.from+zone.to)/2,d=(zone.side==='left'?1:-1)*(tr.width(t)/2+1+zone.depth*.4)
 c.place(t,d)
 for(let k=0;k<90;k++)step(0,1)
 const start=c.pos.clone(),contact=[...c.surface],r=c.resets
 let k=0
 while(c.pos.distanceTo(start)<10&&k<1800&&r===c.resets){step(1);k++}
 out.escape.push({t,d,contact,seconds:k/60,resets:c.resets-r,dist:c.pos.distanceTo(start),v:c.speed*3.6})
 close()
}
for(const crash of [false,true]){
 const {tr,c,world,cr,step,close}=fixture()
 if(crash){
 const p=new T.Vector3(0,500,0)
 c.body.setTranslation(p,true);c.body.setRotation(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),-Math.PI/2),true)
 c.body.setLinvel(new T.Vector3(0,0,120/3.6),true);c.sync()
 world.createCollider(R.ColliderDesc.cuboid(5,5,.5).setTranslation(0,500,3.5))
 for(let k=0;k<10;k++){cr.step();c.sync();finite(c)}
 }
 const before=[c.damage.points,c.damage.lost,c.model.wheels.filter(w=>!w.visible).length]
 const t=def.pitLane.boxT
 c.place(t,tr.pitCenter(t))
 c.pit.start(Compound.Medium,Repair.Full)
 let k=0
 while(c.pit.remaining&&k++<1000)step()
 for(let j=0;j<60;j++)step(0,1)
 const after=[c.damage.points,c.damage.lost,c.model.wheels.filter(w=>!w.visible).length,c.damage.toe,c.damage.power]
 const wheels=c.model.wheels.map((w,i)=>[c.controller.wheelRadius(i),c.controller.wheelMaxSuspensionTravel(i),c.controller.wheelFrictionSlip(i)])
 const p=c.pos.clone()
 for(let j=0;j<90;j++)step(1,0,j>=60?.25:0)
 out.repair.push({before,after,wheels,k,v:c.speed*3.6,dist:p.distanceTo(c.pos),yaw:c.body.angvel().y,damage:c.damage.points})
 close()
}
save('physical',out)
})