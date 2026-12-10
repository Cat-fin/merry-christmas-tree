import content from '../miniprogram/lib/card-content.js'
import { assert, bytes, digest, input, json, randomHex } from './http.mjs'

export const PART_SIZE = 768 * 1024
const lifetime = 30 * 60 * 1000
const imageTypes = new Set(content.formats.map(format => 'image/' + format))
const idPattern = /^[0-9a-f]{24}$/
const proof = /^[0-9a-f]{64}$/
const saved = 'EXISTS (SELECT 1 FROM greetings WHERE media_a = uploads.id OR media_b = uploads.id)'

function matchesImage(data, type) {
  const start = (...numbers) => numbers.every((value, index) => data[index] === value)
  if (type === 'image/jpeg') return start(255, 216, 255)
  if (type === 'image/png') return start(137, 80, 78, 71, 13, 10, 26, 10)
  if (type === 'image/gif') return start(71, 73, 70, 56) && [55, 57].includes(data[4]) && data[5] === 97
  if (type === 'image/webp') return start(82, 73, 70, 70) && [87, 69, 66, 80].every((value, i) => data[8 + i] === value)
  return false
}

export async function reserveUpload(db, request, tree) {
  const { mime, size } = await input(request)
  assert(imageTypes.has(mime), 415, '请选择 JPG、PNG、WebP 或 GIF')
  assert(Number.isInteger(size) && size > 0 && size <= content.maxBytes, 413, '单张图片需在 8 MB 内')
  const now = Date.now()
  const upload = randomHex(12)
  const key = randomHex(32)
  const hash = await digest(key)
  const [, inserted] = await db.batch([
    db.prepare('DELETE FROM uploads WHERE id IN (SELECT id FROM uploads WHERE expires_at < ? AND NOT ' + saved + ' LIMIT 8)')
      .bind(now),
    db.prepare('INSERT INTO uploads (id, tree_id, digest, mime, byte_count, expires_at) SELECT ?, ?, ?, ?, ?, ? ' +
      'WHERE (SELECT COUNT(*) FROM uploads WHERE tree_id = ? AND expires_at >= ? AND NOT ' + saved + ') < 8')
      .bind(upload, tree, hash, mime, size, now + lifetime, tree, now)
  ])
  assert(inserted.meta.changes === 1, 429, '这棵树暂有多张图片在上传，请稍后再试')
  return json({ id: upload, key, partSize: PART_SIZE }, 201)
}

export async function receivePart(db, request, upload, rawIndex) {
  const part = Number(rawIndex)
  const key = request.headers.get('X-Upload-Key')
  assert(idPattern.test(upload) && proof.test(key || '') && Number.isSafeInteger(part), 404, '图片上传已失效')
  const expected = await db.prepare('SELECT byte_count, mime FROM uploads WHERE id = ? AND digest = ? AND expires_at >= ? AND NOT ' + saved)
    .bind(upload, await digest(key), Date.now()).first()
  assert(expected, 404, '图片上传已失效')
  const size = Math.min(PART_SIZE, expected.byte_count - part * PART_SIZE)
  assert(part >= 0 && size > 0, 400, '图片分片超出范围')
  const body = await bytes(request, size)
  assert(body.length === size, 400, '图片传输不完整')
  assert(part > 0 || matchesImage(body, expected.mime), 415, '图片文件与所选格式不符')
  await db.prepare('INSERT OR IGNORE INTO upload_parts (upload_id, part, contents) ' +
    'SELECT id, ?, ? FROM uploads WHERE id = ? AND expires_at >= ? AND NOT ' + saved)
    .bind(part, body.buffer, upload, Date.now()).run()
  return json({ part })
}

export async function attachments(items) {
  assert(Array.isArray(items) && items.length <= content.maxImages, 400, '每张贺卡最多添加 2 张图片')
  const result = []
  for (const item of items) {
    assert(item && idPattern.test(item.id || '') && proof.test(item.key || ''), 400, '图片上传标识无效')
    assert(!result.some(existing => existing.id === item.id), 400, '图片重复')
    result.push({ id: item.id, hash: await digest(item.key) })
  }
  return result
}

export const canAttach = 'EXISTS (SELECT 1 FROM uploads WHERE id = ? AND digest = ? AND tree_id = ? AND expires_at >= ? ' +
  'AND byte_count = (SELECT COALESCE(SUM(length(contents)), 0) FROM upload_parts WHERE upload_id = uploads.id) ' +
  'AND NOT ' + saved + ')'

export async function sendImage(db, tree, upload) {
  const file = await db.prepare('SELECT mime, byte_count FROM uploads WHERE id = ? AND tree_id = ? AND ' + saved)
    .bind(upload, tree).first()
  assert(file, 404, '这张图片不存在')
  const total = Math.ceil(file.byte_count / PART_SIZE)
  let part = 0
  const stream = new ReadableStream({
    async pull(controller) {
      if (part === total) {
        controller.close()
        return
      }
      const result = await db.prepare('SELECT contents FROM upload_parts WHERE upload_id = ? AND part = ?')
        .bind(upload, part++).first()
      if (!result) {
        controller.error(new Error('Missing image part'))
        return
      }
      controller.enqueue(new Uint8Array(result.contents))
    }
  })
  return new Response(stream, { headers: {
    'Content-Type': file.mime,
    'Content-Length': String(file.byte_count),
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; sandbox"
  } })
}
