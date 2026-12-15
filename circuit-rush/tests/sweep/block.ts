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

const tr0=new Track(def)
const ts=Array.from({length:1000},(_,i)=>i/1000)
const apex=ts.sort((a,b)=>tr0.curvatureAt(b)-tr0.curvatureAt(a))[0]
const straight=ts.sort((a,b)=>score(a)-score(b))[0]
function score(t:number){return [-60,-30,0,30].reduce((s,x)=>s+tr0.curvatureAt(t+x/tr0.length),0)}
const out=[]
for(const t of [straight,apex,wrap(apex+35/tr0.length),...(!id?[.08]:[])]){
const {world,tr,line,scene}=setup()
const p=new Vehicle(world,tr,1,7),c=new Vehicle(world,tr,2,0,true)
new BotDriver(p,line,0)
const bot=new BotDriver(c,line,1),cr=new Crashes(world,scene,[p,c])
const start=wrap(t-45/tr.length)
p.place(t,line.offsets[line.index(t)]);c.place(start,line.offsets[line.index(start)])
for(let k=0;k<60;k++){for(const a of [p,c])a.control(0,0,1);cr.step();p.sync();c.sync()}
p.body.lockTranslations(true,true);p.body.lockRotations(true,true)
const pos=p.pos.clone(),v=Math.min(25,line.speeds[line.index(start)])
c.body.setLinvel(c.forward.clone().multiplyScalar(v),true);c.sync()
const resets=c.resets
let near=-1,pass=-1,slow=0,move=0,trace=[]
for(let k=1;k<=3600;k++){
 p.body.setTranslation(pos,true);p.body.setLinvel(new T.Vector3(),true);p.body.setAngvel(new T.Vector3(),true);p.body.resetForces(true);p.body.resetTorques(true);p.sync();bot.tick(0,false);cr.step();p.sync();c.sync()
 const gap=(c.t-t-Math.round(c.t-t))*tr.length
 move=Math.max(move,pos.distanceTo(p.pos))
 if(k%60===0)trace.push([gap,c.speed*3.6,tr.lateralOffset(c.pos,c.t),c.resets-resets])
 if(gap>=-12&&near<0)near=k
 if(c.speed*3.6<5)slow++
 if(gap>=5){pass=k;break}
}
out.push({t,v,near:near*dt,pass:pass>0?pass*dt:null,slow:slow*dt,resets:c.resets-resets,move,damage:c.damage.points,trace})
cr.dispose();world.free()
}
save('block',out)
})