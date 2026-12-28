'use strict'
const { icon, logo, esc, pos, pad } = Graphics
const D = Declic
const $ = (s, node = document) => node.querySelector(s)
const $$ = (s, node = document) => Array.from(node.querySelectorAll(s))
const call = (op, args = {}) => window.webkit.messageHandlers.declic.postMessage({ op, ...args })
const id = () =>
  crypto.randomUUID?.() ||
  Array.from(crypto.getRandomValues(new Uint32Array(4)), (x) => x.toString(36)).join('')
const fmt = (n) => {
  const ticks = Math.round(n * 100)
  return `${pad(Math.floor(ticks / 6000))}:${pad(Math.floor(ticks / 100) % 60)},${pad(ticks % 100)}`
}
const field = (s, v) => {
  if (s) s.textContent = v
}
const count = (n, label, plural = label + 's') => n + ' ' + (n > 1 ? plural : label)
const btn = (doWhat, symbol, label, kind = 'tool', title = label) =>
  `<button type="button" class="${kind}" data-do="${doWhat}" title="${esc(title)}" aria-label="${esc(title)}">${symbol ? icon(symbol, 17) : ''}${esc(label)}</button>`
const tool = (op, name, label) => btn(op, name, '', 'icon-btn', label)
const fresh = (title = 'Mon guide', author = '') => ({ version: 1, title, author, steps: [], assets: {} })
let guide = fresh(),
  index = 0,
  mode = 'target',
  maskIndex = -1,
  zoom = 1,
  shift = { x: 0, y: 0 }
let isExample = false,
  dirty = false,
  chain = false,
  held = false,
  pointer = null,
  space = false,
  fit,
  serial = 0,
  changeId = 0,
  savedId = 0
let player = null,
  dialogEnd,
  toastTimer,
  readyResolve
const initialized = new Promise((resolve) => {
  readyResolve = resolve
})
const historyStack = new D.History()
const current = () => guide.steps[index]
const imageOf = (s = current()) => guide.assets[s?.asset]
const dialog = $('#dialog')
const canvas = $('#drawing')
const selectedBox = () =>
  mode === 'target'
    ? current()?.target
    : mode === 'drop'
      ? current()?.drop
      : mode === 'trap'
        ? current()?.trap?.box
        : current()?.masks[maskIndex]
