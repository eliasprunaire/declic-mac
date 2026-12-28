let batch = null
function busy(title, sub, cancellable = true) {
  const operation = { cancelled: false }
  batch = operation
  modal(
    `<div class="busy"><div class="spinner"></div><h2>${esc(title)}</h2><p id="busy-note">${esc(sub)}</p>
    <progress id="meter" max="1"></progress>
    ${cancellable ? '<button type="button" class="outline" id="cancel-work">Annuler</button>' : ''}</div>`,
    'loading',
    (box) => {
      function cancel() {
        if (operation.cancelled || !cancellable) return
        operation.cancelled = true
        call('cancel').catch(() => {})
        $('#cancel-work').disabled = true
        field($('#busy-note'), 'Interruption en cours…')
      }
      box.oncancel = (e) => {
        e.preventDefault()
        cancel()
      }
      if (cancellable) $('#cancel-work').onclick = cancel
    }
  )
  return operation
}
function done(operation) {
  if (operation === batch) {
    batch = null
    closeDialog()
  }
}
function importedStep(asset, images) {
  const step = { id: id(), asset, title: '', note: '', target: null, trap: null, masks: [] }
  maskFlags(step, images[asset])
  return step
}
async function validatedProject(file) {
  const doc = D.validate(JSON.parse(await call('read', { id: file.id })))
  for (const image of Object.values(doc.assets)) {
    const img = new Image()
    img.src = image.data
    await img.decode()
    if (img.naturalWidth !== image.w || img.naturalHeight !== image.h)
      throw new Error('Dimensions incohérentes dans ce projet.')
  }
  return doc
}
async function receive(op, value) {
  let files = value
  if (op === 'open' || op === 'import') files = await call('pick', { project: op === 'open' })
  else if (op === 'movieDemo') files = await call('exerciseMovie')
  else if (op === 'paste') {
    files = await call('paste')
    if (!files) {
      message('Copiez une image, puis utilisez ⌘V.', true)
      return
    }
    if (files.clipboard) files = [{ kind: 'photo', picture: JSON.parse(files.clipboard) }]
  }
  if (!files?.length) return
  if (files.some((f) => f.kind === 'project')) {
    if (files.length !== 1) {
      message('Ouvrez un seul projet à la fois.', true)
      return
    }
    // La destination de l’enregistrement peut être le fichier que l’on va rouvrir.
    if (!(await acceptReplacement())) return
    const job = busy('Ouverture du projet', 'Vérification des images…', false)
    try {
      const doc = await validatedProject(files[0])
      await setDocument(doc, { id: files[0].id })
    } catch {
      throw new Error('Le projet est incomplet, illisible ou trop volumineux. Votre guide actuel est intact.')
    } finally {
      done(job)
    }
    message('Projet ouvert.')
    return
  }
  let draft = null
  if (isExample && !dirty) {
    const op = await modal(
      titleRow('Utiliser ces fichiers') +
        `<p>Vous consultez l’exercice Luciole. Où souhaitez-vous placer les nouvelles images ?</p>
      <footer>${choice('', 'Annuler', 'quiet')}${choice('append', 'Ajouter à l’exemple', 'outline')}${choice('new', 'Nouveau guide')}</footer>`,
      'confirm'
    )
    if (!op) return
    if (op === 'new') draft = fresh()
  }
  await importFiles(files, draft)
}

