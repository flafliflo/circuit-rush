// Startüberfahrt schaltet die acht Sektoren frei. Rückwärts überquerte
// Grenzen geben keinen Fortschritt, auch beim Wechsel von 0 auf 1.
export class Checkpoints {
 next=0
 laps=0
 wrongTime=0
 private distance:number
 constructor(public t:number){
  this.distance=t>.5?t-1:t
  if(t===0)this.next=1
 }
 get progress(){return Math.min(this.distance,this.laps+this.next/8)}
 get wrong(){return this.wrongTime>=1.5}
 update(t:number,dot:number,dt:number){
  this.wrongTime=dot<-.5?this.wrongTime+dt:0
  let delta=t-this.t
  this.t=t
  delta-=Math.round(delta)
  const before=this.distance
  this.distance+=delta
  if(delta<=0||delta>.125001)return false
  const target=this.next/8
  let previous=t-delta
  if(target===1 && previous<0) previous+=1
  if(previous>=target||previous+delta+1e-9<target||before+delta+1e-9<this.laps+target)return false
  if(++this.next<=8)return false
  this.laps++
  this.next=1
  this.distance=this.laps+t
  return true
 }
}