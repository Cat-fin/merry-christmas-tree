(() => {
  const element = id => document.getElementById(id)
  const canvas = element('tree')
  const wrapper = element('view')
  const editor = element('editor')
  const reader = element('reader')
  const song = element('song')
  const status = element('scene-status')
  const toggle = element('tools-toggle')
  const panel = element('tool-panel')
  const stage = document.querySelector('.stage')
  const cloud = window.ChristmasOnline
  const blessing = element('blessing')
  const imageInput = element('image-input')
  const draftGallery = element('draft-gallery')
  const readerGallery = element('reader-gallery')
  const cards = cloud ? [] : loadCards()
  const pointers = new Map()
  const images = []
  let readerUrls = []
  let readerRequest = 0
  let loadingImages = false
  let savingCard = false
  let cloudOwner = false
  let cloudTheme
  let scene
  let picking = false
  let bare = false
  let draft
  let notice

  function loadCards() {
    try {
      const items = JSON.parse(localStorage.getItem('christmas-preview-cards-v1') || '[]')
      if (Array.isArray(items)) return items.filter(card => card && typeof card.anchor === 'string' && typeof card.body === 'string')
    } catch {}
    return []
  }

  function updateCards() {
    element('count').textContent = '已挂 ' + cards.length + ' 张贺卡'
    scene.replaceCards(cards)
  }

  function applyCloud(data) {
    cloudOwner = data.owner
    element('welcome').textContent = data.welcome
    if (!picking && JSON.stringify(cloudTheme) !== JSON.stringify(data.theme)) {
      cloudTheme = data.theme
      for (const select of panel.querySelectorAll('[data-setting]')) select.value = data.theme[select.dataset.setting]
      scene.dress({ ...data.theme, bare })
      stage.classList.toggle('warm', data.theme.background === 'fire')
    }
    cards.splice(0, cards.length, ...data.cards)
    updateCards()
  }

  function setNote(id, message) {
    const note = element(id)
    note.textContent = message
    note.hidden = !message
  }

  function renderDraftImages() {
    draftGallery.replaceChildren()
    draftGallery.hidden = images.length === 0
    for (const [index, image] of images.entries()) {
      const item = document.createElement('div')
      const preview = document.createElement('img')
      const remove = document.createElement('button')
      item.className = 'attachment'
      preview.src = image.url
      preview.alt = '附件 ' + (index + 1)
      remove.type = 'button'
      remove.textContent = '×'
      remove.setAttribute('aria-label', '移除附件 ' + (index + 1))
      remove.addEventListener('click', () => {
        URL.revokeObjectURL(image.url)
        images.splice(images.indexOf(image), 1)
        renderDraftImages()
      })
      item.append(preview, remove)
      draftGallery.append(item)
    }
    element('image-toggle').disabled = loadingImages || images.length >= ChristmasCardContent.maxImages
  }

  function clearReader() {
    readerRequest++
    readerUrls.forEach(url => URL.revokeObjectURL(url))
    readerUrls = []
    readerGallery.replaceChildren()
    readerGallery.hidden = true
    setNote('reader-note', '')
  }

  async function openCard(card) {
    if (cloud && !cloudOwner) {
      showStatus('祝福和图片仅树主可读', 2200)
      return
    }
    if (cloud && !card.id) {
      try { await cloud.update() } catch (error) {
        showStatus(error.message, 2200)
        return
      }
      card = cards.find(item => item.anchor === card.anchor && item.id)
      if (!card) return
    }
    clearReader()
    const request = readerRequest
    const text = element('card-message')
    text.textContent = card.body
    text.hidden = !card.body
    reader.showModal()
    if (cloud) {
      try {
        const result = await cloud.readCard(card.id)
        if (request !== readerRequest) return
        text.textContent = result.body
        text.hidden = !result.body
        for (const [index, path] of result.images.entries()) showReaderImage(path, index)
      } catch (error) {
        if (request === readerRequest) setNote('reader-note', error.message)
      }
      return
    }
    if (!card.mediaId) return
    try {
      const attachments = await ChristmasCardMedia.read(card.mediaId)
      if (request !== readerRequest) return
      if (!attachments?.length) throw new Error('Missing attachments')
      for (const [index, file] of attachments.entries()) {
        const url = URL.createObjectURL(file)
        readerUrls.push(url)
        showReaderImage(url, index)
      }
    } catch {
      if (request === readerRequest) setNote('reader-note', '这张卡的图片未能打开')
    }
  }

  function showReaderImage(url, index) {
    const image = document.createElement('img')
    image.src = url
    image.alt = '贺卡图片 ' + (index + 1)
    readerGallery.append(image)
    readerGallery.hidden = false
  }

  function showStatus(message, timeout = 0) {
    window.clearTimeout(notice)
    status.textContent = message
    status.hidden = !message
    if (timeout) notice = window.setTimeout(() => { status.hidden = true }, timeout)
  }

  function setPanel(open) {
    panel.hidden = !open
    toggle.setAttribute('aria-expanded', String(open))
  }

  function setBare(value) {
    if (picking) endPicking()
    bare = value
    const button = element('bare')
    button.setAttribute('aria-pressed', String(bare))
    button.textContent = bare ? '恢复装扮' : '查看素树'
    scene.dress({ bare })
  }

  function endPicking() {
    picking = false
    scene.select(false)
    element('cancel-branch').hidden = true
    showStatus('')
  }

  async function hangCard(anchor) {
    const selection = draft
    const card = { anchor, body: selection.body, style: selection.style }
    savingCard = true
    element('cancel-branch').disabled = true
    try {
      if (cloud) {
        showStatus('正在保存贺卡')
        await cloud.hang(anchor, selection)
      } else if (selection.images.length) {
        card.mediaId = globalThis.crypto?.randomUUID?.() || Date.now() + '-' + Math.random().toString(36).slice(2)
        showStatus('正在保存贺卡')
        await ChristmasCardMedia.save(card.mediaId, selection.images)
      }
      if (!cloud) localStorage.setItem('christmas-preview-cards-v1', JSON.stringify([...cards, card]))
      cards.push(card)
    } catch (error) {
      if (card.mediaId) ChristmasCardMedia.remove(card.mediaId).catch(() => {})
      if (cloud && error.code === 'anchor_taken') await cloud.update().catch(() => {})
      showStatus(cloud ? error.message + '。草稿已保留。' : '贺卡保存失败，草稿已保留。可重新点选树枝。')
      return
    } finally {
      savingCard = false
      element('cancel-branch').disabled = false
    }
    draft = null
    blessing.value = ''
    images.splice(0).forEach(image => URL.revokeObjectURL(image.url))
    renderDraftImages()
    endPicking()
    updateCards()
    if (cloud) cloud.update().catch(() => {})
    scene.flash()
    showStatus('贺卡已挂上', 2000)
  }

  function handleTap(x, y) {
    if (savingCard) return
    const anchor = scene.pick(x, y)
    if (!anchor) return
    if (picking && draft) {
      hangCard(anchor)
      return
    }
    const card = cards.find(item => item.anchor === anchor)
    if (card) openCard(card)
  }

  try {
    scene = ChristmasScene.create(canvas, window.requestAnimationFrame.bind(window), window.cancelAnimationFrame.bind(window))
  } catch (error) {
    console.error('WebGL 场景初始化失败', error)
    showStatus('此环境无法启动 WebGL。请使用支持硬件加速的浏览器。')
    toggle.disabled = true
    return
  }

  const handleGesture = ChristmasScene.gestures(scene, handleTap)
  const resize = () => scene.resize(wrapper.clientWidth, wrapper.clientHeight, window.devicePixelRatio)
  resize()
  new ResizeObserver(resize).observe(wrapper)
  updateCards()
  if (cloud) cloud.start(applyCloud, showStatus)

  function track(event) {
    const bounds = canvas.getBoundingClientRect()
    pointers.set(event.pointerId, { x: event.clientX - bounds.left, y: event.clientY - bounds.top })
    handleGesture([...pointers.values()])
  }

  canvas.addEventListener('pointerdown', event => {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    if (!panel.hidden) {
      setPanel(false)
      return
    }
    canvas.setPointerCapture(event.pointerId)
    track(event)
  })
  canvas.addEventListener('pointermove', event => {
    if (pointers.has(event.pointerId)) track(event)
  })
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(name, event => {
      if (!pointers.delete(event.pointerId)) return
      handleGesture([...pointers.values()], name !== 'pointerup')
    })
  }
  canvas.addEventListener('wheel', event => {
    event.preventDefault()
    scene.dolly(Math.exp(-event.deltaY * 0.0014))
  }, { passive: false })

  toggle.addEventListener('click', () => setPanel(panel.hidden))
  document.addEventListener('pointerdown', event => {
    if (!panel.hidden && !event.target.closest('.tools')) setPanel(false)
  })
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !panel.hidden) setPanel(false)
  })
  element('bare').addEventListener('click', () => {
    if (savingCard) return
    setBare(!bare)
    setPanel(false)
  })
  for (const select of panel.querySelectorAll('[data-setting]')) {
    select.addEventListener('change', async () => {
      if (savingCard) return
      setBare(false)
      if (cloud) {
        const settings = [...panel.querySelectorAll('[data-setting]')]
        for (const item of settings) item.disabled = true
        try { await cloud.changePart(select.dataset.setting, select.value) }
        catch (error) {
          select.value = cloudTheme[select.dataset.setting]
          showStatus(error.message, 3200)
        } finally {
          for (const item of settings) item.disabled = false
        }
        return
      }
      scene.dress({ [select.dataset.setting]: select.value })
      if (select.dataset.setting === 'background') stage.classList.toggle('warm', select.value === 'fire')
    })
  }
  element('music').addEventListener('click', async () => {
    if (song.paused) {
      try { await song.play() } catch { showStatus('音乐未能播放，请再试一次。', 2400) }
    } else song.pause()
  })
  for (const name of ['play', 'pause', 'error']) {
    song.addEventListener(name, () => {
      element('music').textContent = song.paused ? '播放音乐' : '暂停音乐'
      element('music').setAttribute('aria-pressed', String(!song.paused))
    })
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      song.pause()
      scene.pause()
    } else {
      scene.resume()
      if (cloud?.ready() && !savingCard) cloud.update().catch(() => {})
    }
  })
  element('refresh-tree').addEventListener('click', async () => {
    setPanel(false)
    try {
      await cloud.update()
      if (!picking) showStatus('已刷新贺卡', 1400)
    } catch (error) { showStatus(error.message, 3000) }
  })
  element('write-card').addEventListener('click', () => {
    if (savingCard) return
    if (picking) endPicking()
    setPanel(false)
    if (cards.length >= scene.capacity) showStatus('这棵树的卡片已经挂满。', 2500)
    else editor.showModal()
  })
  const emojiToggle = element('emoji-toggle')
  const emojiList = element('emoji-list')
  for (const { symbol, label } of ChristmasCardContent.emoji) {
    const emoji = document.createElement('button')
    emoji.type = 'button'
    emoji.textContent = symbol
    emoji.setAttribute('aria-label', '插入' + label + '表情')
    emoji.addEventListener('click', () => {
      const { selectionStart, selectionEnd, value, maxLength } = blessing
      if (value.length - (selectionEnd - selectionStart) + symbol.length > maxLength) {
        setNote('media-note', '祝福已达到 120 字的上限')
        return
      }
      blessing.setRangeText(symbol, selectionStart, selectionEnd, 'end')
      blessing.focus()
      setNote('media-note', '')
    })
    emojiList.append(emoji)
  }
  emojiToggle.addEventListener('click', () => {
    emojiList.hidden = !emojiList.hidden
    emojiToggle.setAttribute('aria-expanded', String(!emojiList.hidden))
  })
  element('image-toggle').addEventListener('click', () => imageInput.click())
  imageInput.addEventListener('change', async () => {
    const files = [...imageInput.files]
    imageInput.value = ''
    const space = ChristmasCardContent.maxImages - images.length
    setNote('media-note', files.length > space ? '每张贺卡最多添加 2 张图片' : '')
    loadingImages = true
    renderDraftImages()
    for (const file of files.slice(0, space)) {
      try { images.push(await ChristmasCardMedia.preview(file)) }
      catch (error) { setNote('media-note', error.message) }
    }
    loadingImages = false
    renderDraftImages()
  })
  reader.addEventListener('close', clearReader)
  element('card-form').addEventListener('submit', event => {
    event.preventDefault()
    if (loadingImages) return
    const body = blessing.value.trim()
    if (!body && images.length === 0) {
      setNote('media-note', '写一句祝福或加一张图片')
      blessing.focus()
      return
    }
    draft = { body, style: Number(element('card-style').value), images: images.map(item => item.file) }
    setNote('media-note', '')
    editor.close()
    setBare(false)
    picking = true
    element('cancel-branch').hidden = false
    showStatus('轻点树上的青白菱形挂点')
    scene.select(true)
  })
  element('cancel-branch').addEventListener('click', () => {
    endPicking()
    editor.showModal()
  })
  for (const button of document.querySelectorAll('[data-close]')) {
    button.addEventListener('click', () => element(button.dataset.close).close())
  }
})()
