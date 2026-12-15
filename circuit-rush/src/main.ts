import R from '@dimforge/rapier3d-compat'
import { Game } from './core/Game'
import { loadAssets } from './render/Assets'

Promise.all([R.init(), loadAssets()]).then(() => new Game())
