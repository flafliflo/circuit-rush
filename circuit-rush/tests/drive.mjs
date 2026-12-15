import {registerHooks,stripTypeScriptTypes} from 'node:module'
import {readFileSync} from 'node:fs'
registerHooks({
 resolve(id,ctx,next){return next(id.startsWith('.')&&!id.endsWith('.js')?id+(id.endsWith('/tracks')?'/index.ts':'.ts'):id,ctx)},
 load(url,ctx,next){if(!url.endsWith('.ts'))return next(url,ctx)
 return {format:'module',shortCircuit:true,source:stripTypeScriptTypes(readFileSync(new URL(url),'utf8'),{mode:'transform'})}}
})
const {default:R}=await import('@dimforge/rapier3d-compat')
await R.init()
const {Scene}=await import('three')
const {Track}=await import('../src/world/Track')
const {buildTrack}=await import('../src/world/TrackBuilder')
const {Vehicle}=await import('../src/vehicle/Vehicle')
const {RacingLine}=await import('../src/ai/RacingLine')
const {BotDriver}=await import('../src/ai/BotDriver')
const {RaceManager}=await import('../src/race/RaceManager')
const track=new Track(), world=new R.World({x:0,y:-9.81,z:0}),line=new RacingLine(track)
console.log('meters',track.length, 'profile',Math.min(...line.speeds),Math.max(...line.speeds))
buildTrack(new Scene(),world,track)
const cars=Array.from({length:5},(_,i)=>new Vehicle(world,track,0x112233,i))
const bots=cars.map((c,i)=>new BotDriver(c,line,i))
const race=new RaceManager(3,cars.map(c=>c.t),track.length)
const max=cars.map(()=>0)
for(let i=0;i<60*Number(process.argv[2]||90);i++){
 for(const b of bots)i<90?b.car.control(0,0,1):b.tick()
 world.step()
 race.time=i/60
 for(let j=0;j<cars.length;j++){
  const c=cars[j];c.sync()
  race.sample(j,c.t,1,1/60)
  max[j]=Math.max(max[j],Math.abs(track.lateralOffset(c.pos,c.t)))
 }
 if(i%600===0)console.log(i/60,cars.map((c,j)=>[race.drivers[j].progress.toFixed(2),Math.round(c.speed*3.6),max[j].toFixed(1),c.resets-1].join('/')).join(' '))
}
console.log(race.drivers.map(r=>r.times))
world.free()
