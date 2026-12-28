globalThis.Lecteur = (() => {
  'use strict'
  const { icon, logo, esc, pos, pad } = Graphics
  const inside = (b, x, y) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h
  const button = (op, symbol, label, cls = '', content = '') =>
    `<button type="button" class="${cls}" data-r="${op}" title="${esc(label)}" aria-label="${esc(label)}">${symbol ? icon(symbol, 19) : ''}${content}</button>`
  const offlineVoice = () =>
    window.speechSynthesis?.getVoices?.().find((v) => v.localService && /^fr[-_]/i.test(v.lang))

  function start(root, doc, options = {}) {
    const all = doc.steps.map((_, i) => i)
    let list = all.slice(),
      cursor = 0,
      practice = !!options.practice,
      hint = false,
      zoom = false
    let missed = new Set(),
      solved = new Set(),
      panel = false,
      complete = false,
      speaking = false,
      ready = false
    let mode = 'full',
      blocked = false,
      timer = 0,
      hand,
      voice = null,
      fitBox = null,
      position = null
    let fitted,
      drawing,
      image,
      target,
      carrying = null,
      armed = false
    const get = (s) => root.querySelector(s)
    const current = () => doc.steps[list[cursor]]
    const stepNumber = () => list[cursor] + 1
    const clearVoice = () => {
      if (speaking) window.speechSynthesis?.cancel()
    }
    const observer = new ResizeObserver(() => layout())
    const life = new AbortController()
    const bind = (node, type, handler, settings = {}) =>
      node?.addEventListener(type, handler, { ...settings, signal: life.signal })
    const clearTimer = () => {
      clearTimeout(timer)
      blocked = false
    }
    function destroy() {
      clearVoice()
      clearTimer()
      observer.disconnect()
      life.abort()
      root.replaceChildren()
      root.classList.remove('lesson')
    }
    function speak(message = '') {
      if (!speaking || !voice) return
      clearVoice()
      const line = message || (complete ? 'Vous avez terminé.' : [current().title, current().note].join(' '))
      const utterance = new SpeechSynthesisUtterance(line)
      utterance.voice = voice
      utterance.lang = voice.lang
      utterance.rate = 0.92
      window.speechSynthesis.speak(utterance)
    }
    function detectVoice() {
      voice = offlineVoice() ?? null
      const command = get('[data-r="voice"]')
      if (command) command.hidden = !voice
    }
    function sceneHeader() {
      return `<header class="l-head">
        <div class="l-brand">${logo()}<span>Déclic</span></div>
        <span class="l-divider"></span>
        <div class="l-name"><span>${esc(doc.title)}</span>${doc.author ? `<small>${esc(doc.author)}</small>` : ''}</div>
        <div class="l-switch" role="group" aria-label="Mode d’apprentissage">
          <button data-r="guided" aria-pressed="${!practice}">${icon('pointer', 17)}Guidé</button>
          <button data-r="practice" aria-pressed="${practice}">${icon('hide', 17)}Sans indice</button>
        </div>
        ${button('voice', speaking ? 'sound' : 'silent', speaking ? 'Arrêter la lecture' : 'Écouter les consignes', 'l-square ' + (speaking ? 'on' : ''))}
        ${button('plan', 'list', 'Toutes les étapes', 'l-square')}
        ${options.exit ? button('exit', 'close', 'Retour au montage', 'l-leave', '<span>Fermer</span>') : ''}
      </header>`
    }
    function progress() {
      return `<div class="l-progress" role="progressbar" aria-label="Progression" aria-valuenow="${complete ? list.length : cursor + 1}" aria-valuemin="1" aria-valuemax="${list.length}">${list.map((_, i) => `<i class="${complete || i < cursor ? 'past' : i === cursor ? 'active' : ''}"></i>`).join('')}</div>`
    }
    function change(next) {
      clearTimer()
      panel = false
      if (next >= list.length) {
        complete = true
        cursor = list.length - 1
      } else {
        cursor = Math.max(0, next)
        complete = false
      }
      hint = false
      zoom = false
      position = null
      render()
      speak()
    }
    function replay(onlyMistakes = false) {
      list = onlyMistakes ? [...missed].sort((a, b) => a - b) : all.slice()
      mode = onlyMistakes ? 'retry' : 'full'
      missed = new Set()
      solved = new Set()
      change(0)
    }
    function finishScreen() {
      const count = missed.size
      const summary =
        mode === 'retry'
          ? 'Révision terminée'
          : solved.size === list.length
            ? 'Guide terminé'
            : 'Fin du parcours'
      const detail =
        solved.size === list.length
          ? `Vous avez parcouru ${list.length === 1 ? 'une étape' : list.length + ' étapes'}.`
          : `Vous avez validé ${solved.size} étape${solved.size === 1 ? '' : 's'} sur ${list.length}.`
      return `<section class="l-conclusion" aria-live="polite">
         <div class="l-success">${icon('ok', 50)}</div>
         <small>${esc(doc.title)}</small><h1>${summary}</h1>
         <p>${detail} ${count ? 'Vous pouvez reprendre uniquement les gestes qui ont demandé de l’aide.' : !practice ? 'Vous pouvez refaire le parcours sans repère visuel.' : 'Vous pouvez reprendre le guide à votre rythme.'}</p>
         <div class="l-replay">
           ${
             count
               ? button(
                   'retry',
                   'retry',
                   'Revoir les gestes difficiles',
                   'l-action',
                   `Revoir ${count === 1 ? 'un geste' : count + ' gestes'}`
                 )
               : button(
                   'challenge',
                   practice ? 'retry' : 'hide',
                   practice ? 'Recommencer' : 'Essayer sans indice',
                   'l-action',
                   practice ? 'Recommencer' : 'Essayer sans indice'
                 )
           }
           ${button('restart', 'book', 'Reprendre avec les repères', 'l-subtle', 'Reprendre le guide')}
         </div>
       </section>`
    }
    function render() {
      clearTimer()
      observer.disconnect()
      hand = null
      fitBox = null
      ready = false
      carrying = null
      armed = false
      const s = current(),
        src = doc.images[s.image]
      root.innerHTML =
        sceneHeader() +
        progress() +
        (complete
          ? finishScreen()
          : `<main class="l-main">
        <section class="l-stage" aria-label="Écran d’exercice">
          <div class="l-viewport">
            <div class="l-image ${s.drop ? 'l-move' : ''}">
              <img alt="${esc(s.title)}" draggable="false" decoding="sync">
              ${s.drop && (!practice || hint) ? Graphics.trace(s.target, s.drop, src) + `<div class="l-landing" style="${pos(s.drop)}"><b aria-hidden="true">2</b></div>` : ''}
              ${s.target ? `<button class="l-target" data-r="target" aria-label="Valider ce geste au clavier" style="${pos(s.target)}"><span></span>${s.drop && (!practice || hint) ? '<b aria-hidden="true">1</b>' : ''}</button>` : ''}
            </div>
          </div>
          ${
            s.target && !s.drop
              ? `<div class="l-mobile-focus" hidden aria-hidden="true">
            <div class="l-mobile-image"><img alt="" draggable="false"><i class="l-target revealed"></i></div>
          </div>`
              : ''
          }
          <div class="l-overlay"><span>${icon('lock', 13)}Simulation</span>
            ${button('zoom', zoom ? 'shrink' : 'zoom', zoom ? 'Voir l’écran entier' : 'Agrandir l’image', 'l-zoom', `<span>${zoom ? 'Vue entière' : 'Agrandir'}</span>`)}
          </div>
        </section>
        <section class="l-card">
          <div class="l-count"><strong>${pad(cursor + 1)}</strong><span>/ ${pad(list.length)}</span></div>
          <div class="l-text" aria-live="polite" aria-atomic="true">
            <h1>${esc(s.title)}</h1>
            <p class="l-note">${esc(s.note || (s.drop ? 'Faites glisser l’élément ou touchez d’abord le départ, puis l’arrivée.' : ''))}</p>
            <div class="l-reply" role="status" hidden></div>
          </div>
          <div class="l-buttons">
            ${button('prev', 'left', 'Étape précédente', 'l-square')}
            ${
              s.target
                ? hint
                  ? button('assisted', 'ok', 'J’ai compris, continuer', 'l-action', 'J’ai compris')
                  : button(
                      'show',
                      practice ? 'bulb' : 'pointer',
                      practice ? 'Afficher un indice' : 'Montrer le geste',
                      'l-action',
                      practice ? 'Un indice' : 'Montrez-moi'
                    )
                : button(
                    'advance',
                    'next',
                    cursor === list.length - 1 ? 'Terminer' : 'Continuer',
                    'l-action',
                    cursor === list.length - 1 ? 'Terminer' : 'Continuer'
                  )
            }
          </div>
        </section>
      </main>`) +
        `<div class="l-panel" hidden></div>`
      detectVoice()
      if (complete) {
        get('.l-replay button')?.focus({ preventScroll: true })
        return
      }
      get('[data-r=prev]').disabled = !cursor
      fitted = get('.l-viewport')
      drawing = get('.l-image')
      image = get('.l-image img')
      target = get('.l-image button.l-target')
      const stage = get('.l-stage')
      const advance = get('[data-r="advance"], [data-r="assisted"]')
      const syncImage = () => {
        if (!root.contains(stage)) return
        ready = image.complete && image.naturalWidth > 0
        stage.setAttribute('aria-busy', String(!ready))
        if (advance) advance.disabled = !ready
        layout()
      }
      image.onload = syncImage
      image.onerror = () => {
        if (!root.contains(stage)) return
        stage.setAttribute('aria-busy', 'false')
        feedback('L’image n’a pas pu être ouverte. Utilisez le sommaire pour continuer.', true)
      }
      image.src = src.data
      if (s.target && !s.drop && !practice && src.w / src.h > 1.25) {
        get('.l-mobile-image img').src = src.data
        get('.l-mobile-image i').style.cssText = pos(s.target)
        get('.l-mobile-focus').hidden = zoom
      }
      observer.observe(fitted)
      syncImage()
      if (get('.l-main')) get('.l-main').scrollTop = 0
    }
    function layout() {
      if (!fitted || complete || !fitted.isConnected) return
      const s = current(),
        src = doc.images[s.image],
        t = s.target
      const W = fitted.clientWidth,
        H = fitted.clientHeight
      if (W < 1 || H < 1) return
      const base = Math.min(W / src.w, H / src.h)
      const focus = t && (!practice || hint)
      const box =
        s.drop && focus
          ? {
              x: Math.min(t.x, s.drop.x),
              y: Math.min(t.y, s.drop.y),
              w: Math.max(t.x + t.w, s.drop.x + s.drop.w) - Math.min(t.x, s.drop.x),
              h: Math.max(t.y + t.h, s.drop.y + s.drop.h) - Math.min(t.y, s.drop.y)
            }
          : t
      const zoomScale = focus
        ? Math.max(
            1,
            Math.min(
              4.5,
              W / (src.w * box.w * base * (s.drop ? 1.26 : 2.15)),
              H / (src.h * box.h * base * (s.drop ? 1.55 : 2.4))
            )
          )
        : 2.5
      const scale = base * (zoom ? zoomScale : 1)
      const w = src.w * scale,
        h = src.h * scale
      const point = position || (focus ? { x: box.x + box.w / 2, y: box.y + box.h / 2 } : { x: 0.5, y: 0.5 })
      const x = w > W ? Math.max(W - w, Math.min(0, W / 2 - point.x * w)) : (W - w) / 2
      const y = h > H ? Math.max(H - h, Math.min(0, H / 2 - point.y * h)) : (H - h) / 2
      fitBox = { x, y, w, h, W, H }
      Object.assign(drawing.style, { width: w + 'px', height: h + 'px', left: x + 'px', top: y + 'px' })
      drawing.classList.toggle('magnified', !!zoom)
      if (target) {
        const small = get('.l-mobile-focus')
        if (small?.clientWidth && small.clientHeight) {
          const vw = small.clientWidth,
            vh = small.clientHeight
          const mag = Math.max(
            vw / src.w,
            vh / src.h,
            Math.min(base * 5, vw / (src.w * t.w * 1.35), vh / (src.h * t.h * 1.9))
          )
          const dw = src.w * mag,
            dh = src.h * mag
          const rx = Math.max(vw - dw, Math.min(0, vw / 2 - (t.x + t.w / 2) * dw))
          const ry = Math.max(vh - dh, Math.min(0, vh / 2 - (t.y + t.h / 2) * dh))
          Object.assign(get('.l-mobile-image').style, {
            width: dw + 'px',
            height: dh + 'px',
            left: rx + 'px',
            top: ry + 'px'
          })
        }
        target.tabIndex = focus ? 0 : -1
        target.classList.toggle('revealed', !!focus)
        target.classList.toggle('assist', hint)
        target.classList.toggle('leftward', !s.drop && t.x + t.w > 0.88)
        if (s.drop) {
          target.style.setProperty('--dx', (s.drop.x + s.drop.w / 2 - t.x - t.w / 2) * w + 'px')
          target.style.setProperty('--dy', (s.drop.y + s.drop.h / 2 - t.y - t.h / 2) * h + 'px')
        }
        target.style.setProperty(
          '--extent',
          Math.max(0, Math.min(10, (38 - Math.min(w * t.w, h * t.h)) / 2)) + 'px'
        )
      }
    }
    function feedback(text, bad = false) {
      const area = get('.l-reply')
      if (!area) return
      area.hidden = false
      area.classList.toggle('bad', bad)
      area.textContent = text
      get('.l-note').hidden = true
      if (bad) {
        if (current().note)
          area.insertAdjacentHTML(
            'beforeend',
            button('recall', 'back', 'Relire la consigne', 'l-recall', 'Relire la consigne')
          )
        speak(text)
      }
    }
    function good() {
      if (blocked || !ready || complete) return
      blocked = true
      solved.add(list[cursor])
      target?.classList.add('revealed', 'correct')
      feedback(cursor === list.length - 1 ? 'Geste validé.' : 'C’est le bon endroit.')
      timer = setTimeout(
        () => change(cursor + 1),
        window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 120 : 460
      )
    }
    function miss(x, y) {
      if (!ready || blocked || !current().target || complete) return
      missed.add(list[cursor])
      const trap = current().trap
      const message =
        trap && inside(trap.box, x, y)
          ? trap.text
          : practice && !hint
            ? 'Essayez encore. Le bouton « Un indice » peut vous aider.'
            : current().drop
              ? 'Partez du cadre vert et déposez l’élément dans le cadre bleu.'
              : 'Essayez dans le cadre vert. Vous pouvez aussi agrandir l’image.'
      feedback(message, true)
      get('.l-miss')?.remove()
      const ripple = document.createElement('i')
      ripple.className = 'l-miss'
      ripple.style.left = x * 100 + '%'
      ripple.style.top = y * 100 + '%'
      drawing.append(ripple)
    }
    function tap(event, surface = drawing) {
      if (!ready || !current().target || blocked || complete) return
      const r = surface.getBoundingClientRect()
      const x = (event.clientX - r.left) / r.width,
        y = (event.clientY - r.top) / r.height
      const { target: t, trap, drop } = current()
      if (drop) {
        const zone = moveZone(x, y, event, r)
        if (armed && zone === drop) {
          good()
          return
        }
        if (zone === t) {
          armed = true
          drawing.classList.add('armed')
          feedback(
            practice && !hint
              ? 'Touchez maintenant l’arrivée.'
              : 'Touchez maintenant le cadre bleu, marqué 2.'
          )
          return
        }
        armed = false
        drawing.classList.remove('armed')
        miss(x, y)
        return
      }
      if (inside(t, x, y)) {
        good()
        return
      }
      if (trap && inside(trap.box, x, y)) {
        miss(x, y)
        return
      }
      const tolerance = event.pointerType === 'touch' ? 18 : 5
      const dx = Math.max(0, tolerance / r.width - t.w * 0.18),
        dy = Math.max(0, tolerance / r.height - t.h * 0.18)
      if (inside({ x: t.x - dx, y: t.y - dy, w: t.w + 2 * dx, h: t.h + 2 * dy }, x, y)) good()
      else miss(x, y)
    }
    function moveZone(x, y, event, r) {
      const { target, drop, trap } = current()
      if (inside(target, x, y)) return target
      if (inside(drop, x, y)) return drop
      if (trap && inside(trap.box, x, y)) return null
      // Une position appartient à une seule zone, même quand les marges se croisent.
      const distance = (area) =>
        Math.max(
          Math.max(area.x - x, x - area.x - area.w) * r.width,
          Math.max(area.y - y, y - area.y - area.h) * r.height
        )
      const start = distance(target)
      const end = distance(drop)
      const margin = event.pointerType === 'touch' ? 12 : 3
      if (Math.min(start, end) > margin || start === end) return null
      return start < end ? target : drop
    }
    function beginMove(e) {
      if (!ready || blocked || !current().drop || e.button !== 0 || !e.target.closest('.l-image'))
        return false
      const r = drawing.getBoundingClientRect(),
        t = current().target
      const x = (e.clientX - r.left) / r.width,
        y = (e.clientY - r.top) / r.height
      if (moveZone(x, y, e, r) !== t) return false
      carrying = { id: e.pointerId, x: e.clientX, y: e.clientY, r }
      return true
    }
    function showMove(e) {
      const hand = carrying
      if (!hand || hand.id !== e.pointerId) return
      const dx = e.clientX - hand.x,
        dy = e.clientY - hand.y
      if (!hand.tile && Math.hypot(dx, dy) < 5) return
      if (!hand.tile) {
        if (drawing.hasPointerCapture?.(e.pointerId) === false && e.isTrusted)
          drawing.setPointerCapture(e.pointerId)
        const t = current().target
        const tile = document.createElement('div')
        tile.className = 'l-ghost'
        tile.style.cssText = pos(t)
        const copy = image.cloneNode()
        Object.assign(copy.style, {
          width: 100 / t.w + '%',
          height: 100 / t.h + '%',
          left: (-t.x * 100) / t.w + '%',
          top: (-t.y * 100) / t.h + '%'
        })
        tile.append(copy)
        drawing.append(tile)
        hand.tile = tile
        drawing.classList.add('armed')
      }
      hand.tile.style.transform = `translate(${dx}px,${dy}px)`
    }
    function endMove(e) {
      if (!carrying || carrying.id !== e.pointerId) return
      const { tile, r } = carrying
      carrying = null
      if (!tile) return
      ignoreClick = true
      armed = false
      drawing.classList.remove('armed')
      tile.remove()
      if (e.type === 'pointercancel') return
      const x = (e.clientX - r.left) / r.width,
        y = (e.clientY - r.top) / r.height
      if (moveZone(x, y, e, r) === current().drop) good()
      else miss(x, y)
    }
    function reveal() {
      if (!current().target || blocked) return
      missed.add(list[cursor])
      hint = true
      zoom = true
      position = null
      render()
      feedback(
        current().drop
          ? 'Faites glisser le cadre 1 vers le cadre 2. Vous pouvez aussi les toucher dans cet ordre.'
          : 'C’est ici. Cliquez dans le cadre vert ou choisissez « J’ai compris ».'
      )
    }
    function showPanel(open) {
      panel = open
      const box = get('.l-panel')
      box.hidden = !open
      if (!open) {
        box.innerHTML = ''
        get('[data-r=plan]')?.focus()
        return
      }
      box.innerHTML = `<div class="l-shade" data-r="dismiss"></div><section role="dialog" aria-modal="true" aria-label="Sommaire" class="l-outline">
        <div class="l-outline-top"><h2>Les étapes</h2>${button('dismiss', 'close', 'Fermer le sommaire', 'l-square')}</div>
        <div class="l-outline-list">${list
          .map(
            (
              n,
              i
            ) => `<button data-r="jump" data-step="${i}" aria-current="${!complete && cursor === i ? 'step' : 'false'}">
        <span>${pad(i + 1)}</span>${esc(doc.steps[n].title)}${solved.has(n) ? icon('ok', 17) : ''}</button>`
          )
          .join('')}</div>
        <p>Ces images réagissent à vos clics. Rien ne change sur votre appareil.</p>
        <div class="l-keys"><kbd>Entrée</kbd> Valider <kbd>←</kbd> Revenir <kbd>?</kbd> Indice</div>
        ${button('restart', 'retry', 'Recommencer avec les repères', 'l-subtle', 'Reprendre le guide')}
      </section>`
      get('.l-outline .l-square').focus()
    }
    function onCommand(name, node, event) {
      if (panel && !['dismiss', 'jump', 'restart'].includes(name)) return
      switch (name) {
        case 'exit':
          destroy()
          options.exit?.()
          break
        case 'voice':
          speaking = !speaking
          if (!speaking) window.speechSynthesis?.cancel()
          else speak()
          node.innerHTML = icon(speaking ? 'sound' : 'silent')
          node.title = speaking ? 'Arrêter la lecture' : 'Écouter les consignes'
          node.setAttribute('aria-label', node.title)
          node.classList.toggle('on', speaking)
          break
        case 'plan':
          showPanel(true)
          break
        case 'dismiss':
          showPanel(false)
          break
        case 'jump':
          change(Number(node.dataset.step))
          break
        case 'guided':
        case 'practice':
          practice = name === 'practice'
          if (complete) replay()
          else {
            hint = false
            zoom = false
            position = null
            render()
          }
          break
        case 'retry':
          replay(true)
          break
        case 'challenge':
          practice = true
          replay()
          break
        case 'restart':
          practice = false
          replay()
          break
        case 'prev':
          if (cursor > 0) change(cursor - 1)
          break
        case 'assisted':
        case 'advance':
          good()
          break
        case 'target':
          if (event.detail === 0) good()
          else tap(event)
          break
        case 'show':
          reveal()
          break
        case 'recall':
          get('.l-reply').hidden = true
          get('.l-note').hidden = false
          speak()
          break
        case 'zoom':
          zoom = !zoom
          position = null
          render()
          break
      }
    }
    let ignoreClick = false
    bind(root, 'pointerdown', (e) => {
      ignoreClick = false
      if (beginMove(e)) return
      if (!zoom || !fitBox || !e.target.closest('.l-image')) return
      hand = { x: e.clientX, y: e.clientY, a: fitBox.x, b: fitBox.y }
    })
    bind(root, 'pointermove', (e) => {
      if (carrying) {
        showMove(e)
        return
      }
      if (!hand || !fitBox || !zoom || !e.buttons) return
      const { W, H, w, h } = fitBox,
        dx = e.clientX - hand.x,
        dy = e.clientY - hand.y
      if (Math.hypot(dx, dy) < 5 && !ignoreClick) return
      ignoreClick = true
      drawing.setPointerCapture?.(e.pointerId)
      position = { x: (W / 2 - hand.a - dx) / w, y: (H / 2 - hand.b - dy) / h }
      layout()
    })
    bind(window, 'pointerup', (e) => {
      hand = null
      endMove(e)
    })
    bind(window, 'pointercancel', (e) => {
      hand = null
      endMove(e)
    })
    bind(root, 'click', (e) => {
      if (ignoreClick && e.detail !== 0) {
        ignoreClick = false
        return
      }
      const node = e.target.closest('[data-r]')
      if (node) onCommand(node.dataset.r, node, e)
      else if (e.target.closest('.l-image')) tap(e)
      else if (e.target.closest('.l-mobile-image')) tap(e, get('.l-mobile-image'))
    })
    bind(document, 'keydown', (e) => {
      if (e.metaKey || e.altKey || e.ctrlKey || e.isComposing) return
      const key = e.key
      if (panel) {
        if (key === 'Escape') {
          showPanel(false)
          e.preventDefault()
        } else if (key === 'Tab') {
          const nodes = [...root.querySelectorAll('.l-outline button')]
          if (e.shiftKey && document.activeElement === nodes[0]) {
            nodes.at(-1)?.focus()
            e.preventDefault()
          } else if (!e.shiftKey && document.activeElement === nodes.at(-1)) {
            nodes[0]?.focus()
            e.preventDefault()
          }
        }
        return
      }
      if (key === 'Escape') {
        if (zoom && !complete) {
          zoom = false
          position = null
          render()
        } else if (options.exit) {
          destroy()
          options.exit()
        }
        return
      }
      if (complete) return
      if ((key === 'Enter' || key === ' ') && e.target.closest('button')) return
      if (key === 'ArrowLeft' && cursor > 0) change(cursor - 1)
      else if (key === '?' || key === 'h' || key === ' ') reveal()
      else if (key === 'Enter' || (key === 'ArrowRight' && !current().target)) good()
      else if (key === 'z') {
        zoom = !zoom
        position = null
        render()
      } else return
      e.preventDefault()
    })
    bind(window.speechSynthesis, 'voiceschanged', detectVoice)
    root.classList.add('lesson')
    root.classList.toggle('l-native', !!options.exit)
    render()
    return { destroy, stepNumber }
  }
  return { start }
})()
