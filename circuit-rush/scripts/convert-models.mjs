import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const source = new URL('../assets-src/models/', import.meta.url)
const output = new URL('../public/assets/models/', import.meta.url)
const uri = (type, bytes) => 'data:' + type + ';base64,' + bytes.toString('base64')

for (const file of readdirSync(source).filter(name => name.endsWith('.glb'))) {
  const glb = readFileSync(new URL(file, source))
  assert.equal(glb.toString('ascii', 0, 4), 'glTF')
  assert.equal(glb.readUInt32LE(4), 2)
  assert.equal(glb.readUInt32LE(8), glb.length)
  assert.equal(glb.toString('ascii', 16, 20), 'JSON')
  const end = 20 + glb.readUInt32LE(12)
  const model = JSON.parse(glb.subarray(20, end))
  assert.equal(glb.readUInt32LE(end + 4), 0x004e4942)
  assert.equal(model.buffers.length, 1)
  const buffer = model.buffers[0]
  const bytes = glb.subarray(end + 8, end + 8 + buffer.byteLength)
  assert.equal(bytes.length, buffer.byteLength)
  buffer.uri = uri('application/octet-stream', bytes)
  // Keep original offsets intact, but expose the atlas directly for in-memory decoding.
  for (const image of model.images ?? []) {
    const view = model.bufferViews[image.bufferView]
    const start = view.byteOffset ?? 0
    image.uri = uri(image.mimeType, bytes.subarray(start, start + view.byteLength))
    delete image.bufferView
  }
  writeFileSync(new URL(file.replace('.glb', '.json'), output), JSON.stringify(model))
}
