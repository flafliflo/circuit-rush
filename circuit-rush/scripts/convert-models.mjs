import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const source = new URL(process.argv.includes('--v4') ? '../assets-src/v4/models/' : '../assets-src/models/', import.meta.url)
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
  // Expose the atlas directly for in-memory decoding.
  const images = new Set()
  for (const image of model.images ?? []) {
    const view = model.bufferViews[image.bufferView]
    const start = view.byteOffset ?? 0
    image.uri = uri(image.mimeType, bytes.subarray(start, start + view.byteLength))
    images.add(image.bufferView)
    delete image.bufferView
  }
  // The v4 files contain large atlases. Repack the remaining geometry once
  // instead of shipping the same image both in the buffer and as a data URI.
  if (process.argv.includes('--v4') && images.size) {
    const views = [], chunks = [], remap = new Map()
    let offset = 0
    for (const [i, view] of model.bufferViews.entries()) {
      if (images.has(i)) continue
      const start = view.byteOffset ?? 0
      const chunk = Buffer.alloc(Math.ceil(view.byteLength / 4) * 4)
      bytes.copy(chunk, 0, start, start + view.byteLength)
      chunks.push(chunk)
      remap.set(i, views.length)
      views.push({ ...view, byteOffset: offset })
      offset += chunk.length
    }
    for (const accessor of model.accessors) {
      assert(!accessor.sparse && remap.has(accessor.bufferView))
      accessor.bufferView = remap.get(accessor.bufferView)
    }
    model.bufferViews = views
    buffer.byteLength = offset
    buffer.uri = uri('application/octet-stream', Buffer.concat(chunks))
  }
  writeFileSync(new URL(file.replace('.glb', '.json'), output), JSON.stringify(model))
}