const stage = $('#surface')
function message(text, error = false) {
  const box = $('#toast')
  clearTimeout(toastTimer)
  box.className = error ? 'error' : ''
  box.innerHTML = icon(error ? 'info' : 'ok', 17) + `<span>${esc(text)}</span>`
  box.hidden = false
  toastTimer = setTimeout(
    () => {
      box.hidden = true
    },
    error ? 5800 : 3000
  )
}
function handleError(e) {
  if (e?.message === 'Annulé') return
  const reason = typeof e === 'string' ? e : e?.message || 'Réessayez avec un autre fichier.'
  if (dialog.open) {
    const error = $('.d-error', dialog)
    if (error) {
      error.textContent = reason
      error.hidden = false
      return
    }
  }
  message(reason, true)
}
function refreshState() {
  dirty = changeId !== savedId
  field($('#title span'), guide.title || 'Guide sans titre')
  $('#example-tag').hidden = !isExample
  $('#title').classList.toggle('dirty', dirty)
  $('#play').disabled = $('#export').disabled = !current()
  $('#script').disabled = $('#chain').disabled = !current()
  $('[data-do=save]').disabled = !current()
  $('[data-do=undo]').disabled = !historyStack.canUndo
  $('[data-do=redo]').disabled = !historyStack.canRedo
  call('state', { dirty, title: guide.title, hasSteps: !!current() }).catch(handleError)
}
function remember(group = null) {
  historyStack.remember(
    {
      guide: { ...guide, assets: { ...guide.assets }, steps: structuredClone(guide.steps) },
      index,
      mode,
      maskIndex,
      changeId
    },
    group
  )
  changeId = ++serial
}
function snapshot() {
  return { guide, index, mode, maskIndex, changeId }
}
function moveHistory(op) {
  const next = historyStack[op](snapshot())
  ;({ guide, index, mode, maskIndex, changeId } = next)
  resetView()
  redraw()
}
async function setDocument(doc, options = {}) {
  await call('document', options.id ? { id: options.id } : {})
  guide = doc
  index = 0
  mode = 'target'
  maskIndex = -1
  isExample = !!options.example
  historyStack.clear()
  savedId = changeId = ++serial
  if (options.changed) changeId = ++serial
  resetView()
  redraw()
}
function resetView() {
  zoom = 1
  shift = { x: 0, y: 0 }
  pointer = null
  $('#snap').hidden = true
  $('#sketch').hidden = true
}
function layout() {
  const img = imageOf()
  if (!img || !stage.clientWidth || !stage.clientHeight) return
  const width = stage.clientWidth,
    height = stage.clientHeight
  const scale = Math.min(width / img.w, height / img.h) * zoom
  const w = Math.round(scale * img.w),
    h = Math.round(scale * img.h)
  const dx = Math.max(0, (w - width) / 2),
    dy = Math.max(0, (h - height) / 2)
  shift.x = D.clamp(shift.x, -dx, dx)
  shift.y = D.clamp(shift.y, -dy, dy)
  fit = { w, h, scale }
  Object.assign(canvas.style, {
    width: w + 'px',
    height: h + 'px',
    left: Math.round((width - w) / 2 + shift.x) + 'px',
    top: Math.round((height - h) / 2 + shift.y) + 'px'
  })
  field($('#scale'), Math.round(scale * 100) + ' %')
  $('[data-do=zoomOut]').disabled = zoom <= 1
  $('[data-do=zoomIn]').disabled = zoom >= 6
}
function zoomTo(value, anchor = selectedBox()) {
  zoom = D.clamp(value, 1, 6)
  shift = { x: 0, y: 0 }
  layout()
  if (anchor && fit && zoom > 1) {
    shift.x = (0.5 - anchor.x - anchor.w / 2) * fit.w
    shift.y = (0.5 - anchor.y - anchor.h / 2) * fit.h
    layout()
  }
  updateHint()
}
function select(i, keepMode = false) {
  if (i < 0 || i >= guide.steps.length) return
  index = i
  maskIndex = -1
  historyStack.breakGroup()
  if (!keepMode) mode = 'target'
  resetView()
  redraw()
}
function setMode(next) {
  mode = next
  maskIndex = next === 'mask' ? current()?.masks.length - 1 : -1
  $('#snap').hidden = true
  drawZones()
  drawInspector()
  updateHint()
}
function updateHint() {
  const s = current()
  $$('[data-mode]').forEach((node) => {
    const active =
      mode === node.dataset.mode ||
      (mode === 'drop' && node.dataset.mode === 'target' && node.closest('.modes'))
    node.setAttribute('aria-pressed', !!active)
    node.classList.toggle('chosen', !!active)
    node.disabled = !s || (!s.target && node.dataset.mode === 'trap')
  })
  $('#chain').setAttribute('aria-pressed', chain)
  if (!s) return
  const text =
    zoom > 1
      ? 'Espace + glisser pour se déplacer'
      : mode === 'mask'
        ? 'Tracez un rectangle sur la zone à masquer.'
        : mode === 'trap'
          ? 'Désignez un autre choix à expliquer.'
          : s.drop
            ? mode === 'drop'
              ? 'Tracez ou déplacez l’arrivée (2).'
              : 'Tracez ou déplacez le départ (1).'
            : chain
              ? 'Chaque nouvelle cible passe à l’étape suivante.'
              : 'Cliquez sur du texte ou tracez une zone.'
  field($('.stage-note'), text)
}
function drawZones() {
  const s = current()
  const marks = $('#marks')
  if (!s) {
    marks.replaceChildren()
    return
  }
  function region(box, kind, number = -1) {
    const active = mode === kind && (kind !== 'mask' || maskIndex === number)
    const cap =
      kind === 'mask'
        ? active
          ? icon('hide', 14)
          : ''
        : kind === 'trap'
          ? icon('message', 13)
          : kind === 'drop'
            ? '2'
            : s.drop
              ? '1'
              : String(index + 1)
    const position = box.y < 0.09 ? 'below' : ''
    return `<div class="region ${kind} ${active ? 'active' : ''} ${position} ${box.x < 0.025 ? 'inset' : ''}" data-region="${kind}" data-n="${number}" style="${pos(box)}">
      ${cap ? `<b>${cap}</b>` : ''}${active ? ['nw', 'ne', 'sw', 'se'].map((c) => `<i data-handle="${c}" class="knob ${c}"></i>`).join('') : ''}</div>`
  }
  marks.innerHTML =
    (s.drop && s.target ? Graphics.trace(s.target, s.drop, imageOf()) + region(s.drop, 'drop') : '') +
    (s.trap ? region(s.trap.box, 'trap') : '') +
    (s.target ? region(s.target, 'target') : '') +
    s.masks.map((b, n) => region(b, 'mask', n)).join('')
}
function showCrop() {
  const preview = $('#detail'),
    s = current(),
    b = selectedBox()
  if (!preview || !s || !b) return
  const W = preview.clientWidth,
    H = preview.clientHeight
  if (!W || !H) return
  // Le détail et le montage affichent la même source. Le recadrage reste valide
  // lorsque le premier décodage de WebKit se termine après la mise en page.
  const source = imageOf(s)
  const cx = (b.x + b.w / 2) * source.w,
    cy = (b.y + b.h / 2) * source.h
  const bw = b.w * source.w,
    bh = b.h * source.h
  // Près d’un bord, agrandir le détail au lieu de décaler la cible.
  // Garder le cadre entier, avec quatre pixels libres de chaque côté.
  const fill = Math.max(W / (2 * Math.min(cx, source.w - cx)), H / (2 * Math.min(cy, source.h - cy)))
  const scale = Math.min(
    1 / 0.66,
    (W - 8) / bw,
    (H - 8) / bh,
    Math.max(fill, Math.min(W / (bw * 1.7), H / (bh * 2)))
  )
  const w = source.w * scale,
    h = source.h * scale
  if (!preview.firstElementChild) {
    preview.innerHTML = '<span class="crop-image"><img alt="" draggable="false"><span></span></span>'
    $('img', preview).src = source.data
  }
  const layer = preview.firstElementChild
  // Le centre suit le panneau dès la mise en page, avant le prochain calcul du zoom.
  Object.assign(layer.style, {
    width: w + 'px',
    height: h + 'px',
    left: `calc(50% - ${cx * scale}px)`,
    top: `calc(50% - ${cy * scale}px)`
  })
  layer.lastElementChild.innerHTML =
    `<b class="crop-frame ${mode}" style="${pos(b)}"></b>` +
    s.masks.map((r) => `<i class="crop-mask" style="${pos(r)}"></i>`).join('')
}
const cropObserver = new ResizeObserver(showCrop)
function growField(t) {
  t.style.height = 'auto'
  t.style.height = t.scrollHeight + 2 + 'px'
}
function drawInspector() {
  cropObserver.disconnect()
  const s = current(),
    root = $('#inspector-content')
  if (!s) {
    root.innerHTML = `<div class="empty-info"><h2>Un geste par étape</h2><p>Choisissez une image, indiquez où cliquer et écrivez la consigne.</p><p>Votre destinataire pourra s’exercer sans modifier son appareil.</p>${btn('help', 'book', 'Prise en main', 'outline')}</div>`
    return
  }
  const b = selectedBox()
  const top = `<div class="row ins-heading">
    <strong>Étape ${pad(index + 1)} <span>/ ${pad(guide.steps.length)}</span></strong>
    <div class="spacer"></div>
    ${tool('prev', 'left', 'Étape précédente')}${tool('next', 'right', 'Étape suivante')}
    <i class="v-line"></i>${tool('more', 'more', 'Options de l’étape')}
  </div>`
  let body = ''
  if (mode === 'target' || mode === 'drop') {
    body = `<div class="write-step">
      <textarea id="instruction" data-field="title" rows="1" maxlength="140" spellcheck="true" placeholder="Que faut-il faire ?" aria-label="Consigne">${esc(s.title)}</textarea>
      <textarea id="note" data-field="note" rows="1" maxlength="480" spellcheck="true" placeholder="Ajoutez une explication…" aria-label="Explication">${esc(s.note)}</textarea>
    </div>
    <div class="sub-section">
      <div class="row"><label for="behavior">Action</label><select id="behavior" aria-label="Action attendue">
        <option value="click" ${s.target && !s.drop ? 'selected' : ''}>Cliquer sur la cible</option>
        <option value="drag" ${s.drop ? 'selected' : ''}>Faire glisser</option>
        <option value="read" ${s.target ? '' : 'selected'}>Lire et continuer</option>
      </select></div>
      ${
        s.drop
          ? `<div class="points" role="group" aria-label="Zone à modifier">
        <button data-mode="target"><span>1</span>Départ</button>
        <button data-mode="drop"><span>2</span>Arrivée</button></div>`
          : ''
      }
      ${
        b
          ? `<button class="detail-button" data-do="focus" title="Agrandir la cible" aria-label="Agrandir la cible"><span id="detail" aria-hidden="true"></span><i>${icon('zoom', 14)}</i></button>`
          : `<div class="aside-tip">Cliquez dans l’image pour passer à une étape interactive.</div>`
      }
    </div>
    <div class="sub-section short">
      <button class="ins-row" data-mode="trap" ${s.target ? '' : 'disabled'}><span class="tint-peach">${icon('message', 18)}</span><div><b>Fausse piste</b><small>${esc(s.trap?.text || 'Expliquer une erreur fréquente')}</small></div>${icon(s.trap ? 'right' : 'add', 16)}</button>
      <button class="ins-row" data-mode="mask"><span class="tint-grey">${icon('hide', 18)}</span><div><b>Zones masquées</b><small>${s.masks.length ? count(s.masks.length, 'masque sur cette image', 'masques sur cette image') : 'Cacher des informations privées'}</small></div>${icon(s.masks.length ? 'right' : 'add', 16)}</button>
    </div>`
  } else if (mode === 'trap') {
    body = `<div class="side-mode"><h2>Fausse piste</h2>
      <p>Indiquez un choix que l’on pourrait confondre avec la cible. Un clic à cet endroit affichera votre explication.</p>
      ${
        b
          ? `<span id="detail" aria-hidden="true"></span><label for="correction">Message en cas d’erreur</label>
        <textarea id="correction" class="input" data-field="trap" maxlength="260" rows="4" placeholder="Pourquoi ce choix est-il différent ?">${esc(s.trap.text)}</textarea>`
          : `<div class="aside-tip peach">Tracez la zone à expliquer sur l’image.</div>`
      }
      <div class="row">${b ? btn('removeZone', 'trash', 'Retirer', 'quiet') : ''}<div class="spacer"></div>${btn('done', null, 'Terminé', 'primary')}</div>
    </div>`
  } else {
    const flagged = imageOf(s).words.filter((w) => w.flag && !D.concealed(s, w.box)).length
    body = `<div class="side-mode"><h2>Masques</h2>
      <p>Recouvrez ce que le lecteur ne doit pas voir. L’export remplace les pixels des zones masquées.</p>
      ${flagged ? btn('autoMask', 'hide', 'Masquer les mentions repérées (' + flagged + ')', 'outline full') : ''}
      <div class="mask-list">${s.masks.map((m, i) => `<button data-mask="${i}" aria-pressed="${i === maskIndex}">${icon('lock', 15)} Zone ${pad(i + 1)} <span>${Math.round(m.w * imageOf().w)} × ${Math.round(m.h * imageOf().h)}</span></button>`).join('') || '<div class="aside-tip">Tracez un rectangle ou cliquez sur un texte.</div>'}</div>
      ${b && guide.steps.length > 1 ? btn('everywhere', 'copy', 'Même zone sur toutes les étapes', 'outline full') : ''}
      <div class="row">${b ? btn('removeZone', 'trash', 'Retirer', 'quiet') : ''}<div class="spacer"></div>${btn('done', null, 'Terminé', 'primary')}</div>
      <p class="smaller">Le projet modifiable conserve les originaux. Vérifiez aussi vos consignes avant de les partager.</p>
    </div>`
  }
  root.innerHTML = top + body
  $('[data-do=prev]', root).disabled = index === 0
  $('[data-do=next]', root).disabled = index === guide.steps.length - 1
  root.scrollTop = 0
  $$('.write-step textarea').forEach(growField)
  showCrop()
  const preview = $('#detail', root)
  if (preview) cropObserver.observe(preview)
}
const thumbCache = new WeakMap()
async function reduced(image) {
  const source = new Image()
  source.src = image.data
  await source.decode()
  const scale = Math.min(1, 352 / Math.max(image.w, image.h))
  const tile = document.createElement('canvas')
  tile.width = Math.max(1, Math.round(image.w * scale))
  tile.height = Math.max(1, Math.round(image.h * scale))
  const ctx = tile.getContext('2d', { alpha: false })
  if (!ctx) throw new Error('Impossible de préparer les vignettes.')
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(source, 0, 0, tile.width, tile.height)
  const data = tile.toDataURL('image/jpeg', 0.91)
  tile.width = 0
  tile.height = 0
  return data
}
function showThumbs(root) {
  const pending = $$('img[data-asset]', root)[Symbol.iterator]()
  async function load() {
    for (let item = pending.next(); !item.done; item = pending.next()) {
      const el = item.value
      if (!el.isConnected) return
      const image = guide.assets[el.dataset.asset]
      if (!image) continue
      if (!thumbCache.has(image)) thumbCache.set(image, reduced(image))
      try {
        const data = await thumbCache.get(image)
        if (el.isConnected) el.src = data
      } catch {
        thumbCache.delete(image)
        if (el.isConnected) el.alt = 'Aperçu indisponible'
      }
    }
  }
  // Deux décodages au plus pour la liste, même sur un guide de 80 étapes.
  void load()
  void load()
}
function thumb(s, i, withTitle = true) {
  const img = imageOf(s)
  const ratio = img.w / img.h / (16 / 9)
  return `<div class="thumb"> <div class="thumb-picture" style="width:${Math.min(1, ratio) * 100}%;height:${Math.min(1, 1 / ratio) * 100}%"><img alt="" draggable="false" data-asset="${esc(s.asset)}">${s.masks.map((b) => `<i style="${pos(b)}"></i>`).join('')}${s.target ? `<b style="${pos(s.target)}"></b>` : ''}${s.drop ? `<b class="landing" style="${pos(s.drop)}"></b>` : ''}</div>
            <span class="order">${pad(i + 1)}</span>${s.masks.length ? `<span class="mini-lock">${icon('lock', 10)}</span>` : ''}</div>${withTitle ? `<span class="caption">${esc(s.title || 'À compléter')}</span>` : ''}`
}
function drawTimeline(center = false) {
  const track = $('#track')
  field($('#nb'), guide.steps.length)
  const left = track.scrollLeft
  track.innerHTML =
    guide.steps
      .map(
        (s, i) =>
          `<div role="listitem" class="film-item"><button class="clip ${i === index ? 'selected' : ''}" data-index="${i}" title="${esc(s.title || 'Étape ' + (i + 1))}" aria-current="${i === index ? 'step' : 'false'}" draggable="true">${thumb(s, i)}</button></div>`
      )
      .join('') +
    `<button class="end-add" data-do="import" title="Ajouter des images ou des vidéos" aria-label="Ajouter des images ou des vidéos">${icon('add', 23)}</button>`
  track.scrollLeft = left
  showThumbs(track)
  const selected = $('.selected', track)
  if (center && selected) selected.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}
