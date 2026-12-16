import {it,expect,vi} from 'vitest'
import R from '@dimforge/rapier3d-compat'
import {preset, saveLibrary} from '../src/garage/Design'
import {Game} from '../src/core/Game'
import type {Vehicle} from '../src/vehicle/Vehicle'
import type {RaceManager} from '../src/race/RaceManager'
import type {Input} from '../src/core/Input'

// Nur Browser-Schnittstellen ersetzen. Das Spiel, die Strecke und Rapier laufen zusammen.
vi.mock('three',async importOriginal=>{
 const three=await importOriginal<typeof import('three')>()
 return {...three,WebGLRenderer:class {
  domElement={}
  shadowMap={}
  setSize(){}
  setPixelRatio(){}
  setAnimationLoop(){}
  render(){}
 }}
})
vi.mock('../src/audio/EngineSound',()=>({EngineSound:class {
 start(){} mute(){} beep(){} update(){}
}}))
vi.mock('../src/ui/Hud',()=>({Hud:class { root={hidden:true,remove(){}};draw(){} }}))
it('sperrt Frühstarts, pausiert, fährt, setzt zurück und zeigt das Ergebnis',async()=>{
 await R.init()
 const canvas={getContext:()=>({fillRect(){},fillText(){}})}
 vi.stubGlobal('window',{performance,addEventListener(){}})
 vi.stubGlobal('document',{body:{prepend(){}},querySelector:()=>({}),createElement:()=>canvas,addEventListener(){}})
 vi.stubGlobal('innerWidth',1200);vi.stubGlobal('innerHeight',800);vi.stubGlobal('devicePixelRatio',1)
 vi.stubGlobal('navigator',{getGamepads:()=>[]})
 const storage = new Map<string,string>()
 vi.stubGlobal('localStorage',{getItem:(key:string)=>storage.get(key),setItem:(key:string,value:string)=>storage.set(key,value)})
 saveLibrary({v:1,active:1,slots:[0,1].map(i=>({design:preset(i),preview:''}))})
 const game=new Game() as unknown as {
  action:(s:string)=>void,tick:()=>void,pause:()=>void,state:string,
  menus:{selected:number,settings:{weather:number},root: {innerHTML:string,querySelector:()=>{value:string}}},track:{definition:{id:string}},cars:Vehicle[],race:RaceManager,input:Input,world:R.World
 }
 const step=(n:number)=>{while(n-->0)game.tick()}
 const press=(code:string)=>window.onkeydown!({code,preventDefault(){}} as KeyboardEvent)
 try{
  expect(game.state).toBe('MainMenu')
  game.action('start')
  expect(game.state).toBe('Paddock')
  expect(game.cars).toHaveLength(6)
  expect(game.cars[0].color).toBe(parseInt(preset(1).paint.slice(1),16))
  step(60)
  const car=game.cars[0],z=car.pos.z
  press('KeyE');game.input.gas=1;step(60)
  expect(game.state).toBe('Countdown')
  game.pause()
  const before=game.race.countdown
  step(100);expect(game.race.countdown).toBe(before)
  game.action('resume');step(140)
  expect(car.pos.z).toBeCloseTo(z,1)
  step(110)
  expect(game.state).toBe('Racing')
  expect(car.signed).toBeGreaterThan(5)
  press('KeyR');step(1)
  expect(car.speed).toBeLessThan(1)
  game.input.gas=0
  press('KeyE');step(30)
  const time=game.race.time
  step(60);expect(game.race.time-time).toBeCloseTo(1)
  press('KeyE');step(60)
  const box=car.track.definition.pitLane.boxT
  car.place(box,car.track.pitCenter(box))
  step(1)
  expect(game.menus.root.innerHTML).toContain('Reifen + Aero')
  game.pause()
  game.action('resume')
  expect(game.menus.root.innerHTML).toContain('Reifen + Aero')
  game.menus.root.querySelector=()=>({value:'2'})
  game.action('service-0')
  game.input.gas=1
  step(149)
  expect(car.pit.remaining).toBeGreaterThan(0)
  expect(car.speed).toBeLessThan(1)
  step(1)
  expect(car.pit.serviced).toBe(true)
  expect(car.tires.compound).toBe(2)
  game.input.gas=0
  // Durch die Sektoren versetzen, die echte Zielüberfahrt aus dem letzten Sektor prüfen.
  for(let i=1;i<=48;i++){car.place(i%16/16+.0001);step(1)}
  expect(game.state).toBe('Finished')
  expect(game.race.player.times).toHaveLength(3)
  game.action('home')
  expect(game.state).toBe('MainMenu')
  for (const [index, id] of ['speed','street','mountain','country','desert','coast'].entries()) {
    game.menus.selected = index + 1
    game.action('home')
    expect(game.track.definition.id).toBe(id)
    game.menus.settings.weather = index + 1
    game.action('start')
    const weather = game.cars[0].track.weather!
    expect(weather.kind).toBeLessThan(6)
    if (index < 5) expect(weather.kind).toBe(index + 1)
    step(30)
    press('KeyE')
    step(60)
    expect(game.state).toBe('Countdown')
  }
 }finally{game.world.free();vi.unstubAllGlobals()}
},60000)
