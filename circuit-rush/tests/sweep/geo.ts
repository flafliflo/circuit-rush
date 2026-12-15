import {Environment} from '../../src/world/Environment'
import {assets} from '../../src/render/Assets'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {readFileSync} from 'node:fs'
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
function save(name:string,data:any){writeFileSync((process.env.GEO_OUTPUT ?? 'tests/sweep/')+name+id+'.json',JSON.stringify(data,null,2));console.log(name,id,def.name,JSON.stringify(data).slice(0,800))}
let seed=4721+id
Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
function setup(){
 const world=new R.World({x:0,y:-9.81,z:0}),tr=new Track(def),line=new RacingLine(tr),scene=new T.Scene()
 buildTrack(scene,world,tr)
 return {world,tr,line,scene}
}
R.init().then(async()=>{

const materials=new Map()
for(const name of ['pine_trees','traffic_cone','tire_stack']){
 const b=readFileSync('public/assets/models/'+name+'.glb')
 const g=(await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'')).scene
 g.traverse((m:any)=>{if(m.isMesh){Object.setPrototypeOf(m,T.Mesh.prototype);materials.set(m.material,name)}})
 assets.models.set(name,g)
}
globalThis.document={createElement:()=>({getContext:()=>({fillText(){},fillRect(){}})})} as any
const tr=new Track(def),scene=new T.Scene()
new Environment(scene,{} as any,tr)
const {scene:road,world}=setup()
const gate=road.children.find(o=>o.isGroup&&o.position.distanceTo(tr.pointAt(def.startT))<.01)!
gate.name='Tor';scene.add(gate)
scene.updateMatrixWorld()
const n=Math.ceil(tr.length/.1)
const slices=Array.from({length:n},(_,i)=>{
 const t=i/n,p=tr.pointAt(t),l=tr.left(t),w=tr.width(t)/2
 return {t,p,l,w,a:tr.barrier(t,-1),b:tr.barrier(t,1)}
})
const counts:any={},hits:any={},types:any={}
scene.traverse((m:any)=>{
 if(m.isSky||m.scale.x>400||!m.isMesh||m.geometry.type==='PlaneGeometry'&&m.geometry.parameters.width!==12||m.type==='Sky'||m.geometry.parameters?.radius===16)return
 const g=m.geometry;g.computeBoundingBox()
 for(let i=0;i<(m.isInstancedMesh?m.count:1);i++){
 const M=new T.Matrix4()
 if(m.isInstancedMesh)m.getMatrixAt(i,M)
 M.premultiply(m.matrixWorld)
 const base=new T.Vector3().setFromMatrixPosition(M)
 const scale=new T.Vector3().setFromMatrixScale(M)
 let kind=materials.get(m.material)||g.type
 if(m.parent===gate){if(scale.y<3)continue;kind='Tor'}
 else if(m.parent.isGroup&&g.type==='BoxGeometry')kind='Paddock'
 else if(g.type==='BoxGeometry')kind=scale.y>30?'City':scale.x<.4?'Mast':scale.y<1.5&&scale.x<3?'Licht':scale.z>23&&scale.x<4?'Hecke':'Haus'
 if(def.id==='desert'&&m.isInstancedMesh&&[320,2240].includes(m.count))kind='Palme'
 if(kind==='PlaneGeometry')kind='Banner'
 const index=kind==='Palme'&&m.count===2240?Math.floor(i/7):i
 const key=kind+((materials.has(m.material)||kind==='Palme')?'':m.id+'-')+index
 ;(counts[kind]??=new Set()).add(key)
 const pts=[]
 for(let j=0;j<8;j++)pts.push(new T.Vector3(...['x','y','z'].map((k,b)=>g.boundingBox[j&(1<<b)?'max':'min'][k])).applyMatrix4(M))
 const box=new T.Box3().setFromPoints(pts)
 const edges=[]
 for(let j=0;j<8;j++)for(let bit of [1,2,4])if(!(j&bit))edges.push([j,j|bit])
 for(const {t,p,l,w,a,b} of slices){
 const r=Math.max(a,b)
 if(p.x+r<box.min.x||p.x-r>box.max.x||p.z+r<box.min.z||p.z-r>box.max.z)continue
 const q=pts.map(v=>(v.x-p.x)*l.z-(v.z-p.z)*l.x)
 if(Math.min(...q)>0||Math.max(...q)<0)continue
 const ds=pts.map(v=>(v.x-p.x)*l.x+(v.z-p.z)*l.z)
 let lo=Infinity,hi=-Infinity
 for(const [j,k] of edges)if(q[j]*q[k]<=0){
 const d=ds[j]+(ds[k]-ds[j])*(q[j]===q[k]?0:q[j]/(q[j]-q[k]))
 lo=Math.min(lo,d);hi=Math.max(hi,d)
 }
 for(const side of [-1,1]){
 const limit=side>0?b:a,min=Math.max(0,side>0?lo:-hi),max=Math.min(limit,side>0?hi:-lo)
 if(min>max||min===max&&kind!=="Banner")continue
 const h=hits[key]??={kind,index,depth:0,zones:{},anchor:tr.lateralOffset(base),at:tr.closestT(base)}
 if(limit-min>h.depth)Object.assign(h,{depth:limit-min,t,d:min*side,y:box.min.y-tr.offset(t,min*side).y})
 for(const d of [min,Math.max(min,w+.0001),Math.max(min,w+1.0001)])if(d<max||d===max&&kind==="Banner"){
 const z=d>w&&d<=w+7.5&&tr.pitRoad(t,side)?'Pit':Surface[tr.surfaceAt(t,d*side)]
 h.zones[z]=true
 }
 }
 }
 if(hits[key]&&materials.has(m.material)){
 const h=hits[key],v=new T.Vector3()
 for(let j=0;j<g.attributes.position.count;j++){
 v.fromBufferAttribute(g.attributes.position,j).applyMatrix4(M)
 const t=tr.closestT(v),d=tr.lateralOffset(v,t),depth=tr.barrier(t,d)-Math.abs(d)
 if(depth>0&&Math.abs(d)<=tr.width(t)/2+7.5){
 const y=v.y-tr.offset(t,d).y,z=Math.abs(d)<=tr.width(t)/2?"road":tr.pitRoad(t,d)?"pit":"other"
 if(y>=0&&y<=1.5&&(!h[z]||Math.abs(h[z].d)>Math.abs(d)))h[z]={t,d,y}
 }
 if(depth>0&&depth>(h.vertex?.depth||0))h.vertex={depth,t,d,y:v.y-tr.offset(t,d).y,s:Surface[tr.surfaceAt(t,d)]}
 }
 }
 }
})
save('geo',{counts:Object.fromEntries(Object.entries(counts).map(([k,s]:any)=>[k,s.size])),hits:Object.values(hits).sort((a:any,b:any)=>b.depth-a.depth)})
// The start gantry and advertising panels are intentional track fixtures.
const intrusions = Object.values(hits).filter((h:any) => !['Tor','Banner'].includes(h.kind))
if (intrusions.length) {
 console.error(def.id, [...new Set(intrusions.map((h:any)=>h.kind))])
 process.exitCode=1
}
world.free()
})