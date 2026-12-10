export class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

export function assert(condition, status, message) {
  if (!condition) throw new HttpError(status, message)
}

export function json(data, status = 200, headers = {}) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store', ...headers } })
}

export function randomHex(size) {
  return hex(crypto.getRandomValues(new Uint8Array(size)))
}

function hex(bytes) {
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
}

export async function digest(value) {
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))))
}

export async function bytes(request, max) {
  const declared = request.headers.get('Content-Length')
  assert(declared === null || Number(declared) <= max, 413, '内容太大')
  if (!request.body) return new Uint8Array()
  const reader = request.body.getReader()
  const pieces = []
  let length = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    length += value.length
    if (length > max) {
      await reader.cancel()
      throw new HttpError(413, '内容太大')
    }
    pieces.push(value)
  }
  const buffer = new Uint8Array(length)
  let offset = 0
  for (const piece of pieces) {
    buffer.set(piece, offset)
    offset += piece.length
  }
  return buffer
}

export async function input(request) {
  assert(request.headers.get('Content-Type')?.split(';')[0].trim() === 'application/json', 415, '需要 JSON 内容')
  const buffer = await bytes(request, 4096)
  let payload
  try { payload = JSON.parse(new TextDecoder().decode(buffer)) } catch {
    throw new HttpError(400, '输入内容无法读取')
  }
  assert(payload && typeof payload === 'object' && !Array.isArray(payload), 400, '需要对象数据')
  return payload
}
