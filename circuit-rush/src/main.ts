import R from '@dimforge/rapier3d-compat'
import { Game } from './core/Game'
import { loadAssets } from './render/Assets'

Promise.all([R.init(), loadAssets()]).then(() => {
  const game = new Game()
  // Dev-only handle for manual browser testing; stripped from production builds.
  if (import.meta.env.DEV) Object.assign(window, { __game: game })
})
