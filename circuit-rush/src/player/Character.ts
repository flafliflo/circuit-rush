import R from '@dimforge/rapier3d-compat'
import {Group,Vector3 as V} from 'three'
import {box} from '../world/TrackBuilder'
import {dt} from '../core/Time'
import type {Input} from '../core/Input'
export class Character {
 model=new Group()
 suit=new Group()
 body:R.RigidBody
 collider:R.Collider
 controller:R.KinematicCharacterController
 pos=new V()
 prev=new V()
 move=new V()
 vy=0
 phase=0
 constructor(public world:R.World,color:number){
  this.body=world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased())
  this.collider=world.createCollider(R.ColliderDesc.capsule(.55,.35).setCollisionGroups(0x0004ffff),this.body)
  this.controller=world.createCharacterController(.015)
  this.controller.enableSnapToGround(.22)
  this.controller.enableAutostep(.25,.18,false)
  this.controller.setMaxSlopeClimbAngle(.8)
  this.model.add(this.suit)
  const dark=0x121c2c
  box(this.suit,dark,0,.09,0,.48,.68,.34)
  box(this.suit,color,0,.68,0,.44,.44,.47)
  box(this.suit,dark,0,.69,.1,.46,.17,.32)
  box(this.suit,color,0,.35,0,.53,.15,.36)
  for(const s of [-1,1]){
   box(this.suit,dark,s*.13,-.56,0,.2,.67,.26)
   box(this.suit,color,s*.31,.04,0,.14,.59,.24)
  }
 }
 park(){
  this.model.visible=false
  this.collider.setEnabled(false)
  this.move.set(0,-1000,0)
  this.body.setTranslation(this.move,true)
  this.body.setNextKinematicTranslation(this.move)
  this.body.setEnabled(false)
 }
 show(p:V){
  this.body.setEnabled(true);this.body.setTranslation(p,true);this.body.setNextKinematicTranslation(p)
  this.collider.setEnabled(true)
  this.prev.copy(p);this.pos.copy(p);this.model.position.copy(p);this.model.visible=true;this.vy=0
 }
 walk(input:Input){
  const d=this.move.set(input.steer,0,input.walk).clampLength(0,1).multiplyScalar(input.sprint?7:3.6)
  const x=d.x,z=d.z,a=input.yaw
  d.x=x*Math.cos(a)+z*Math.sin(a);d.z=z*Math.cos(a)-x*Math.sin(a)
  if(d.lengthSq()>.01){this.model.rotation.y=Math.atan2(d.x,d.z);this.phase+=dt*d.length()*2.7}
  this.suit.position.y=.035*Math.abs(Math.sin(this.phase))
  for(let i=4;i<8;i++)this.suit.children[i].rotation.x=(i===4||i===7?1:-1)*Math.sin(this.phase)*Math.min(.5,d.length()*.12)
  if(this.controller.computedGrounded())this.vy=input.pressed('Space')?5:-.4
  this.vy-=dt*12;d.y=this.vy;d.multiplyScalar(dt)
  this.controller.computeColliderMovement(this.collider,d)
  this.prev.copy(this.pos);this.pos.add(this.controller.computedMovement())
  this.body.setNextKinematicTranslation(this.pos)
 }
 dispose(){
  this.model.removeFromParent();this.world.removeCharacterController(this.controller);this.world.removeRigidBody(this.body)
 }
}