function redraw() {
  refreshState()
  const s = current()
  $('#empty').hidden = !!s
  canvas.hidden = !s
  $('.stage-foot').style.visibility = s ? 'visible' : 'hidden'
  if (s) {
    const a = imageOf()
    if ($('#image').getAttribute('src') !== a.data) $('#image').src = a.data
    $('.origin').innerHTML = Number.isFinite(a.time)
      ? `${icon('movie', 14)}${fmt(a.time)}`
      : `${icon('picture', 14)}${a.w} × ${a.h}`
  } else {
    $('#image').removeAttribute('src')
  }
  layout()
  drawZones()
  drawInspector()
  drawTimeline(true)
  updateHint()
}
function reorder(from, to) {
  if (from === to || from < 0 || to < 0 || from >= guide.steps.length || to >= guide.steps.length) return
  remember()
  const [s] = guide.steps.splice(from, 1)
  guide.steps.splice(to, 0, s)
  select(to)
}
function duplicate() {
  if (!current()) return
  if (guide.steps.length >= D.maxSteps) {
    message('Ce guide contient déjà 80 étapes.', true)
    return
  }
  remember()
  guide.steps.splice(index + 1, 0, { ...structuredClone(current()), id: id() })
  select(index + 1)
}
function removeStep() {
  if (!current()) return
  remember()
  const [old] = guide.steps.splice(index, 1)
  if (!guide.steps.some((s) => s.asset === old.asset)) delete guide.assets[old.asset]
  index = Math.max(0, Math.min(index, guide.steps.length - 1))
  mode = 'target'
  resetView()
  redraw()
  message('Étape retirée. Utilisez ⌘Z pour la rétablir.')
}
function writeZone(b, kind = mode, n = maskIndex) {
  const s = current()
  if (kind === 'target') s.target = b
  else if (kind === 'drop') s.drop = b
  else if (kind === 'trap') s.trap = { box: b, text: s.trap?.text || '' }
  else if (n >= 0) s.masks[n] = b
  else {
    s.masks.push(b)
    maskIndex = s.masks.length - 1
  }
}
function changeAction(action) {
  const s = current()
  remember()
  mode = 'target'
  if (action === 'read') {
    s.target = null
    s.trap = null
    delete s.drop
  } else if (action === 'drag') {
    if (s.target) mode = 'drop'
    else s.target = D.around(0.28, 0.5, 0.13, 0.11)
    s.drop = D.around(s.target.x + s.target.w / 2 < 0.5 ? 0.72 : 0.28, 0.5, 0.13, 0.11)
  } else {
    s.target ??= D.around(0.5, 0.5, 0.12, 0.08)
    delete s.drop
  }
  redraw()
}
function autoLabel(s, w) {
  if (!s.title.trim() && w && w.text.length < 76 && !w.flag) s.title = `Cliquez sur « ${w.text} ».`
}
function addZone(box, word) {
  const s = current()
  if (!s) return
  if (mode === 'mask' && s.masks.length >= 300) {
    message('Cette étape contient déjà 300 masques.', true)
    return
  }
  remember()
  writeZone(box, mode, -1)
  if (mode === 'target' && !s.drop) autoLabel(s, word)
  if (mode === 'target' && s.drop) {
    mode = 'drop'
    redraw()
    return
  }
  if (chain && (mode === 'target' || mode === 'drop') && index < guide.steps.length - 1) select(index + 1)
  else {
    redraw()
    if (mode === 'trap' && !s.trap.text) $('#correction')?.focus()
    if ((mode === 'target' || mode === 'drop') && !s.title.trim()) $('#instruction')?.focus()
  }
}
function coords(e) {
  const r = canvas.getBoundingClientRect()
  return { x: D.clamp((e.clientX - r.left) / r.width), y: D.clamp((e.clientY - r.top) / r.height) }
}
function pointerStart(e) {
  if (!current() || e.button !== 0) return
  canvas.focus({ preventScroll: true })
  const region = e.target.closest('[data-region]'),
    p = coords(e)
  const pan = space && zoom > 1
  if (
    !pan &&
    current().drop &&
    ['target', 'drop'].includes(mode) &&
    ['target', 'drop'].includes(region?.dataset.region) &&
    mode !== region.dataset.region
  ) {
    setMode(region.dataset.region)
  }
  let drag = 'new',
    original = null
  if (pan) drag = 'pan'
  else if (region && region.dataset.region === mode) {
    drag = e.target.dataset.handle || 'move'
    if (mode === 'mask') maskIndex = Number(region.dataset.n)
    original = { ...selectedBox() }
    if (mode === 'mask') {
      drawZones()
      drawInspector()
    }
  }
  pointer = {
    p,
    x: e.clientX,
    y: e.clientY,
    drag,
    original,
    shift: { ...shift },
    moved: false,
    alt: e.altKey
  }
  canvas.setPointerCapture(e.pointerId)
  $('#snap').hidden = true
  e.preventDefault()
}
function pointerMove(e) {
  if (!current()) return
  const p = coords(e)
  if (!pointer) {
    const w =
      !e.altKey && !space && !e.target.closest('[data-region]') && D.word(imageOf(), current(), p.x, p.y)
    $('#snap').hidden = !w
    if (w) $('#snap').style.cssText = pos(D.labelBox(imageOf(), w))
    return
  }
  const { p: start, drag, original: r } = pointer
  const dx = e.clientX - pointer.x,
    dy = e.clientY - pointer.y
  if (!pointer.moved && Math.hypot(dx, dy) < 4) return
  pointer.moved = true
  if (drag === 'pan') {
    shift = { x: pointer.shift.x + dx, y: pointer.shift.y + dy }
    layout()
    return
  }
  if (drag === 'new') pointer.box = D.rect(start.x, start.y, p.x, p.y)
  else if (drag === 'move')
    pointer.box = {
      ...r,
      x: D.clamp(r.x + p.x - start.x, 0, 1 - r.w),
      y: D.clamp(r.y + p.y - start.y, 0, 1 - r.h)
    }
  else
    pointer.box = D.rect(
      drag.endsWith('w') ? r.x + r.w : r.x,
      drag.startsWith('n') ? r.y + r.h : r.y,
      p.x,
      p.y
    )
  const v = $('#sketch')
  v.hidden = false
  v.className = mode
  v.style.cssText = pos(pointer.box)
}
function pointerEnd(e) {
  if (!pointer) return
  const { drag, p, box, moved, alt } = pointer
  pointer = null
  $('#sketch').hidden = true
  if (e.type === 'pointercancel' || drag === 'pan') return
  if (drag !== 'new') {
    if (moved && box?.w > 0.001 && box.h > 0.001) {
      remember()
      writeZone(box)
      redraw()
    }
    return
  }
  const w = !alt && !moved ? D.word(imageOf(), current(), p.x, p.y) : null
  const b =
    moved && box?.w > 0.002 && box.h > 0.002
      ? box
      : w
        ? D.labelBox(imageOf(), w)
        : D.around(
            p.x,
            p.y,
            Math.min(0.4, Math.max(0.04, 48 / fit.w)),
            Math.min(0.4, Math.max(0.05, 32 / fit.h))
          )
  addZone(b, w)
}
function nudge(e) {
  const box = selectedBox(),
    img = imageOf()
  if (!img || !box) return
  const dx = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft')
  const dy = Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp')
  const pace = e.shiftKey ? 10 : 1
  remember('nudge' + index + mode + maskIndex)
  writeZone({
    ...box,
    x: D.clamp(box.x + (dx * pace) / img.w, 0, 1 - box.w),
    y: D.clamp(box.y + (dy * pace) / img.h, 0, 1 - box.h)
  })
  drawZones()
  drawTimeline()
  showCrop()
  refreshState()
}
function removeZone() {
  if (!selectedBox()) return
  remember()
  if (mode === 'trap') current().trap = null
  else if (mode === 'target') {
    current().target = null
    current().trap = null
    delete current().drop
  } else if (mode === 'drop') {
    delete current().drop
    mode = 'target'
  } else {
    current().masks.splice(maskIndex, 1)
    maskIndex = current().masks.length - 1
  }
  redraw()
}
function applyEverywhere() {
  const b = selectedBox()
  if (!b || mode !== 'mask') return
  const others = guide.steps.filter(
    (s) => !s.masks.some((r) => ['x', 'y', 'w', 'h'].every((k) => Math.abs(b[k] - r[k]) < 0.00001))
  )
  if (!others.length) {
    message('Cette zone est déjà masquée partout.')
    return
  }
  if (others.some((s) => s.masks.length >= 300)) {
    message('Une étape contient déjà 300 masques.', true)
    return
  }
  remember()
  for (const s of others) s.masks.push({ ...b })
  redraw()
  message('Même emplacement masqué sur ' + count(others.length, 'autre étape', 'autres étapes') + '.')
}
function maskFlags(s, image) {
  const flagged = image.words.filter((w) => w.flag && !D.concealed(s, w.box))
  for (const w of flagged.slice(0, 300 - s.masks.length)) s.masks.push(D.grow(w.box, 0.008, 0.01))
  return flagged.length
}
function editText(e) {
  const s = current(),
    t = e.target,
    k = t.dataset.field
  if (!k || !s) return
  remember(k + '-' + s.id)
  if (k === 'trap') s.trap.text = t.value
  else s[k] = t.value
  if (k !== 'trap') growField(t)
  if (k === 'title') field($('.selected .caption'), s.title || 'À compléter')
  refreshState()
}
function popover(anchor, items) {
  const popup = $('#popup')
  if (!popup.hidden) {
    popup.hidden = true
    return
  }
  popup.innerHTML = items
    .map((v) =>
      v === null
        ? '<hr>'
        : `<button data-do="${v[0]}" ${v[4] ? 'disabled' : ''}>${icon(v[1], 16)} <span>${esc(v[2])}</span>${v[3] ? `<kbd>${v[3]}</kbd>` : ''}</button>`
    )
    .join('')
  popup.hidden = false
  const r = anchor.getBoundingClientRect()
  popup.style.left = Math.max(12, Math.min(r.left, innerWidth - popup.offsetWidth - 12)) + 'px'
  popup.style.top = Math.max(12, Math.min(r.bottom + 8, innerHeight - popup.offsetHeight - 12)) + 'px'
  $('button:not(:disabled)', popup)?.focus({ preventScroll: true })
}
function menu() {
  popover($('.brand'), [
    ['new', 'add', 'Nouveau guide…', '⌘N'],
    ['open', 'folder', 'Ouvrir un projet…', '⌘O'],
    ['import', 'picture', 'Importer…', '⌘I'],
    null,
    ['save', 'save', 'Enregistrer le projet', '⌘S', !current()],
    ['saveAs', 'copy', 'Enregistrer sous…', '⇧⌘S', !current()],
    ['export', 'export', 'Exporter…', '⌘E', !current()],
    null,
    ['example', 'book', 'Exercice Luciole'],
    ['help', 'help', 'Prise en main', '?'],
    ['about', 'info', 'À propos de Déclic']
  ])
}
function more() {
  popover($('[data-do=more]'), [
    ['duplicate', 'copy', 'Dupliquer', '⌘D'],
    ['before', 'left', 'Déplacer à gauche', null, index === 0],
    ['after', 'right', 'Déplacer à droite', null, index === guide.steps.length - 1],
    null,
    ['remove', 'trash', 'Retirer de la séquence']
  ])
}
function closeDialog(value = null) {
  if (dialog.open) dialog.close()
  dialog.oncancel = null
  const cb = dialogEnd
  dialogEnd = null
  dialog.replaceChildren()
  cb?.(value)
}
function modal(markup, cls = '', init = null) {
  if (dialog.open) closeDialog()
  $('#popup').hidden = true
  dialog.className = cls
  dialog.innerHTML = markup + '<p class="d-error" role="alert" hidden></p>'
  dialog.showModal()
  return new Promise((resolve) => {
    dialogEnd = resolve
    dialog.oncancel = (e) => {
      e.preventDefault()
      closeDialog()
    }
    dialog.onclick = (e) => {
      const choice = e.target.closest('[data-choice]')
      if (choice) closeDialog(choice.dataset.choice)
    }
    init?.(dialog)
  })
}
const titleRow = (t) =>
  `<header class="d-title"><h2>${esc(t)}</h2><button data-choice="" class="icon-btn" aria-label="Fermer">${icon('close')}</button></header>`