async function chooseFrames(file, scan) {
  const frames = scan.frames.map((f) => ({ ...f, selected: f.primary }))
  const max = Math.max(0, scan.duration - 0.04)
  let time = frames[0].time,
    previewGeneration = 0,
    seekTimer,
    movieError = false
  // Même unité que la demande d’image à AVFoundation dans Media.video.
  const sameInstant = (f) => Math.round(f.time * 60000) === Math.round(time * 60000)
  const picker = modal(
    `${titleRow('Choisissez les instants à garder')}
     <div class="video-info"><span>${esc(file.name)}</span><span>${fmt(scan.duration)} · ${count(scan.samples, 'image analysée', 'images analysées')}</span></div>
     <div class="cut-main"><div class="cut-work">
       <div class="cut-screen"><img alt="Instant choisi" id="moment"><div id="seek-loading" hidden>Recherche…</div></div>
       <div class="ruler">
         <input type="range" min="0" max="${max}" step="0.01" value="${time}" id="seek" aria-label="Position dans la vidéo">
         <div class="ticks" id="ticks"></div>
       </div>
       <div class="row scrub">
         <button id="minus-frame" class="icon-btn" title="Reculer de 0,1 seconde" aria-label="Reculer de 0,1 seconde">${icon('left')}</button>
         <output id="clock"></output>
         <button id="plus-frame" class="icon-btn" title="Avancer de 0,1 seconde" aria-label="Avancer de 0,1 seconde">${icon('right')}</button>
         <div class="spacer"></div><button id="keep" class="outline">${icon('add', 17)}Garder cet instant</button>
       </div>
       <p class="cut-help">Les pauses sont proposées automatiquement. Déplacez le curseur pour ajouter un instant précis.</p>
     </div>
     <div class="cut-list">
       <div class="row"><strong>Instants</strong><div class="spacer"></div><button id="all" class="link-button">Tout cocher</button></div>
       <div id="scenes"></div>
     </div></div>
     <footer>${choice('', 'Annuler', 'quiet')}<span class="spacer"></span><span id="selected-count"></span><button data-choice="import" class="primary" id="use-selected">Importer</button></footer>`,
    'film-dialog',
    (box) => {
      const seek = $('#seek'),
        screen = $('#moment'),
        row = $('#scenes')
      let pending = false
      function update() {
        const n = frames.filter((f) => f.selected).length
        field($('#selected-count'), count(n, 'instant sélectionné', 'instants sélectionnés'))
        $('#use-selected').disabled = !n
        $('#keep').disabled = pending || movieError || frames.some((f) => f.selected && sameInstant(f))
        field($('#all'), n === frames.length ? 'Tout décocher' : 'Tout cocher')
        field($('#clock'), fmt(time))
        $('#ticks').innerHTML = frames
          .map(
            (f) =>
              `<i class="${f.selected ? 'active' : ''}" style="left:${(100 * f.time) / scan.duration}%"></i>`
          )
          .join('')
        $$('.cut-item', row).forEach((item, i) => {
          item.classList.toggle('here', sameInstant(frames[i]))
          $('input', item).checked = frames[i].selected
        })
      }
      function fill() {
        row.innerHTML = frames
          .map(
            (f, i) => `<div class="cut-item">
        <input type="checkbox" aria-label="Conserver ${fmt(f.time)}" data-keep="${i}" ${f.selected ? 'checked' : ''}>
        <button data-jump="${i}"><img src="${f.thumb}" alt=""><span>${fmt(f.time)}</span></button>
      </div>`
          )
          .join('')
        update()
      }
      function move(next, instant = false) {
        time = D.clamp(next, 0, max)
        seek.value = time
        const generation = ++previewGeneration
        const exact = frames.find(sameInstant)
        clearTimeout(seekTimer)
        pending = !exact
        movieError = false
        $('#seek-loading').hidden = !pending
        if (exact) screen.src = exact.thumb
        update()
        // Montrer tout de suite la vignette et la remplacer par une image nette, même pour une pause proposée.
        seekTimer = setTimeout(
          async () => {
            try {
              const image = JSON.parse(await call('preview', { id: file.id, time }))
              if (generation !== previewGeneration || !box.open) return
              screen.src = image.data
            } catch (e) {
              if (generation !== previewGeneration || !box.open) return
              if (!exact) {
                movieError = true
                handleError(e)
              }
            } finally {
              if (generation === previewGeneration && box.open) {
                pending = false
                $('#seek-loading').hidden = true
                update()
              }
            }
          },
          instant ? 0 : 65
        )
      }
      seek.oninput = () => move(Number(seek.value))
      $('#minus-frame').onclick = () => move(time - 0.1, true)
      $('#plus-frame').onclick = () => move(time + 0.1, true)
      $('#all').onclick = () => {
        const next = !frames.every((f) => f.selected)
        frames.forEach((f) => {
          f.selected = next
        })
        update()
      }
      row.onchange = (e) => {
        if (e.target.dataset.keep != null) {
          frames[Number(e.target.dataset.keep)].selected = e.target.checked
          update()
        }
      }
      row.onclick = (e) => {
        const b = e.target.closest('[data-jump]')
        if (b) move(frames[Number(b.dataset.jump)].time)
      }
      $('#keep').onclick = () => {
        if (movieError || pending) return
        const match = frames.find(sameInstant)
        if (match) match.selected = true
        else {
          if (frames.length >= D.maxSteps) {
            handleError('Limite de 80 instants par guide.')
            return
          }
          frames.push({ time, selected: true, thumb: screen.src })
          frames.sort((a, b) => a.time - b.time)
        }
        fill()
        $('.here', row)?.scrollIntoView({ block: 'nearest' })
      }
      fill()
      move(time)
    }
  )
  const op = await picker
  previewGeneration++
  clearTimeout(seekTimer)
  await call('cancel')
  if (op !== 'import') return null
  return frames.filter((f) => f.selected).map((f) => ({ file, time: f.time }))
}

