(() => {
  let opening

  function database() {
    if (!opening) {
      opening = new Promise((resolve, reject) => {
        const request = indexedDB.open('christmas-preview-images', 1)
        request.onupgradeneeded = () => request.result.createObjectStore('images')
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
      })
      opening.catch(() => { opening = null })
    }
    return opening
  }

  async function access(mode, operation) {
    const db = await database()
    return new Promise((resolve, reject) => {
      const transaction = db.transaction('images', mode)
      const request = operation(transaction.objectStore('images'))
      transaction.oncomplete = () => resolve(request.result)
      transaction.onabort = () => reject(transaction.error)
      transaction.onerror = () => reject(transaction.error)
    })
  }

  function loadImage(url) {
    return new Promise((resolve, reject) => {
      const image = new Image()
      image.onload = () => resolve(image)
      image.onerror = () => reject(new Error('无法打开这张图片'))
      image.src = url
    })
  }

  window.ChristmasCardMedia = {
    async preview(file) {
      const { formats, maxBytes } = ChristmasCardContent
      if (!formats.some(format => file.type === 'image/' + format)) throw new Error('请选择 JPG、PNG、WebP 或 GIF')
      if (!file.size || file.size > maxBytes) throw new Error('单张图片需在 8 MB 内')
      const url = URL.createObjectURL(file)
      try {
        await loadImage(url)
        return { file, url }
      } catch (error) {
        URL.revokeObjectURL(url)
        throw error
      }
    },
    save(id, images) { return access('readwrite', store => store.put(images, id)) },
    read(id) { return access('readonly', store => store.get(id)) },
    remove(id) { return access('readwrite', store => store.delete(id)) }
  }
})()
