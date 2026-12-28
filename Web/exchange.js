async function saveProject(as = false) {
  if (!current()) {
    message('Importez une image avant d’enregistrer le projet.', true)
    return false
  }
  held = true
  try {
    const revision = changeId
    const payload = JSON.stringify(D.validate(guide))
    // Une saisie pendant l’écriture doit pouvoir être annulée jusqu’à la version enregistrée.
    historyStack.breakGroup()
    const result = await call('save', { format: 'declic', content: payload, name: guide.title, as })
    if (!result) return false
    isExample = false
    savedId = revision
    refreshState()
    if (dirty) {
      message('Le projet a changé pendant l’écriture. Enregistrez les dernières modifications.', true)
      return false
    }
    message('Projet modifiable enregistré. Il conserve les originaux.')
    return true
  } finally {
    held = false
  }
}

async function flatten(image, masks) {
  const img = new Image()
  img.src = image.data
  await img.decode()
  if (img.naturalWidth !== image.w || img.naturalHeight !== image.h)
    throw new Error('Dimensions de l’image incohérentes.')
  const c = document.createElement('canvas')
  c.width = image.w
  c.height = image.h
  const ctx = c.getContext('2d', { alpha: false })
  if (!ctx) throw new Error('Impossible de préparer cette image. Fermez les autres guides.')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, c.width, c.height)
  ctx.drawImage(img, 0, 0)
  ctx.fillStyle = '#121513'
  for (const r of masks) {
    const l = Math.floor(r.x * c.width) - 1,
      t = Math.floor(r.y * c.height) - 1
    const right = Math.ceil((r.x + r.w) * c.width) + 1,
      bottom = Math.ceil((r.y + r.h) * c.height) + 1
    ctx.fillRect(l, t, right - l, bottom - t)
  }
  // Aucun calque ou fichier original dans la publication
  const data = image.data.startsWith('data:image/jpeg')
    ? c.toDataURL('image/jpeg', 0.93)
    : c.toDataURL('image/png')
  c.width = 0
  c.height = 0
  if (!data.startsWith('data:image/')) throw new Error('Une image ne peut pas être exportée.')
  return data
}
function readerHTML(published) {
  return readerTemplate.replace('__GUIDE__', () => D.scriptJSON(published))
}
async function publish() {
  const job = busy('Préparation du guide', 'Création des images sans leurs originaux…')
  let completed = 0,
    bytes = 0
  try {
    const doc = await D.publish(guide, async (image, masks) => {
      if (job.cancelled) throw new Error('Annulé')
      const data = await flatten(image, masks)
      bytes += data.length
      if (bytes > 118 * 1024 * 1024)
        throw new Error('Les images dépassent 118 Mo. Répartissez les étapes dans plusieurs guides.')
      if (job.cancelled) throw new Error('Annulé')
      $('#meter').value = ++completed / guide.steps.length
      return data
    })
    if (job.cancelled) throw new Error('Annulé')
    return doc
  } finally {
    done(job)
  }
}
function readyForExport() {
  const issue = D.problems(guide)[0]
  if (!issue) return true
  if (!guide.title.trim()) properties()
  else if (current()) {
    select(issue.i)
    if (!current().title.trim()) $('#instruction').focus()
    else if (issue.message.includes('masque')) setMode('mask')
    else if (current().trap) setMode('trap')
  }
  message(issue.message, true)
  return false
}
function exitReader() {
  $('#player').hidden = true
  $('#atelier').inert = false
  player = null
  $('#play').focus({ preventScroll: true })
}
async function play(tour = false) {
  if (!tour && !readyForExport()) return
  const content = tour ? JSON.parse(await call('tour')) : await publish()
  $('#atelier').inert = true
  $('#player').hidden = false
  player = Lecteur.start($('#player'), content, { exit: exitReader })
}
async function exportDialog() {
  if (!readyForExport()) return
  const masks = guide.steps.reduce((n, s) => n + s.masks.length, 0)
  const warnings = guide.steps.reduce(
    (n, s) => n + Number(imageOf(s).words.some((w) => w.flag && !D.concealed(s, w.box))),
    0
  )
  const failures = guide.steps.filter((s) => !imageOf(s).ocr).length
  const missing = D.sharedMasks(guide)
  const op = await modal(
    titleRow('Exporter le guide') +
      `
    <div class="summary-export">${esc(guide.title)}<small>${count(guide.steps.length, 'étape')} · ${count(masks, 'masque')}</small></div>
    <div class="export-review">${guide.steps.map((s, i) => `<button data-choice="look-${i}" aria-label="Vérifier l’étape ${i + 1}">${thumb(s, i, false)}</button>`).join('')}</div>
    <p class="export-note">${icon('lock', 17)}<span>Seules les images aplaties et les consignes seront incluses. Vérifiez les zones privées et les textes.</span></p>
    ${missing.size ? `<button data-choice="sync" class="notice">${icon('hide')}<span>Une image réutilisée a des masques différents. Appliquer tous ses masques à ${count(missing.size, 'étape')}.</span></button>` : ''}
    ${warnings ? `<button data-choice="review" class="notice">${icon('info')}Mentions à vérifier sur ${count(warnings, 'étape')}. Afficher</button>` : ''}
    ${failures ? `<p class="notice">Reconnaissance indisponible sur ${count(failures, 'étape')}. Vérifiez les images manuellement.</p>` : ''}
    <div class="formats">
      <button data-choice="html" id="make-html"><span class="format-icon">${icon('window', 24)}</span><div><strong>Exercice interactif <small>HTML</small></strong><p>Un seul fichier, lisible hors ligne. Avec ou sans indices.</p></div>${icon('right', 20)}</button>
      <button data-choice="pdf" id="make-pdf"><span class="format-icon">${icon('print', 24)}</span><div><strong>Guide à imprimer <small>PDF</small></strong><p>Une page A4 par étape, avec le détail à repérer.</p></div>${icon('right', 20)}</button>
    </div>
    <button class="save-link" data-choice="private">${icon('save', 15)} Enregistrer le projet modifiable avec ses originaux</button>`,
    'export-dialog',
    showThumbs
  )
  if (!op) return
  if (op === 'sync') {
    if ([...missing.values()].some((list) => list.length > 300))
      throw new Error('Une image dépasserait 300 masques. Vérifiez les copies de chaque image.')
    remember()
    for (const [i, list] of missing) guide.steps[i].masks = structuredClone(list)
    select([...missing.keys()][0])
    setMode('mask')
    message('Les copies ont les mêmes masques. Vérifiez les cibles avant de partager.')
    return
  }
  if (op.startsWith('look-')) {
    select(Number(op.slice(5)))
    return
  }
  if (op === 'review') {
    const i = guide.steps.findIndex((s) => imageOf(s).words.some((w) => w.flag && !D.concealed(s, w.box)))
    select(i)
    setMode('mask')
    return
  }
  if (op === 'private') {
    await saveProject()
    return
  }
  const published = await publish()
  const content = op === 'html' ? readerHTML(published) : JSON.stringify(published)
  held = true
  try {
    const saved = await call('save', { format: op, content, name: guide.title })
    if (saved)
      message(
        `${saved.name} · ${(saved.bytes / 1048576).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} Mo`
      )
  } finally {
    held = false
  }
}
globalThis.Exchange = { play, exportDialog, saveProject }