const choice = (value, text, style = 'primary') =>
  `<button type="button" data-choice="${value}" class="${style}">${esc(text)}</button>`
const inputs = (
  name,
  author
) => `<label class="d-label" for="g-name">Nom du guide</label><input id="g-name" autocomplete="off" class="input" maxlength="120" value="${esc(name)}" placeholder="Donnez un nom au guide">
  <label class="d-label" for="g-author">Signature <span>facultative</span></label><input id="g-author" maxlength="80" autocomplete="off" class="input" value="${esc(author)}" placeholder="Votre nom ou celui du projet">`
async function properties(newFile = false) {
  let name = newFile ? '' : guide.title,
    author = newFile ? '' : guide.author
  const op = await modal(
    titleRow(newFile ? 'Nouveau guide' : 'Nom et signature') +
      inputs(name, author) +
      (newFile
        ? `<div class="source-grid">
      <button data-choice="files">${icon('picture', 23)}<strong>Images ou vidéo</strong><small>Choisir sur ce Mac</small></button>
      <button data-choice="demo">${icon('movie', 23)}<strong>Vidéo d’exercice</strong><small>Luciole · 20 s</small></button></div>`
        : '') +
      `<footer>${choice('', 'Annuler', 'quiet')}${choice('ok', newFile ? 'Commencer sans fichier' : 'Terminé', newFile ? 'outline' : 'primary')}</footer>`,
    'settings',
    (box) => {
      const a = $('#g-name', box),
        b = $('#g-author', box)
      a.focus()
      a.select()
      a.oninput = () => {
        name = a.value
      }
      b.oninput = () => {
        author = b.value
      }
      for (const field of [a, b])
        field.onkeydown = (e) => {
          if (e.key === 'Enter' && !e.isComposing) closeDialog(newFile ? 'files' : 'ok')
        }
    }
  )
  if (!op) return
  name = name.trim() || 'Mon guide'
  author = author.trim()
  if (!newFile) {
    if (name !== guide.title || author !== guide.author) {
      remember()
      guide.title = name
      guide.author = author
      refreshState()
    }
    return
  }
  const draft = fresh(name, author)
  if (op === 'ok') {
    await setDocument(draft, { changed: name !== 'Mon guide' || !!author })
    return
  }
  const sources = await call(op === 'demo' ? 'exerciseMovie' : 'pick')
  if (sources) await MediaInput.importFiles(sources, draft)
}
async function acceptReplacement() {
  if (!dirty) return true
  const op = await modal(
    titleRow('Conserver vos modifications ?') +
      `<p>Le projet modifiable garde les images originales, y compris les zones masquées.</p>
    <footer>${choice('', 'Annuler', 'quiet')}${choice('discard', 'Continuer sans enregistrer', 'outline')}${current() ? choice('save', 'Enregistrer') : ''}</footer>`,
    'confirm'
  )
  return op === 'discard' || (op === 'save' && (await Exchange.saveProject()))
}
async function searchDialog() {
  if (!current()) return
  let results = []
  const op = await modal(
    titleRow('Rechercher dans les images') +
      `<input id="query" type="search" class="input" placeholder="Un mot, même sans les accents…" aria-label="Texte à retrouver"><div id="results"></div><footer id="mask-results" hidden></footer>`,
    'searcher',
    () => {
      const input = $('#query'),
        zone = $('#results')
      input.focus()
      function update() {
        results = D.search(guide, input.value)
        const footer = $('#mask-results')
        footer.hidden = !results.length
        footer.innerHTML = choice(
          'mask',
          'Masquer ' + count(results.length, 'ligne trouvée', 'lignes trouvées'),
          'outline'
        )
        zone.innerHTML =
          results
            .slice(0, 200)
            .map(
              (hit, i) =>
                `<button data-choice="${i}"><span>${pad(hit.i + 1)}</span><b>${esc(hit.text)}</b>${icon('cross', 16)}</button>`
            )
            .join('') ||
          `<p>${input.value ? 'Aucun texte visible ne correspond à cette recherche.' : 'Recherchez un bouton ou un libellé, puis sélectionnez-le pour placer la cible.'}</p>`
      }
      input.oninput = update
      input.onkeydown = (e) => {
        if (e.key === 'Enter' && results.length) closeDialog('0')
      }
      update()
    }
  )
  if (!op) return
  if (op === 'mask') {
    const next = { steps: structuredClone(guide.steps) }
    const number = D.maskResults(next, results)
    remember()
    guide.steps = next.steps
    select(results[0].i)
    setMode('mask')
    message(
      count(number, 'ligne masquée', 'lignes masquées') + '. Vérifiez les images avant de les partager.'
    )
    return
  }
  const hit = results[Number(op)]
  if (!hit) return
  select(hit.i)
  addZone(D.labelBox(imageOf(), hit), hit)
}
function help(about = false) {
  return modal(
    titleRow(about ? 'À propos de Déclic' : 'Prise en main') +
      (about
        ? `<div class="about">${logo()}<h3>Déclic <small>1.0</small></h3><p>Créez un exercice à partir de vos captures. Tout le traitement se fait sur ce Mac. Aucun compte, aucun serveur.</p>
      <p>Luciole est un studio photo fictif. La démonstration montre comment refuser l’accès à une caméra. Elle ne demande aucune autorisation et n’active aucun appareil.</p></div>`
        : `<div class="help-list">
    <article><span>1</span><div><strong>Importez un geste.</strong><p>Déposez des captures ou une vidéo. Déclic repère les pauses. Vérifiez la sélection et ajoutez un instant si besoin.</p></div></article>
    <article><span>2</span><div><strong>Désignez ce qu’il faut faire.</strong><p>Cliquez sur un texte ou tracez une zone. Avec « Depuis un texte », collez une consigne par ligne en mettant le libellé à viser entre guillemets. Vérifiez les cibles proposées.</p></div></article>
    <article><span>3</span><div><strong>Prévoyez les hésitations.</strong><p>Une fausse piste explique un autre choix. Masquez les informations privées et relisez les consignes.</p></div></article>
    <article><span>4</span><div><strong>Essayez, puis exportez.</strong><p>Partagez le fichier HTML pour s’exercer ou le PDF pour imprimer. Gardez le projet Déclic pour vous. Il contient les originaux.</p></div></article></div>
    <div class="shortcuts">${[
      ['⌘I', 'Importer'],
      ['⌘F', 'Chercher un texte'],
      ['⌘D', 'Dupliquer'],
      ['⌘Z', 'Annuler'],
      ['C / F / M', 'Choisir l’outil'],
      ['Z', 'Agrandir'],
      ['⌥ + clic', 'Ignorer le texte'],
      ['← →', 'Changer d’étape']
    ]
      .map(([key, text]) => `<div><kbd>${key}</kbd>${text}</div>`)
      .join('')}</div>`) +
      `<footer>${choice('ok', 'Fermer', about ? 'primary' : 'quiet')}${about ? '' : choice('tour', 'Faire l’exercice guidé')}</footer>`,
    about ? '' : 'help-dialog'
  )
}
async function dispatch(op, value) {
  try {
    if (op === 'progress') {
      const fill = $('#meter')
      if (fill) fill.value = value
      return
    }
    if (op === 'leave' || op === 'drag') {
      $('#drop').hidden = op !== 'drag' || !!player || dialog.open
      return
    }
    if (op === 'error') {
      handleError(value)
      return
    }
    if (op === 'files') await initialized
    if (op === 'saveClose' && !held) {
      if (batch) {
        message('Terminez ou annulez l’opération en cours avant de fermer.', true)
        return
      }
      if (dialog.open) closeDialog()
      if (player) {
        player.destroy()
        exitReader()
      }
    }
    if (player) {
      if (op === 'play') {
        player.destroy()
        exitReader()
      }
      return
    }
    if (dialog.open || held) return
    if (op !== 'menu' && op !== 'more') $('#popup').hidden = true
    switch (op) {
      case 'menu':
        menu()
        break
      case 'more':
        more()
        break
      case 'help':
      case 'about':
        if ((await help(op === 'about')) === 'tour') await Exchange.play(true)
        break
      case 'tour':
        await Exchange.play(true)
        break
      case 'title':
        await properties()
        break
      case 'new':
        if (await acceptReplacement()) await properties(true)
        break
      case 'example':
        if (await acceptReplacement()) await loadExample()
        break
      case 'open':
      case 'import':
      case 'movieDemo':
      case 'files':
      case 'paste':
        await MediaInput.receive(op, value)
        break
      case 'save':
      case 'saveAs':
      case 'saveClose':
        if ((await Exchange.saveProject(op === 'saveAs')) && op === 'saveClose') await call('savedClose')
        break
      case 'play':
        await Exchange.play()
        break
      case 'export':
        await Exchange.exportDialog()
        break
      case 'search':
        await searchDialog()
        break
      case 'script':
        await scriptDialog()
        break
      case 'undo':
      case 'redo':
        moveHistory(op)
        break
      case 'prev':
        select(index - 1)
        break
      case 'next':
        select(index + 1)
        break
      case 'before':
        reorder(index, index - 1)
        break
      case 'after':
        reorder(index, index + 1)
        break
      case 'duplicate':
        duplicate()
        break
      case 'remove':
        removeStep()
        break
      case 'removeZone':
        removeZone()
        break
      case 'zoomIn':
        zoomTo(zoom * 1.4)
        break
      case 'zoomOut':
        zoomTo(zoom / 1.4)
        break
      case 'focus':
      case 'fit':
        zoomTo(zoom === 1 ? 2.45 : 1)
        break
      case 'done':
        setMode('target')
        break
      case 'everywhere':
        applyEverywhere()
        break
      case 'chain':
        chain = !chain
        updateHint()
        message(chain ? 'Chaque cible vous mène à l’étape suivante.' : 'Les étapes se modifient une à une.')
        break
      case 'autoMask':
        remember()
        maskFlags(current(), imageOf())
        maskIndex = current().masks.length - 1
        redraw()
        break
    }
  } catch (e) {
    handleError(e)
  }
}
function interactions() {
  const track = $('#track')
  let dragging = -1
  track.ondragstart = (e) => {
    const clip = e.target.closest('[data-index]')
    if (!clip) return
    dragging = Number(clip.dataset.index)
    e.dataTransfer.setData('text/plain', String(dragging + 1))
    e.dataTransfer.effectAllowed = 'move'
    clip.classList.add('dragging')
  }
  track.ondragover = (e) => {
    if (dragging < 0) return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    const over = e.target.closest('[data-index]')
    $$('.over', track).forEach((item) => item.classList.remove('over'))
    if (over) over.classList.add('over')
    const r = track.getBoundingClientRect()
    if (e.clientX < r.left + 50) track.scrollLeft -= 14
    if (e.clientX > r.right - 50) track.scrollLeft += 14
  }
  track.ondrop = (e) => {
    const dest = e.target.closest('[data-index]')
    if (dragging < 0 || !dest) return
    e.preventDefault()
    reorder(dragging, Number(dest.dataset.index))
    dragging = -1
  }
  track.ondragend = () => {
    dragging = -1
    $$('.over,.dragging', track).forEach((item) => item.classList.remove('over', 'dragging'))
  }
  track.addEventListener(
    'wheel',
    (e) => {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        track.scrollLeft += e.deltaY
        e.preventDefault()
      }
    },
    { passive: false }
  )
  document.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('#popup,[data-do=menu],[data-do=more]')) $('#popup').hidden = true
  })
  document.addEventListener('click', (e) => {
    const t = e.target.closest('button')
    if (!t || t.disabled) return
    if (t.dataset.do) dispatch(t.dataset.do)
    else if (t.dataset.mode) setMode(t.dataset.mode)
    else if (t.dataset.index != null) select(Number(t.dataset.index))
    else if (t.dataset.mask != null) {
      maskIndex = Number(t.dataset.mask)
      drawZones()
      drawInspector()
    }
  })
  $('#inspector-content').addEventListener('input', editText)
  $('#inspector-content').addEventListener('change', (e) => {
    if (e.target.id !== 'behavior') return
    changeAction(e.target.value)
  })
  canvas.onpointerdown = pointerStart
  canvas.onpointermove = pointerMove
  canvas.onpointerup = pointerEnd
  canvas.onpointercancel = pointerEnd
  canvas.onpointerleave = () => {
    $('#snap').hidden = true
  }
  stage.addEventListener(
    'wheel',
    (e) => {
      if (zoom <= 1 && !e.ctrlKey && !e.metaKey) return
      if (e.ctrlKey || e.metaKey) zoomTo(zoom * Math.exp(-e.deltaY / 180), { ...coords(e), w: 0, h: 0 })
      else {
        shift.x -= e.deltaX
        shift.y -= e.deltaY
        layout()
      }
      e.preventDefault()
    },
    { passive: false }
  )
  new ResizeObserver(() => {
    layout()
    $$('.write-step textarea').forEach(growField)
  }).observe(stage)
  document.addEventListener('keydown', (e) => {
    if (player || dialog.open || held || e.isComposing || e.metaKey || e.ctrlKey) return
    if (e.key === 'Escape') {
      if (!$('#popup').hidden) {
        $('#popup').hidden = true
        return
      }
      if (e.target.matches('input,textarea')) {
        e.target.blur()
        return
      }
      if (zoom > 1) zoomTo(1)
      else setMode('target')
      return
    }
    if (e.target.matches('input,textarea,select')) return
    if (!$('#popup').hidden) return
    if (e.key === '?' && !e.repeat) {
      dispatch('help')
      return
    }
    if (!current()) return
    if (e.key === ' ' && zoom > 1) {
      space = true
      canvas.classList.add('panning')
      e.preventDefault()
      return
    }
    if (e.key.startsWith('Arrow') && document.activeElement === canvas && selectedBox()) {
      nudge(e)
      e.preventDefault()
      return
    }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault()
      select(index + (e.key === 'ArrowLeft' ? -1 : 1))
    } else if (e.key === 'Backspace' && document.activeElement === canvas) removeZone()
    else if (e.key === 'z') dispatch('fit')
    else if (e.key === 'c') setMode('target')
    else if (e.key === 'f' && current().target) setMode('trap')
    else if (e.key === 'm') setMode('mask')
  })
  const letGo = () => {
    space = false
    canvas.classList.remove('panning')
  }
  window.addEventListener('keyup', (e) => {
    if (e.key === ' ') letGo()
  })
  window.addEventListener('blur', letGo)
}
async function loadExample() {
  const doc = D.validate(JSON.parse(await call('example')))
  await setDocument(doc, { example: true })
}
async function boot() {
  try {
    $$('[data-ico]').forEach((t) => {
      t.outerHTML = icon(t.dataset.ico, Number(t.dataset.size) || 18)
    })
    $('[data-logo]').outerHTML = logo()
    interactions()
    await loadExample()
  } catch (e) {
    handleError(e)
    redraw()
  } finally {
    readyResolve()
    document.body.dataset.ready = 'true'
  }
}
window.Studio = { dispatch, boot }
