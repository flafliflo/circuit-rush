import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { crc32, deflateSync } from 'node:zlib'
import assert from 'node:assert/strict'

const source = new URL(process.argv.includes('--v4') ? '../assets-src/v4/hdri/' : '../assets-src/hdri/', import.meta.url)
for (const file of readdirSync(source).filter(name => name.endsWith('.hdr'))) {
  const hdr = readFileSync(new URL(file, source))
  const header = hdr.toString('ascii', 0, 512).match(/\n-Y (\d+) \+X (\d+)\n/)
  assert(header && hdr.includes('FORMAT=32-bit_rle_rgbe'))
  const height = Number(header[1]), width = Number(header[2])
  let pos = header.index + header[0].length
  // Radiance RLE encodes each channel separately. PNG filter 0 keeps raw RGBE bytes.
  const stride = width * 4 + 1
  const rows = Buffer.alloc(height * stride)
  for (let y = 0; y < height; y++) {
    assert.equal(hdr.readUInt16BE(pos), 0x0202)
    assert.equal(hdr.readUInt16BE(pos + 2), width)
    pos += 4
    for (let channel = 0; channel < 4; channel++) {
      let x = 0
      while (x < width) {
        const code = hdr[pos++]
        const count = code > 128 ? code - 128 : code
        assert(count && x + count <= width)
        const value = code > 128 ? hdr[pos++] : null
        for (let i = 0; i < count; i++, x++) {
          rows[y * stride + 1 + x * 4 + channel] = value ?? hdr[pos++]
        }
      }
    }
  }
  assert.equal(pos, hdr.length)

  function chunk(type, data) {
    const result = Buffer.alloc(data.length + 12)
    result.writeUInt32BE(data.length)
    result.write(type, 4)
    data.copy(result, 8)
    result.writeUInt32BE(crc32(result.subarray(4, -4)), result.length - 4)
    return result
  }

  const info = Buffer.alloc(13)
  info.writeUInt32BE(width)
  info.writeUInt32BE(height, 4)
  info.set([8, 6], 8) // RGBA8, no color profile. Alpha stores the exponent.
  writeFileSync(new URL('../public/assets/hdri/' + file.replace('.hdr', '_rgbe.png'), import.meta.url), Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', info), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))
  ]))
}
