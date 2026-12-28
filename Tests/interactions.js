window.ExerciseTest = {
  async until(check, deadline = 7500) {
    const start = Date.now()
    while (!check()) {
      if (Date.now() - start > deadline) throw new Error('Délai de contrôle dépassé')
      await new Promise((resolve) => setTimeout(resolve, 35))
    }
  },
  click(selector) {
    const node = document.querySelector(selector)
    if (!node || node.disabled) throw new Error('Bouton indisponible ' + selector)
    node.click()
  },
  fill(selector, value) {
    const field = document.querySelector(selector)
    field.value = value
    field.dispatchEvent(new InputEvent('input', { bubbles: true, data: value, inputType: 'insertText' }))
  },
  tap(x, y) {
    const r = document.querySelector('.l-image').getBoundingClientRect()
    const clientX = r.left + x * r.width,
      clientY = r.top + y * r.height
    const node = document.elementFromPoint(clientX, clientY)
    if (!node || !node.closest('.l-image')) throw new Error('Clic en dehors de l’image')
    node.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1, clientX, clientY }))
  },
  async readerReady() {
    await this.until(() => document.querySelector('.l-stage[aria-busy="false"] .l-image img')?.naturalWidth)
  },
  async hit() {
    await this.readerReady()
    const n = document.querySelector('.l-target')
    const r = n.getBoundingClientRect()
    const x = r.left + r.width / 2,
      y = r.top + r.height / 2
    const node = document.elementFromPoint(x, y)
    if (!node || !node.closest('.l-target')) throw new Error('Cible inaccessible')
    node.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1, clientX: x, clientY: y }))
    const landing = document.querySelector('.l-landing')
    if (landing) {
      const end = landing.getBoundingClientRect()
      const frame = document.querySelector('.l-image').getBoundingClientRect()
      this.tap(
        (end.left + end.width / 2 - frame.left) / frame.width,
        (end.top + end.height / 2 - frame.top) / frame.height
      )
    }
    await this.until(() => !n.isConnected)
    const img = document.querySelector('.l-image img')
    if (img) await img.decode()
  },
  async exportAs(format) {
    const notice = document.querySelector('#toast')
    notice.hidden = true
    const job = window.Studio.dispatch('export')
    this.click('#make-' + format)
    await job
    if (
      notice.hidden ||
      notice.classList.contains('error') ||
      !notice.textContent.includes('.' + format + ' · ')
    )
      throw new Error('Export non confirmé pour le format ' + format)
  },
  async maskProof() {
    const step = current()
    const img = imageOf(step)
    const original = img.data
    const label = 'TEXTE_OCR_PRIVE'
    const asset = { ...img, words: [...img.words, { text: label, box: { x: 0.5, y: 0.5, w: 0.1, h: 0.05 } }] }
    const area = { x: 0.38, y: 0.41, w: 0.33, h: 0.093 }
    const doc = { ...guide, assets: { only: asset }, steps: [{ ...step, asset: 'only', masks: [area] }] }
    const out = await D.publish(doc, flatten)
    const text = readerHTML(out)
    if (
      text.includes(original) ||
      text.includes(label) ||
      text.includes('sourcePath') ||
      text.includes('webkit.messageHandlers')
    )
      return false
    const image = new Image()
    image.src = out.images[0].data
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = img.w
    canvas.height = img.h
    const context = canvas.getContext('2d')
    context.drawImage(image, 0, 0)
    const x = Math.floor(area.x * img.w),
      y = Math.floor(area.y * img.h)
    const w = Math.ceil((area.x + area.w) * img.w) - x,
      h = Math.ceil((area.y + area.h) * img.h) - y
    const masked = context.getImageData(x, y, w, h).data
    if (masked.length < 10000) return false
    for (let i = 0; i < masked.length; i += 4) {
      if (masked[i] !== 18 || masked[i + 1] !== 21 || masked[i + 2] !== 19 || masked[i + 3] !== 255)
        return false
    }
    return true
  },
  async autoImport() {
    window.importCheck = Studio.dispatch('new')
    await this.until(() => document.querySelector('#g-name'))
    this.fill('#g-name', 'Brouillon de lecture')
    this.click('[data-choice="demo"]')
    await this.until(() => document.querySelector('#seek'), 12000)
  }
}
