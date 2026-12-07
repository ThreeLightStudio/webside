/**
 * The little of the ZIP format a backup needs: write stored (uncompressed)
 * entries, which suits images that are compressed already, and read stored
 * or deflated ones, in case the archive was packed again elsewhere.
 * No ZIP64: one archive stays under 4 GB.
 */
/** Bytes backed by a plain ArrayBuffer, which is what Blob accepts. */
export type Bytes = Uint8Array<ArrayBuffer>
export type ZipEntry = { name: string; data: Bytes }

const LOCAL_HEADER = 0x04034b50
const CENTRAL_HEADER = 0x02014b50
const END_OF_CENTRAL = 0x06054b50
const UTF8_NAMES = 0x0800
const STORED = 0
const DEFLATED = 8

let crcTable: Uint32Array | undefined

function crc32(data: Uint8Array): number {
  if (!crcTable) {
    crcTable = new Uint32Array(256)
    for (let n = 0; n < 256; n += 1) {
      let c = n
      for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
      crcTable[n] = c >>> 0
    }
  }
  let crc = 0xffffffff
  for (const byte of data) crc = (crcTable[(crc ^ byte) & 0xff] ?? 0) ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

/** MS-DOS date and time, as ZIP headers store them. */
function dosDateTime(date: Date): { time: number; date: number } {
  return {
    time: (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2),
    date: ((Math.max(1980, date.getFullYear()) - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate()
  }
}

export function createZip(entries: ZipEntry[], now: Date): Blob {
  const encoder = new TextEncoder()
  const stamp = dosDateTime(now)
  const parts: BlobPart[] = []
  const central: Bytes[] = []
  let offset = 0
  for (const entry of entries) {
    const name = encoder.encode(entry.name)
    const crc = crc32(entry.data)
    const local = new DataView(new ArrayBuffer(30))
    local.setUint32(0, LOCAL_HEADER, true)
    local.setUint16(4, 20, true)
    local.setUint16(6, UTF8_NAMES, true)
    local.setUint16(8, STORED, true)
    local.setUint16(10, stamp.time, true)
    local.setUint16(12, stamp.date, true)
    local.setUint32(14, crc, true)
    local.setUint32(18, entry.data.length, true)
    local.setUint32(22, entry.data.length, true)
    local.setUint16(26, name.length, true)
    local.setUint16(28, 0, true)
    parts.push(local.buffer, name, entry.data)

    const record = new DataView(new ArrayBuffer(46))
    record.setUint32(0, CENTRAL_HEADER, true)
    record.setUint16(4, 20, true)
    record.setUint16(6, 20, true)
    record.setUint16(8, UTF8_NAMES, true)
    record.setUint16(10, STORED, true)
    record.setUint16(12, stamp.time, true)
    record.setUint16(14, stamp.date, true)
    record.setUint32(16, crc, true)
    record.setUint32(20, entry.data.length, true)
    record.setUint32(24, entry.data.length, true)
    record.setUint16(28, name.length, true)
    record.setUint32(42, offset, true)
    const recordBytes = new Uint8Array(46 + name.length)
    recordBytes.set(new Uint8Array(record.buffer), 0)
    recordBytes.set(name, 46)
    central.push(recordBytes)
    offset += 30 + name.length + entry.data.length
  }
  const centralSize = central.reduce((sum, record) => sum + record.length, 0)
  const end = new DataView(new ArrayBuffer(22))
  end.setUint32(0, END_OF_CENTRAL, true)
  end.setUint16(8, entries.length, true)
  end.setUint16(10, entries.length, true)
  end.setUint32(12, centralSize, true)
  end.setUint32(16, offset, true)
  return new Blob([...parts, ...central, end.buffer], { type: 'application/zip' })
}

async function inflateRaw(data: Bytes): Promise<Bytes> {
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

/** Every file in the archive by name. Throws on anything that is not a readable ZIP. */
export async function readZip(buffer: ArrayBuffer): Promise<Map<string, Bytes>> {
  const bytes = new Uint8Array(buffer)
  const view = new DataView(buffer)
  // The end record sits in the last 22 bytes, or before a comment of up to 64 KB.
  let end = -1
  for (let at = bytes.length - 22; at >= Math.max(0, bytes.length - 22 - 0xffff); at -= 1) {
    if (view.getUint32(at, true) === END_OF_CENTRAL) {
      end = at
      break
    }
  }
  if (end < 0) throw new Error('Not a ZIP archive')
  const count = view.getUint16(end + 10, true)
  let at = view.getUint32(end + 16, true)
  const decoder = new TextDecoder()
  const files = new Map<string, Bytes>()
  for (let index = 0; index < count; index += 1) {
    if (view.getUint32(at, true) !== CENTRAL_HEADER) throw new Error('Broken ZIP directory')
    const method = view.getUint16(at + 10, true)
    const crc = view.getUint32(at + 16, true)
    const compressedSize = view.getUint32(at + 20, true)
    const nameLength = view.getUint16(at + 28, true)
    const extraLength = view.getUint16(at + 30, true)
    const commentLength = view.getUint16(at + 32, true)
    const localOffset = view.getUint32(at + 42, true)
    const name = decoder.decode(bytes.subarray(at + 46, at + 46 + nameLength))
    at += 46 + nameLength + extraLength + commentLength
    if (name.endsWith('/')) continue
    if (view.getUint32(localOffset, true) !== LOCAL_HEADER) throw new Error('Broken ZIP entry')
    const dataStart = localOffset + 30 + view.getUint16(localOffset + 26, true) + view.getUint16(localOffset + 28, true)
    const raw = bytes.subarray(dataStart, dataStart + compressedSize)
    const data = method === STORED ? raw : method === DEFLATED ? await inflateRaw(raw) : undefined
    if (!data) throw new Error(`Unsupported ZIP method ${method}`)
    if (crc32(data) !== crc) throw new Error(`Damaged ZIP entry ${name}`)
    files.set(name, data)
  }
  return files
}
