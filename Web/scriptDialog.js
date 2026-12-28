globalThis.scriptDialog = async function () {
  if (!current()) {
    message('Importez des captures avant de coller vos consignes.', true)
    return
  }
  const engine = ScriptGuide.prepare(guide)
  const demo = [
    'Sur la ligne Caméra, cliquez sur « Tester ».',
    'Repérez « Mémoriser ce choix ».',
    'Pour garder la caméra éteinte, choisissez « Refuser ».',
    'Sur la ligne 02, repérez « Caméra bloquée ».'
  ].join('\n')
  const demoMatches = engine.match(demo).every((r) => r.options.length)
  const hasWork = guide.steps.some((s) => s.title.trim() || s.note.trim() || s.target || s.trap)
  let rows = [],
    selected = 0,
    selections = [],
    append = hasWork
  let inputVersion = 0
  const dialogResult = await modal(
    titleRow('Créer à partir d’un texte') +
      `
    <div class="from-text">
      <section>
        <label for="lines">Vos consignes</label>
        <p>Une ligne par geste. Mettez le texte à viser entre guillemets. Pour distinguer deux boutons, précisez la ligne dans la phrase.</p>
        <textarea id="lines" class="input" placeholder="Ouvrez « Réglages ».&#10;Choisissez « Confidentialité »." maxlength="12400" spellcheck="false"></textarea>
        <div class="line-summary">
          <span id="line-total" aria-live="polite"></span>
          ${demoMatches ? '<button class="link-button" id="example-lines">Exemple Luciole</button>' : ''}
        </div>
      </section>
      <section>
        <div class="line-bar">
          <strong id="line-origin"></strong>
          <div class="spacer"></div>
          <button id="alt-prev" class="icon-btn" aria-label="Cible précédente">${icon('left', 16)}</button>
          <span id="pick-index"></span>
          <button id="alt-next" class="icon-btn" aria-label="Cible suivante">${icon('right', 16)}</button>
        </div>
        <div id="preview-holder">
          <div id="line-preview"><img alt="Capture proposée"><div></div></div>
          <p id="no-preview" hidden></p>
        </div>
        <div id="line-list" aria-label="Correspondances"></div>
      </section>
    </div>
    <footer>
      <label class="line-append"><input type="checkbox" id="retain-steps" ${hasWork ? 'checked' : ''}>Conserver ${guide.steps.length === 1 ? 'l’étape actuelle' : 'les ' + guide.steps.length + ' étapes actuelles'}</label>
      <div class="spacer"></div>${choice('', 'Annuler', 'quiet')}
      <button id="apply-lines" data-choice="apply" class="primary" disabled>Créer les étapes</button>
    </footer>`,
    'script-dialog',
    (box) => {
      const input = $('#lines'),
        list = $('#line-list'),
        holder = $('#preview-holder')
      const preview = $('#line-preview'),
        screen = $('img', preview)
      const apply = $('#apply-lines'),
        prev = $('#alt-prev'),
        next = $('#alt-next'),
        summary = $('#line-total')
      function updatePreview() {
        const row = rows[selected],
          options = row?.options || [],
          pick = selections[selected] || 0,
          o = options[pick]
        const img = o ? guide.assets[o.asset] : imageOf()
        const show = !rows.length || !!o
        field(
          $('#line-origin'),
          o ? 'Image ' + pad(o.i + 1) + (Number.isFinite(img.time) ? ' · ' + fmt(img.time) : '') : 'Aperçu'
        )
        prev.disabled = next.disabled = options.length < 2
        field($('#pick-index'), options.length ? pick + 1 + ' / ' + options.length : '0 / 0')
        preview.hidden = !show
        $('#no-preview').hidden = show
        if (!show) {
          field(
            $('#no-preview'),
            'Aucune correspondance visible pour « ' + row.raw + ' ». Vérifiez le libellé et les masques.'
          )
          return
        }
        const ratio = Math.min(holder.clientWidth / img.w, holder.clientHeight / img.h)
        preview.style.width = Math.floor(img.w * ratio) + 'px'
        preview.style.height = Math.floor(img.h * ratio) + 'px'
        if (screen.getAttribute('src') !== img.data) screen.src = img.data
        const masks = o?.masks || current().masks
        $('div', preview).innerHTML =
          masks.map((m) => `<i style="${pos(m)}"></i>`).join('') +
          (o ? `<b style="${pos(o.target)}"></b>` : '')
      }
      function choose(n, scroll = false) {
        selected = D.clamp(n, 0, Math.max(0, rows.length - 1))
        $$('.matched', list).forEach((el, i) => el.setAttribute('aria-pressed', i === selected))
        if (scroll) $('[aria-pressed=true]', list)?.scrollIntoView({ block: 'nearest' })
        updatePreview()
      }
      function commandState() {
        const total = rows.length + (append ? guide.steps.length : 0)
        const found = rows.filter((row) => row.options.length).length
        field(
          summary,
          total > D.maxSteps
            ? 'Limite de 80 étapes.'
            : rows.length
              ? 'Cibles · ' + found + ' sur ' + rows.length
              : ''
        )
        summary.classList.toggle('missing', total > D.maxSteps || found !== rows.length)
        field(
          apply,
          rows.length
            ? (append ? 'Ajouter ' : 'Remplacer par ') + count(rows.length, 'étape')
            : 'Créer les étapes'
        )
        apply.disabled = !rows.length || found !== rows.length || total > D.maxSteps
      }
      function updateList() {
        list.innerHTML =
          rows
            .map(({ title, options, raw }, n) => {
              const o = options[selections[n]]
              return `<button type="button" class="matched ${o ? '' : 'missing'}" data-row="${n}" title="${esc(title)}">
          <span>${pad(n + 1)}</span><strong>${esc(raw)}</strong>
          <small>${o ? 'Image ' + pad(o.i + 1) : 'Introuvable'}</small>${icon(o ? 'cross' : 'info', 15)}</button>`
            })
            .join('') || '<p>Les cibles apparaissent ici. Chaque proposition reste modifiable.</p>'
        commandState()
      }
      function activeLine() {
        const prefix = input.value.slice(0, input.selectionStart).split(/\r\n?|\n/)
        const prior = prefix.slice(0, -1).filter((t) => t.trim()).length
        choose(prior, true)
      }
      function update() {
        inputVersion++
        const error = $('.d-error', box)
        error.hidden = true
        const old = rows
        try {
          rows = engine.match(input.value)
        } catch (e) {
          rows = []
          field(error, e.message)
          error.hidden = false
        }
        // Le classement peut changer. Le moteur conserve le rectangle de chaque mot reconnu.
        const previous = new Map()
        old.forEach(({ title, options }, n) => {
          if (!previous.has(title)) previous.set(title, [])
          previous.get(title).push(options[selections[n]])
        })
        selections = rows.map(({ title, options }) => {
          const pick = previous.get(title)?.shift()
          if (!pick) return 0
          const rank = options.findIndex((o) => o.asset === pick.asset && o.target === pick.target)
          return Math.max(0, rank)
        })
        updateList()
        activeLine()
      }
      function step(delta) {
        const size = rows[selected]?.options.length
        if (!size) return
        selections[selected] = (selections[selected] + delta + size) % size
        updateList()
        choose(selected, true)
      }
      $('#retain-steps').onchange = (e) => {
        append = e.target.checked
        commandState()
      }
      list.onclick = (e) => {
        const row = e.target.closest('[data-row]')
        if (row) choose(Number(row.dataset.row))
      }
      prev.onclick = () => step(-1)
      next.onclick = () => step(1)
      input.oninput = () => {
        const generation = ++inputVersion
        apply.disabled = true
        setTimeout(() => {
          if (generation === inputVersion && input.isConnected) update()
        }, 90)
      }
      input.onkeyup = activeLine
      input.onclick = activeLine
      if (demoMatches)
        $('#example-lines').onclick = () => {
          if (input.value.trim() && input.value !== demo) {
            input.value = input.value.trimEnd() + '\n' + demo
          } else input.value = demo
          input.setSelectionRange(0, 0)
          input.focus()
          update()
        }
      if (isExample && !dirty && demoMatches) input.value = demo
      input.setSelectionRange(0, 0)
      input.focus()
      update()
      const size = new ResizeObserver(() => {
        if (preview.isConnected) updatePreview()
        else size.disconnect()
      })
      size.observe(holder)
      box.addEventListener('close', () => size.disconnect(), { once: true })
    }
  )
  if (dialogResult !== 'apply') return
  const next = ScriptGuide.make(guide, rows, selections, append, id)
  const start = append ? guide.steps.length : 0
  remember()
  guide = next
  select(start)
  message(count(rows.length, 'étape créée', 'étapes créées') + ' · ⌘Z pour annuler')
}