async function importFiles(files, draft = null) {
  if (!files?.length) return
  const requested = []
  const available = D.maxSteps - (draft || guide).steps.length
  for (const file of files) {
    if (file.kind === 'movie') {
      const job = busy('Recherche des pauses', file.name)
      let scan
      try {
        scan = JSON.parse(await call('scan', { id: file.id }))
      } catch (e) {
        if (!job.cancelled) throw e
        return
      } finally {
        done(job)
      }
      if (job.cancelled) return
      const frames = await chooseFrames(file, scan)
      if (!frames) return
      requested.push(...frames)
    } else requested.push({ file })
  }
  if (requested.length > available)
    throw new Error(`Il reste ${count(available, 'place')}. Un guide accepte jusqu’à 80 étapes.`)
  const job = busy('Lecture des images', 'Reconnaissance du texte sur ce Mac…')
  const assets = {},
    steps = []
  let bytes = Object.values((draft || guide).assets).reduce((sum, a) => sum + a.data.length, 0)
  try {
    for (const [i, { file, time }] of requested.entries()) {
      if (job.cancelled) return
      field($('#busy-note'), `Image ${i + 1} sur ${requested.length} · Reconnaissance locale du texte`)
      const notice = setTimeout(() => {
        if (batch === job && !job.cancelled)
          field(
            $('#busy-note'),
            'La première lecture peut prendre une trentaine de secondes. Les images restent sur ce Mac.'
          )
      }, 3400)
      const ident = id()
      let picture
      try {
        picture = file.picture || JSON.parse(await call('frame', { id: file.id, time }))
      } finally {
        clearTimeout(notice)
      }
      if (job.cancelled) return
      bytes += picture.data.length
      if (bytes > 110 * 1024 * 1024)
        throw new Error('Ces images dépassent la taille d’un guide. Faites un import plus court.')
      assets[ident] = picture
      steps.push(importedStep(ident, assets))
      $('#meter').value = (i + 1) / requested.length
    }
  } catch (e) {
    if (!job.cancelled) throw e
    return
  } finally {
    done(job)
  }
  if (job.cancelled || !steps.length) return
  if (draft) {
    draft.assets = assets
    draft.steps = steps
    await setDocument(draft, { changed: true })
  } else {
    remember()
    const first = guide.steps.length
    Object.assign(guide.assets, assets)
    guide.steps.push(...steps)
    select(first)
  }
  const masks = steps.reduce((n, s) => n + s.masks.length, 0)
  const info = masks ? ` · ${count(masks, 'masque à vérifier', 'masques à vérifier')}` : ''
  const warning = Object.values(assets).some((a) => !a.ocr)
  message(
    count(steps.length, 'étape ajoutée', 'étapes ajoutées') +
      info +
      (warning ? ' · Texte indisponible sur certaines images.' : ''),
    warning
  )
}
globalThis.MediaInput = { receive, importFiles }
