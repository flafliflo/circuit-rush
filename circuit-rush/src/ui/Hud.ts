import { MapProjection } from './MapProjection'
import {Track} from '../world/Track'
import {Vehicle} from '../vehicle/Vehicle'
import {RaceManager} from '../race/RaceManager'
import {format} from './Menus'
export class Hud {
 root=document.createElement('aside')
 map=document.createElement('canvas')
 route=new Path2D()
 colors=new Map<number,string>()
 private ctx=this.map.getContext('2d')!
 private needle!:SVGElement
 private revs!:HTMLProgressElement
 private speed=-1
 private gear=-2
 private elapsed=-1
 private pos=-1
 private round=-1
 private lastRace?:RaceManager
 private projection: MapProjection
 constructor(track:Track){
  const view = this.projection = new MapProjection(track)
  this.root.innerHTML=`<div class="score panel"><small>Position</small><b></b><small>Runde</small><b></b></div>
   <div class="times panel"></div><div class="hint"></div><strong></strong>
   <div class="meter panel"><svg viewBox="0 0 200 148">
   <path d="M23 142 A87 87 0 1 1 177 142" stroke="#ffffff55" fill="none" stroke-width="9" stroke-dasharray="3 6"/>
   <path id="needle" d="M100 98 L12 101 L100 104" fill="var(--lime)"/></svg><div><em></em> <span></span><small> km/h</small></div><progress max="7500"></progress></div>`
  this.needle=this.root.querySelector('#needle')!
  this.revs=this.root.querySelector('progress')!
  this.map.width=this.map.height=320
  for(const p of track.samples)this.route.lineTo(view.x(p.x),view.y(p.z))
  this.route.closePath()
  this.root.append(this.map)
  document.body.append(this.root)
 }
 draw(cars:Vehicle[],race:RaceManager,hint:string,count:string,seated:boolean){
  const c=cars[0],p=race.player,s=Math.round(c.speed*3.6),el=this.root.children
  if(race!==this.lastRace){
   this.lastRace=race;this.pos=this.round=this.elapsed=-1
   for(const car of cars)this.colors.set(car.color,'#'+car.color.toString(16).padStart(6,'0'))
  }
  if(this.pos!==p.position){this.pos=p.position;el[0].children[1].textContent=p.position+'/'+cars.length}
  if(this.round!==p.laps){this.round=p.laps;el[0].children[3].textContent=Math.min(p.laps+1,race.laps)+'/'+race.laps}
  const tenth=Math.floor(race.time*10)
  if(this.elapsed!==tenth){
   this.elapsed=tenth
   el[1].textContent='Aktuell    '+format(race.time-p.lapStart)+'\nLetzte    '+format(p.times.at(-1)??Infinity)+'\nBeste    '+format(p.best)+(p.position>1?'\nAbstand    '+Math.round(p.gap)+' m':'')
  }
  if(p.wrong)hint='Falsche Richtung!'
  if(el[2].textContent!==hint)el[2].textContent=hint
  if(el[3].textContent!==count)el[3].textContent=count
  const meter=el[4] as HTMLElement
  if(meter.hidden===seated)meter.hidden=!seated
  if(this.speed!==s){
   this.speed=s
   this.needle.setAttribute('transform','rotate('+(-28+Math.min(236,s*.82))+' 100 101)')
   meter.children[1].children[1].textContent=String(s)
  }
  if(this.gear!==c.drive.gear){
   this.gear=c.drive.gear;meter.children[1].children[0].textContent=this.gear<0?'R':String(this.gear)
  }
  this.revs.value=c.drive.rpm
  const ctx=this.ctx
  ctx.clearRect(0,0,320,320)
  ctx.lineWidth=13;ctx.strokeStyle='#101722';ctx.stroke(this.route)
  ctx.lineWidth=6;ctx.strokeStyle='#fff';ctx.stroke(this.route)
  for(let i=cars.length-1;i>=0;i--){
   const car=cars[i]
   ctx.beginPath();ctx.arc(this.projection.x(car.pos.x),this.projection.y(car.pos.z),i?7:11,0,Math.PI*2)
   ctx.strokeStyle=i?'#101722':'white';ctx.lineWidth=3;ctx.stroke()
   ctx.fillStyle=this.colors.get(car.color)!
   ctx.fill()
  }
 }
}
