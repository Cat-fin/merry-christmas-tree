(function (factory) {
  if (typeof module === 'object') module.exports = factory()
  else window.ChristmasCardContent = factory()
})(function () {
  const emoji = [
    { symbol: '🎄', label: '圣诞树' }, { symbol: '🎁', label: '礼物' },
    { symbol: '❄️', label: '雪花' }, { symbol: '⛄', label: '雪人' },
    { symbol: '✨', label: '闪光' }, { symbol: '❤️', label: '爱心' }
  ]
  const formats = ['jpeg', 'png', 'gif', 'webp']
  return { emoji, formats, maxImages: 2, maxBytes: 8 * 1024 * 1024 }
})
