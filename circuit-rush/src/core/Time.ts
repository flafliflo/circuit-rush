export const dt=1/60
export class Time {
 private last=0
 private debt=0
 advance(now:number,step:()=>void){
  this.debt+=Math.min(.2,(now-this.last)*.001)
  this.last=now
  while(this.debt>=dt){step(); this.debt-=dt}
  return this.debt/dt
 }
}