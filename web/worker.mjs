import geometry from '../miniprogram/lib/geometry.js'
import { assert, digest, HttpError, input, json, randomHex } from './http.mjs'
import { attachments, canAttach, receivePart, reserveUpload, sendImage } from './storage.mjs'

const cookie = 'christmas_tree_owner'
const sessionAge = 30 * 24 * 60 * 60
const validKey = /^[0-9a-f]{64}$/
const validNonce = /^[0-9a-f-]{32,36}$/
const validAnchors = new Set(geometry.anchorIds())
const decoration = {
  background: ['snow', 'fire'], lights: ['gold', 'color'], top: ['star', 'snowflake']
}

function cookieValue(request) {
  const value = request.headers.get('Cookie')?.split(';').map(part => part.trim())
    .find(part => part.startsWith(cookie + '='))?.slice(cookie.length + 1)
  return validKey.test(value || '') ? value : null
}

function makeCookie(url, value, age) {
  const secure = url.protocol === 'https:' ? '; Secure' : ''
  return cookie + '=' + value + '; Max-Age=' + age + '; Path=/; HttpOnly; SameSite=Strict' + secure
}

async function ownerTree(db, request) {
  const value = cookieValue(request)
  if (!value) return null
  const session = await db.prepare('SELECT tree_id FROM sessions WHERE digest = ? AND expires_at > ?')
    .bind(await digest(value), Date.now()).first()
  return session?.tree_id || null
}

async function session(db, url, tree, key, ownerHash) {
  const raw = randomHex(32)
  const digestValue = await digest(raw)
  const now = Date.now()
  const records = []
  if (key) records.push(db.prepare('INSERT INTO trees (id, owner_hash, created_at) VALUES (?, ?, ?)')
    .bind(tree, ownerHash, now))
  records.push(db.prepare('INSERT INTO sessions (digest, tree_id, expires_at) VALUES (?, ?, ?)')
    .bind(digestValue, tree, now + sessionAge * 1000))
  records.push(db.prepare('DELETE FROM sessions WHERE digest IN (SELECT digest FROM sessions WHERE expires_at <= ? LIMIT 20)')
    .bind(now))
  await db.batch(records)
  const headers = { 'Set-Cookie': makeCookie(url, raw, sessionAge) }
  return key ? json({ tree, key }, 201, headers) : json({ tree }, 200, headers)
}

async function confirmOwner(db, request, tree) {
  assert(await ownerTree(db, request) === tree, 403, '只有树主可以打开正文或换装')
}

async function treeData(db, request, tree) {
  const row = await db.prepare('SELECT id, background, lights, topper, welcome FROM trees WHERE id = ?')
    .bind(tree).first()
  assert(row, 404, '找不到这棵圣诞树')
  const owner = await ownerTree(db, request) === tree
  const select = owner ? 'id, anchor, style' : 'anchor'
  const cards = await db.prepare('SELECT ' + select + ' FROM greetings WHERE tree_id = ? ORDER BY created_at').bind(tree).all()
  return json({
    tree: row.id, owner, welcome: row.welcome,
    theme: { background: row.background, lights: row.lights, top: row.topper },
    cards: cards.results, capacity: validAnchors.size
  })
}

async function changeTheme(db, request, tree) {
  await confirmOwner(db, request, tree)
  const { theme, welcome } = await input(request)
  assert(theme && Object.entries(decoration).every(([part, options]) => options.includes(theme[part])),
    400, '请选择有效的装扮')
  assert(typeof welcome === 'string' && welcome.trim().length > 0 && welcome.trim().length <= 60,
    400, '欢迎语需为 1 至 60 字')
  await db.prepare('UPDATE trees SET background = ?, lights = ?, topper = ?, welcome = ? WHERE id = ?')
    .bind(theme.background, theme.lights, theme.top, welcome.trim(), tree).run()
  return json({ ok: true })
}

