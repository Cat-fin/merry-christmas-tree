const { create, gestures } = require('../../lib/tree-scene')
const { emoji, formats, maxImages, maxBytes } = require('../../lib/card-content')

const cardsKey = 'merry-christmas-prototype-cards'
const styleOptions = {
  background: { choices: ['snow', 'fire'], indexKey: 'backgroundIndex' },
  lights: { choices: ['gold', 'color'], indexKey: 'lightIndex' },
  top: { choices: ['star', 'snowflake'], indexKey: 'topIndex' }
}

function imageInfo(src) {
  return new Promise((resolve, reject) => wx.getImageInfo({ src, success: resolve, fail: reject }))
}

function copyPreviewImage(manager, srcPath, destPath) {
  return new Promise((resolve, reject) => manager.copyFile({ srcPath, destPath, success: resolve, fail: reject }))
}

Page({
  data: {
    count: 0, toolsOpen: false, dressing: false, bare: false, warm: false,
    playing: false, selecting: false, editor: false, draft: '', cursor: -1, style: 0, sceneError: '',
    emoji, emojiOpen: false, images: [], imageLimit: maxImages, reading: null,
    selectingImages: false, savingCard: false,
    backgroundNames: ['雪夜', '壁炉'], lightNames: ['暖金', '彩灯'],
    topNames: ['金星', '雪花'], cardNames: ['红绿格纹', '金边', '冬日雪景'],
    backgroundIndex: 0, lightIndex: 0, topIndex: 0
  },

  onReady() {
    const stored = wx.getStorageSync(cardsKey)
    this.cards = Array.isArray(stored) ? stored : []
    wx.createSelectorQuery().in(this).select('#treeCanvas').fields({ node: true, size: true, rect: true })
      .exec(results => {
        const view = results && results[0]
        try {
          if (!view || !view.node) throw new Error('Missing canvas node')
          const canvas = view.node
          this.view = view
          this.scene = create(canvas, canvas.requestAnimationFrame.bind(canvas), canvas.cancelAnimationFrame.bind(canvas))
          this.handleGesture = gestures(this.scene, (x, y) => this.tapScene(x, y))
          const { pixelRatio } = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()
          this.scene.resize(view.width, view.height, pixelRatio)
          this.updateCards()
        } catch {
          this.setData({ sceneError: '当前环境无法打开 WebGL 小样' })
        }
      })
  },

  onShow() {
    if (this.scene) this.scene.resume()
  },

  onHide() {
    if (this.scene) this.scene.pause()
    if (this.audio) this.audio.pause()
  },

  onUnload() {
    if (this.scene) this.scene.destroy()
    if (this.audio) this.audio.destroy()
  },

  onTouches(event) {
    if (!this.handleGesture || this.data.editor || this.data.reading) return
    if (this.data.toolsOpen && event.type === 'touchstart') {
      this.dismissGesture = true
      this.setData({ toolsOpen: false })
    }
    if (this.dismissGesture) {
      if (!event.touches.length) this.dismissGesture = false
      return
    }
    const points = event.touches.map(touch => ({
      x: Number.isFinite(touch.x) ? touch.x : touch.clientX - this.view.left,
      y: Number.isFinite(touch.y) ? touch.y : touch.clientY - this.view.top
    }))
    this.handleGesture(points)
  },

  onTouchCancel() {
    this.dismissGesture = false
    if (this.handleGesture) this.handleGesture([], true)
  },

  toggleTools() {
    this.setData({ toolsOpen: !this.data.toolsOpen })
  },

  toggleDress() {
    this.setData({ dressing: !this.data.dressing })
  },

  toggleBare() {
    if (!this.scene || this.data.savingCard) return
    const bare = !this.data.bare
    this.scene.dress({ bare })
    this.setData({ bare, selecting: false, toolsOpen: false })
  },

  changeDress(event) {
    if (!this.scene || this.data.savingCard) return
    const { key } = event.currentTarget.dataset
    const index = Number(event.detail.value)
    const option = styleOptions[key]
    if (!option || !option.choices[index]) return
    this.scene.dress({ [key]: option.choices[index], bare: false })
    const changes = { [option.indexKey]: index, bare: false, selecting: false }
    if (key === 'background') changes.warm = index === 1
    this.setData(changes)
  },

  toggleMusic() {
    if (!this.audio) {
      const audio = this.audio = wx.createInnerAudioContext()
      audio.src = '/assets/jingle-bells.mp3'
      audio.loop = true
      audio.onPlay(() => this.setData({ playing: true }))
      audio.onPause(() => this.setData({ playing: false }))
      audio.onError(() => {
        this.setData({ playing: false })
        wx.showToast({ title: '当前环境无法播放音乐', icon: 'none' })
      })
    }
    if (this.data.playing) this.audio.pause()
    else this.audio.play()
  },

  openEditor() {
    if (!this.scene || this.data.savingCard) return
    if (this.cards.length >= this.scene.capacity) {
      wx.showToast({ title: '这棵树的卡片已经挂满', icon: 'none' })
      return
    }
    this.scene.select(false)
    this.setData({ editor: true, selecting: false, toolsOpen: false })
  },

  closeEditor() {
    this.setData({ editor: false })
  },

  changeCardStyle(event) {
    this.setData({ style: Number(event.detail.value) })
  },

  readDraft(event) {
    this.draftCursor = event.detail.cursor
    this.setData({ draft: event.detail.value, cursor: -1 })
  },

  toggleEmoji() {
    this.setData({ emojiOpen: !this.data.emojiOpen })
  },

  insertEmoji(event) {
    const item = emoji[Number(event.currentTarget.dataset.index)]
    if (!item) return
    if (this.data.draft.length + item.symbol.length > 120) {
      wx.showToast({ title: '祝福已达到 120 字的上限', icon: 'none' })
      return
    }
    const position = Number.isInteger(this.draftCursor) && this.draftCursor >= 0
      ? this.draftCursor : this.data.draft.length
    const draft = this.data.draft.slice(0, position) + item.symbol + this.data.draft.slice(position)
    this.draftCursor = position + item.symbol.length
    this.setData({ draft, cursor: this.draftCursor })
  },

  chooseImages() {
    if (this.data.selectingImages || this.data.images.length >= maxImages) return
    this.setData({ selectingImages: true })
    wx.chooseMedia({
      count: maxImages - this.data.images.length, mediaType: ['image'], sourceType: ['album'],
      sizeType: ['original'],
      success: async ({ tempFiles }) => {
        const images = [...this.data.images]
        for (const file of tempFiles) {
          if (file.size <= 0 || file.size > maxBytes) {
            wx.showToast({ title: '单张图片需在 8 MB 内', icon: 'none' })
            continue
          }
          try {
            const info = await imageInfo(file.tempFilePath)
            const type = info.type === 'jpg' ? 'jpeg' : info.type
            if (!formats.includes(type)) throw new Error('Unsupported image type')
            images.push({ src: file.tempFilePath, type, width: info.width, height: info.height })
          } catch {
            wx.showToast({ title: '请选择 JPG、PNG、WebP 或 GIF', icon: 'none' })
          }
        }
        this.setData({ images, selectingImages: false })
      },
      fail: ({ errMsg }) => {
        this.setData({ selectingImages: false })
        if (!errMsg?.includes('cancel')) wx.showToast({ title: '无法打开相册', icon: 'none' })
      }
    })
  },

  removeImage(event) {
    if (this.data.selectingImages) return
    const index = Number(event.currentTarget.dataset.index)
    this.setData({ images: this.data.images.filter((_, position) => position !== index) })
  },

  closeReader() {
    this.setData({ reading: null })
  },

  chooseBranch() {
    if (this.data.selectingImages) return
    if (!this.data.draft.trim() && this.data.images.length === 0) {
      wx.showToast({ title: '写一句祝福或加一张图片', icon: 'none' })
      return
    }
    this.setData({ editor: false, selecting: true, bare: false })
    this.scene.select(true)
  },

  updateCards() {
    this.setData({ count: this.cards.length })
    this.scene.replaceCards(this.cards)
  },

  async hangCard(anchor) {
    const manager = wx.getFileSystemManager()
    const saved = []
    const stamp = 'christmas-card-' + Date.now() + '-' + anchor
    this.setData({ savingCard: true })
    try {
      for (const [index, image] of this.data.images.entries()) {
        const path = wx.env.USER_DATA_PATH + '/' + stamp + '-' + index + '.' + image.type
        await copyPreviewImage(manager, image.src, path)
        saved.push({ src: path, width: image.width, height: image.height })
      }
      const cards = [...this.cards, { anchor, style: this.data.style, body: this.data.draft.trim(), images: saved }]
      wx.setStorageSync(cardsKey, cards)
      this.cards = cards
    } catch {
      for (const image of saved) manager.unlink({ filePath: image.src })
      wx.showToast({ title: '保存失败，草稿已保留', icon: 'none' })
      return
    } finally {
      this.setData({ savingCard: false })
    }
    this.draftCursor = undefined
    this.setData({ selecting: false, draft: '', cursor: -1, images: [], emojiOpen: false })
    this.scene.select(false)
    this.updateCards()
    this.scene.flash()
    wx.showToast({ title: '贺卡已挂上', icon: 'none' })
  },

  tapScene(x, y) {
    if (this.data.savingCard) return
    const anchor = this.scene.pick(x, y)
    if (!anchor) return
    if (this.data.selecting) {
      this.hangCard(anchor)
    } else {
      const card = this.cards.find(item => item.anchor === anchor)
      if (card) {
        const images = (card.images || []).map(image => {
          if (typeof image === 'string') return { src: image, width: 320, height: 220 }
          const scale = Math.min(1, 330 / image.width, 320 / image.height)
          return { src: image.src, width: Math.max(1, Math.round(image.width * scale)),
            height: Math.max(1, Math.round(image.height * scale)) }
        })
        this.setData({ reading: { ...card, images } })
      }
    }
  }
})
