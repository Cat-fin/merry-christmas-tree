(() => {
  const element = id => document.getElementById(id)
  const entry = element('tree-entry')
  const secret = element('secret-dialog')
  const share = element('share-dialog')
  const welcome = element('welcome-dialog')
  const idPattern = /^[0-9a-f]{24}$/
  let tree = new URL(location.href).searchParams.get('tree')
  let state
  let renderTree
  let showStatus
  let loadingEntry = false
  let generation = 0

  async function request(path, options = {}) {
    const { method = 'GET', data, blob, headers = {} } = options
    const params = { method, cache: 'no-store', headers }
    if (data !== undefined) {
      params.body = JSON.stringify(data)
      params.headers['Content-Type'] = 'application/json'
    }
    if (blob) params.body = blob
    const result = await fetch('/api' + path, params)
    const value = await result.json().catch(() => ({}))
    if (!result.ok) {
      const error = new Error(value.error || '服务暂时不可用，请重试')
      error.code = value.code
      error.status = result.status
      throw error
    }
    return value
  }

  function treePath() {
    return '/trees/' + tree
  }

  function note(id, message) {
    const box = element(id)
    box.textContent = message
    box.hidden = !message
  }

  function shareUrl() {
    const url = new URL(location.pathname, location.origin)
    url.searchParams.set('tree', tree)
    return url.href
  }

  function showManagement(owner) {
    for (const id of ['dress-panel', 'edit-welcome', 'share-tree', 'leave-tree', 'bare']) element(id).hidden = !owner
    element('my-tree').hidden = owner
    element('refresh-tree').hidden = false
    element('page-mode').textContent = owner ? '我的树' : '好友的树'
  }

  async function update() {
    if (!idPattern.test(tree || '')) throw new Error('找不到这棵树')
    const requestNumber = ++generation
    const data = await request(treePath())
    if (requestNumber !== generation) return
    state = data
    showManagement(data.owner)
    element('write-card').disabled = false
    renderTree(data)
  }

  function opening(active) {
    loadingEntry = active
    element('create-tree').disabled = active
    element('login-tree').querySelector('[type=submit]').disabled = active
  }

  async function enter(path, data) {
    if (loadingEntry) return
    opening(true)
    note('entry-note', '')
    try {
      const response = await request(path, { method: 'POST', data })
      tree = response.tree
      history.replaceState(null, '', shareUrl())
      entry.close()
      element('tree-key').value = ''
      if (response.key) {
        element('new-tree-key').value = response.key
        secret.showModal()
      }
      try { await update() } catch (error) { showStatus(error.message) }
    } catch (error) {
      note('entry-note', error.message)
    } finally {
      opening(false)
    }
  }

  async function copy(input, feedback) {
    try {
      await navigator.clipboard.writeText(input.value)
      feedback('已复制')
    } catch {
      input.select()
      feedback('已选中文字，可手动复制')
    }
  }

  async function saveTheme(theme, text) {
    await request(treePath() + '/theme', { method: 'PUT', data: { theme, welcome: text } })
    state = { ...state, theme, welcome: text }
    renderTree(state)
  }

  async function upload(file, draft, index) {
    let item = draft.uploads[index]
    if (!item) {
      item = await request(treePath() + '/uploads', { method: 'POST', data: { mime: file.type, size: file.size } })
      item.next = 0
      draft.uploads[index] = item
    }
    while (item.next * item.partSize < file.size) {
      const start = item.next * item.partSize
      try {
        await request('/uploads/' + item.id + '/parts/' + item.next, {
          method: 'PUT', blob: file.slice(start, start + item.partSize),
          headers: { 'X-Upload-Key': item.key }
        })
      } catch (error) {
        if (error.status === 404) draft.uploads[index] = null
        throw error
      }
      item.next++
    }
    return { id: item.id, key: item.key }
  }

  async function hang(anchor, draft) {
    if (!draft.uploads) draft.uploads = []
    if (!draft.nonce) draft.nonce = crypto.randomUUID()
    const files = []
    for (const [index, file] of draft.images.entries()) files.push(await upload(file, draft, index))
    try {
      await request(treePath() + '/cards', { method: 'POST', data: {
        anchor, nonce: draft.nonce, style: draft.style, body: draft.body, files
      } })
    } catch (error) {
      if (error.code === 'invalid_upload') draft.uploads = []
      throw error
    }
  }

  async function start(render, status) {
    renderTree = render
    showStatus = status
    element('local-note').hidden = true
    element('page-mode').textContent = ''
    element('write-card').disabled = true
    showManagement(false)
    element('create-tree').addEventListener('click', () => enter('/trees'))
    element('login-tree').addEventListener('submit', event => {
      event.preventDefault()
      enter('/login', { key: element('tree-key').value.trim() })
    })
    for (const dialog of [entry, secret]) dialog.addEventListener('cancel', event => event.preventDefault())
    element('accept-key').addEventListener('click', () => {
      secret.close()
      element('new-tree-key').value = ''
      element('copy-key').textContent = '复制密钥'
    })
    element('copy-key').addEventListener('click', () => copy(element('new-tree-key'), value => {
      element('copy-key').textContent = value
    }))
    element('share-tree').addEventListener('click', () => {
      const url = shareUrl()
      const qr = window.qrcode(0, 'M')
      qr.addData(url)
      qr.make()
      const image = qr.createDataURL(6, 24)
      element('tree-qr').src = image
      element('download-qr').href = image
      element('share-url').value = url
      note('share-note', '')
      share.showModal()
    })
    element('copy-share').addEventListener('click', () => copy(element('share-url'), value => note('share-note', value)))
    element('edit-welcome').addEventListener('click', () => {
      element('welcome-text').value = state.welcome
      note('welcome-note', '')
      welcome.showModal()
    })
    element('welcome-form').addEventListener('submit', async event => {
      event.preventDefault()
      const save = event.target.querySelector('[type=submit]')
      save.disabled = true
      try {
        await saveTheme(state.theme, element('welcome-text').value.trim())
        welcome.close()
      } catch (error) {
        note('welcome-note', error.message)
      } finally {
        save.disabled = false
      }
    })
    element('leave-tree').addEventListener('click', async () => {
      try {
        await request('/logout', { method: 'POST' })
        location.assign('/')
      } catch (error) { status(error.message) }
    })
    try {
      if (!tree) tree = (await request('/session')).tree
      if (tree) {
        history.replaceState(null, '', shareUrl())
        await update()
      } else {
        entry.showModal()
      }
    } catch (error) {
      if (tree) status(error.message)
      else {
        entry.showModal()
        note('entry-note', error.message)
      }
    }
  }

  window.ChristmasOnline = {
    start, update, hang, saveTheme,
    ready: () => Boolean(state),
    changePart: (part, value) => saveTheme({ ...state.theme, [part]: value }, state.welcome),
    readCard: card => request(treePath() + '/cards/' + card)
  }
})()