async function hang(db, request, tree) {
  const { anchor, nonce, style, body, files = [] } = await input(request)
  assert(validAnchors.has(anchor) && validNonce.test(nonce || ''), 400, '请重新选择一个挂点')
  assert(Number.isInteger(style) && style >= 0 && style <= 2, 400, '请选择贺卡样式')
  assert(typeof body === 'string' && body.trim().length <= 120, 400, '祝福最多 120 字')
  const getRetry = db.prepare('SELECT anchor FROM greetings WHERE tree_id = ? AND nonce = ?').bind(tree, nonce)
  const existing = await getRetry.first()
  if (existing) return json(existing)
  const images = await attachments(files)
  assert(body.trim() || images.length, 400, '写一句祝福或加一张图片')
  const now = Date.now()
  const claims = images.map(() => ' AND ' + canAttach).join('')
  const args = images.flatMap(file => [file.id, file.hash, tree, now])
  const result = await db.prepare('INSERT OR IGNORE INTO greetings ' +
      '(id, tree_id, anchor, nonce, style, body, media_a, media_b, created_at) SELECT ?, ?, ?, ?, ?, ?, ?, ?, ? ' +
      'WHERE EXISTS (SELECT 1 FROM trees WHERE id = ?)' + claims)
    .bind(randomHex(12), tree, anchor, nonce, style, body.trim(), images[0]?.id ?? null,
      images[1]?.id ?? null, now, tree, ...args).run()
  if (result.meta.changes === 1) return json({ anchor }, 201)
  const retry = await getRetry.first()
  if (retry) return json(retry)
  const occupied = await db.prepare('SELECT id FROM greetings WHERE tree_id = ? AND anchor = ?').bind(tree, anchor).first()
  if (occupied) return json({ error: '这根树枝已经被选了，请换一根', code: 'anchor_taken' }, 409)
  return json({ error: '贺卡未保存，请重新准备图片', code: 'invalid_upload' }, 409)
}

async function readCard(db, request, tree, card) {
  await confirmOwner(db, request, tree)
  const row = await db.prepare('SELECT body, style, media_a, media_b FROM greetings WHERE tree_id = ? AND id = ?')
    .bind(tree, card).first()
  assert(row, 404, '找不到这张贺卡')
  return json({
    body: row.body, style: row.style,
    images: [row.media_a, row.media_b].filter(Boolean).map(id => '/api/trees/' + tree + '/images/' + id)
  })
}

async function route(request, url, db) {
  const method = request.method
  const path = url.pathname
  if (method !== 'GET') {
    const origin = request.headers.get('Origin')
    assert((!origin || origin === url.origin) && request.headers.get('Sec-Fetch-Site') !== 'cross-site', 403, '请从祝福树页面操作')
  }
  if (method === 'GET' && path === '/api/health') {
    await db.prepare('SELECT id FROM trees LIMIT 1').first()
    return new Response('<!doctype html><meta charset="utf-8"><title>祝福树服务状态</title><p>圣诞祝福树服务可用</p>', {
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }
    })
  }
  if (method === 'GET' && path === '/api/session') return json({ tree: await ownerTree(db, request) })
  if (method === 'POST' && path === '/api/trees') {
    assert(!await ownerTree(db, request), 409, '此浏览器已经打开自己的树')
    const key = randomHex(32)
    return session(db, url, randomHex(12), key, await digest(key))
  }
  if (method === 'POST' && path === '/api/login') {
    const { key } = await input(request)
    assert(typeof key === 'string' && validKey.test(key.trim()), 401, '管理密钥不正确')
    const tree = await db.prepare('SELECT id FROM trees WHERE owner_hash = ?').bind(await digest(key.trim())).first()
    assert(tree, 401, '管理密钥不正确')
    return session(db, url, tree.id)
  }
  if (method === 'POST' && path === '/api/logout') {
    const value = cookieValue(request)
    if (value) await db.prepare('DELETE FROM sessions WHERE digest = ?').bind(await digest(value)).run()
    return json({ ok: true }, 200, { 'Set-Cookie': makeCookie(url, '', 0) })
  }
  const part = path.match(/^\/api\/uploads\/([0-9a-f]{24})\/parts\/(\d{1,2})$/)
  if (method === 'PUT' && part) return receivePart(db, request, part[1], part[2])
  const match = path.match(/^\/api\/trees\/([0-9a-f]{24})(?:\/(theme|cards|images|uploads)(?:\/([0-9a-f]{24}))?)?$/)
  assert(match, 404, '找不到这个入口')
  const [, tree, operation, resource] = match
  if (method === 'GET' && !operation) return treeData(db, request, tree)
  if (method === 'PUT' && operation === 'theme' && !resource) return changeTheme(db, request, tree)
  if (method === 'POST' && operation === 'uploads' && !resource) {
    assert(await db.prepare('SELECT id FROM trees WHERE id = ?').bind(tree).first(), 404, '找不到这棵树')
    return reserveUpload(db, request, tree)
  }
  if (method === 'POST' && operation === 'cards' && !resource) return hang(db, request, tree)
  if (method === 'GET' && operation === 'cards' && resource) return readCard(db, request, tree, resource)
  if (method === 'GET' && operation === 'images' && resource) {
    await confirmOwner(db, request, tree)
    return sendImage(db, tree, resource)
  }
  throw new HttpError(404, '找不到这个入口')
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request)
    try { return await route(request, url, env.DB) } catch (error) {
      if (error instanceof HttpError) return json({ error: error.message }, error.status)
      console.error('API execution failed', request.method, error.name)
      return json({ error: '服务暂时不可用，请稍后再试' }, 500)
    }
  }
}
