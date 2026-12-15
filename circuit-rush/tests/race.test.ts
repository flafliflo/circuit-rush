import {expect,it} from 'vitest'
import {RaceManager} from '../src/race/RaceManager'
import {Checkpoints} from '../src/race/Checkpoints'
it('ignoriert Rückwärtsfahrt und ausgelassene Tore',()=>{
 const r=new Checkpoints(.99)
 r.update(.01,1,.01)
 r.update(.99,-1,1.6)
 expect(r.wrong).toBe(true)
 r.update(.02,1,.1)
 for(let i=3;i<=8;i++)r.update(i%8/8,1,.1)
 expect(r.laps).toBe(0)
 expect(r.wrong).toBe(false)
})
it('ordnet nach Fortschritt und dann nach Zielzeit',()=>{
 const race=new RaceManager(2,[.98,.99],2000)
 expect(race.player.position).toBe(2)
 for(const id of [0,1]){
  for(let j=0;j<=16;j++){
   race.time=j*5+id
   race.sample(id,j%8/8,1,.016)
  }
  race.rank()
  expect(race.player.position).toBe(1)
 }
 expect(race.player.best).toBe(40)
 expect(race.player.finish).toBe(80)
})