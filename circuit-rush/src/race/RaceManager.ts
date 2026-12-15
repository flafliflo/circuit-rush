import { wrap } from '../world/Track'
import {Checkpoints} from './Checkpoints'

export class Racer extends Checkpoints {
 times:number[]=[]
 finish=Infinity
 best=Infinity
 lapStart=0
 position=0
 gap=0
 constructor(public id:number,public name:string,t:number){super(t)}
}
export function compare(a:Racer,b:Racer){
 return a.finish-b.finish || b.progress-a.progress || a.id-b.id
}
export class RaceManager {
 time=0
 countdown=3
 drivers:Racer[]
 order:Racer[]
 constructor(public laps:number,starts:number[],public length:number, public startT = 0){
  this.drivers=starts.map((t,i)=>new Racer(i,['Du','Mila','Leon','Noah','Emil','Lina','Alex','Jule'][i],wrap(t - startT)))
  this.order=this.drivers.slice()
  this.rank()
 }
 advance(dt:number){
  if(this.countdown>0)this.countdown=Math.max(0,this.countdown-dt)
  else this.time+=dt
 }
 get player(){return this.drivers[0]}
 sample(id:number,t:number,dot:number,dt:number){
  const r=this.drivers[id]
  if(isFinite(r.finish))return
  if(r.update(wrap(t - this.startT),dot,dt)){
   const lap=this.time-r.lapStart
   r.times.push(lap)
   r.best=Math.min(r.best,lap)
   r.lapStart=this.time
   if(r.laps===this.laps)r.finish=this.time
  }
 }
 rank(){
  for(let i=1;i<this.order.length;i++){
   const current=this.order[i]
   let j=i
   while(j>0&&compare(current,this.order[j-1])<0){this.order[j]=this.order[j-1];j--}
   this.order[j]=current
  }
  for(let i=0;i<this.order.length;i++){
   const r=this.order[i]
   r.position=i+1
   r.gap=i?Math.max(0,this.order[i-1].progress-r.progress)*this.length:0
  }
 }
}
