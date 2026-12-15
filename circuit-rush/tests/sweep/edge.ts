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

const {world,tr}=setup()
world.step()
const N=2*Math.ceil(tr.length/5),out:any={n:N,tests:0,miss:[],widths:[]}
for(const side of [-1,1])for(let i=0;i<N;i++){
 const end=(k:number)=>tr.offset(k/N,side*tr.barrier(k/N,side))
 const a=end(i),b=end(i+1)
 if(!id&&side<0&&i/N>.238&&i/N<.25)out.widths.push([i/N,tr.barrier(i/N,side)])
 const dir=b.clone().sub(a).normalize()
 const inward=new T.Vector3(-dir.z,0,dir.x).normalize().multiplyScalar(side)
 for(let j=0,n=Math.ceil(a.distanceTo(b)*2);j<n;j++){
 const p=a.clone().lerp(b,(j+.5)/n).addScaledVector(inward,1)
 p.y+=2;out.tests++
 if(!world.castRay(new R.Ray(p,new T.Vector3(0,-1,0)),4,true)){
 const t=tr.closestT(p),d=tr.lateralOffset(p,t)
 out.miss.push({t,d,i,side,depth:tr.barrier(t,d)-Math.abs(d)})
 }
 }
}
save('edge',out);world.free()
})