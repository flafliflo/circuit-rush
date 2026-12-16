import { weatherNames } from '../world/Weather'
import { compounds } from '../vehicle/Tires'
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
 private damage=document.createElement('div')
 private service=document.createElement('progress')
 private bars=Array.from({length:4},()=>document.createElement('progress'))
 private letter=document.createElement('b')
 private lastDamage=-1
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
  this.damage.className='damage panel'
  this.damage.innerHTML=`<svg viewBox="0 0 58 92" role="img" aria-label="Schaden und Reifen">
   <path d="M11 27V12Q11 3 20 3H38Q47 3 47 12V27L38 23H20Z"/>
   <path d="M11 66L20 70H38L47 66V81Q47 89 39 89H19Q11 89 11 81Z"/>
   <path d="M11 30L19 27V66L11 62Z"/><path d="M47 30L39 27V66L47 62Z"/>
   <rect x="50" y="15" width="7" height="18" rx="3"/><rect x="1" y="15" width="7" height="18" rx="3"/>
   <rect x="50" y="60" width="7" height="18" rx="3"/><rect x="1" y="60" width="7" height="18" rx="3"/>
   <rect x="22" y="34" width="14" height="24" rx="4" fill="#8592a4"/>
  </svg>`
  this.service.className='service'
  this.service.hidden=true
  this.service.setAttribute('aria-label','Boxenstopp')
  this.damage.append(this.letter)
  for(let i=0;i<4;i++){
   const bar=this.bars[i]
   bar.className='tread '+(i%2?'left':'right')+(i<2?' front':' rear')
   bar.setAttribute('aria-label','Restprofil '+(i<2?'vorne ':'hinten ')+(i%2?'links':'rechts'))
   this.damage.append(bar)
  }
  this.root.append(this.map,this.damage,this.service)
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
   el[1].textContent=weatherNames[c.track.weather?.kind ?? 0]+'\nAktuell    '+format(race.time-p.lapStart)+'\nLetzte    '+format(p.times.at(-1)??Infinity)+'\nBeste    '+format(p.best)+(p.position>1?'\nAbstand    '+Math.round(p.gap)+' m':'')
  }
  const {pit,tires}=c
  if(pit.limited) {
   const distance=Math.round(c.track.boxDistance-c.track.pitDistance(c.t))
   hint=pit.serviced||distance < -4?'BOX · 80 km/h':distance<=4?'BOX · 80 km/h · Halten':'BOX · 80 km/h · '+distance+' m'
  }
  if(this.service.hidden!==!pit.remaining)this.service.hidden=!pit.remaining
  if(pit.remaining){
   this.service.value=1-pit.remaining/pit.duration
   hint='BOX · 80 km/h · Service '+pit.remaining.toFixed(1)+' s'
  }
  const spec=compounds[tires.compound]
  if(this.letter.textContent!==spec.name[0])this.letter.textContent=spec.name[0]
  for(let i=0;i<4;i++){
   const bar=this.bars[i],temp=tires.temperature[i]
   const state=temp<spec.min?'cold':temp>spec.max?'hot':'warm'
   if(bar.dataset.state!==state)bar.dataset.state=state
   const value=Math.round(tires.remaining[i]*100)/100
   if(bar.value!==value)bar.value=value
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
  const d=c.damage
  const hidden=!seated
  if(this.damage.hidden!==hidden)this.damage.hidden=hidden
  let status=d.flats|(d.lost<<4)|(d.mode<<8)
  for(let i=0;i<4;i++)status=status*3+(d.zones[i]>=60?2:d.zones[i]>=25?1:0)
  if(status!==this.lastDamage){
   this.lastDamage=status
   const shapes=this.damage.children[0].children
   for(let i=0;i<4;i++){
    shapes[i].setAttribute('fill',!d.mode?'#8592a4':d.zones[i]>=60?'#ff4949':d.zones[i]>=25?'#ffc736':'#68e999')
    shapes[4+i].setAttribute('fill',d.lost&(1<<i)?'#35191c':d.flats&(1<<i)?'#ff4949':'#bac6d6')
   }
  }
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
