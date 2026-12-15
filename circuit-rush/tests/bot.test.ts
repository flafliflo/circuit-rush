import {it,expect} from 'vitest'
import {pursuit,SpeedPI} from '../src/ai/BotDriver'
import {limitSpeeds} from '../src/ai/RacingLine'
it('lenkt symmetrisch mit kleinerem Winkel bei größerem Vorausblick',()=>{
 expect(pursuit(.5,8)).toBe(-pursuit(-.5,8))
 expect(pursuit(.5,16)).toBeLessThan(pursuit(.5,8))
})
it('begrenzt den Regler und bremst bei Überschreitung',()=>{
 const pi=new SpeedPI()
 expect(pi.update(20)).toBe(1)
 expect(pi.update(-1)).toBe(0)
 expect(pi.update(-5)).toBe(-1)
})
it('begrenzt Bremsen und Beschleunigen über die Naht',()=>{
 const speeds=limitSpeeds(new Float64Array([10,80,80,80]),1)
 expect(speeds[3]**2).toBeCloseTo(118)
 expect(speeds[1]**2).toBeCloseTo(110)
})