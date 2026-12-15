import {expect,it} from 'vitest'
import {Track,wrap} from '../src/world/Track'
const tr=new Track()
it('schließt den Kurs und hält die Länge ein',()=>{
 expect(tr.length).toBeGreaterThan(1800)
 expect(tr.length).toBeLessThan(2200)
 expect(tr.pointAt(1)).toEqual(tr.pointAt(0))
 expect(tr.tangentAt(0).length()).toBeCloseTo(1)
 expect(tr.curvatureAt(.002)).toBeLessThan(.005)
})
it('projiziert links und rechts einschließlich Start/Ziel',()=>{
 for(let i=0;i<100;i++){
  const t=i/100,d=i%2?6:-6,p=tr.offset(t,d)
  expect(wrap(tr.closestT(p)-t+.5)).toBeCloseTo(.5,4)
  expect(tr.lateralOffset(p)).toBeCloseTo(d,2)
 }
})