globalThis.Declic = (() => {
  'use strict'
  const clamp = (n, low = 0, high = 1) => Math.min(high, Math.max(low, n))
  function rect(ax, ay, bx, by) {
    const x = clamp(Math.min(ax, bx)),
      y = clamp(Math.min(ay, by))
    return { x, y, w: clamp(Math.max(ax, bx)) - x, h: clamp(Math.max(ay, by)) - y }
  }
  const around = (x, y, w, h) => ({
    x: clamp(x - w / 2, 0, 1 - Math.min(w, 1)),
    y: clamp(y - h / 2, 0, 1 - Math.min(h, 1)),
    w: Math.min(w, 1),
    h: Math.min(h, 1)
  })
  const grow = (r, x, y) => rect(r.x - x, r.y - y, r.x + r.w + x, r.y + r.h + y)
  const labelBox = (image, word) => grow(word.box, Math.max(0.004, 8 / image.w), Math.max(0.006, 6 / image.h))
  const has = (r, x, y) =>
    x >= r.x - 1e-8 && y >= r.y - 1e-8 && x <= r.x + r.w + 1e-8 && y <= r.y + r.h + 1e-8
  const hits = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
  const covered = (step, box) => step.masks.some((mask) => hits(mask, box))
  const concealed = (step, box) =>
    step.masks.some(
      (r) => r.x <= box.x && r.y <= box.y && r.x + r.w >= box.x + box.w && r.y + r.h >= box.y + box.h
    )
  // Deux étapes issues de la même capture peuvent avoir été retouchées séparément.
  function sharedMasks(doc) {
    const groups = new Map(),
      plan = new Map()
    const key = (b) => [b.x, b.y, b.w, b.h].join(',')
    for (const step of doc.steps) {
      if (!groups.has(step.asset)) groups.set(step.asset, new Map())
      for (const b of step.masks) groups.get(step.asset).set(key(b), b)
    }
    doc.steps.forEach((s, i) => {
      const union = groups.get(s.asset)
      if (union.size !== new Set(s.masks.map(key)).size) plan.set(i, [...union.values()])
    })
    return plan
  }
  const visible = (s, w) => !w.flag && !!w.text && !covered(s, w.box)
  const plain = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('fr').trim()
  function word(image, step, x, y) {
    return image.words
      .filter((w) => visible(step, w) && has(grow(w.box, 0.004, 0.006), x, y))
      .sort((a, b) => a.box.w * a.box.h - b.box.w * b.box.h)[0]
  }
  function search(doc, query) {
    const q = plain(query)
    if (!q) return []
    return doc.steps.flatMap((step, i) =>
      doc.assets[step.asset].words
        .filter((w) => visible(step, w) && plain(w.text).includes(q))
        .map((w) => ({ i, text: w.text, box: w.box }))
    )
  }
  function maskResults(doc, matches) {
    const changed = new Map()
    let count = 0
    for (const { i, box } of matches) {
      const current = changed.get(i) || doc.steps[i].masks.slice()
      if (concealed({ masks: current }, box)) continue
      if (current.length >= 300) throw new Error('Une étape dépasserait 300 masques. Affinez la recherche.')
      current.push(grow(box, 0.006, 0.008))
      changed.set(i, current)
      count++
    }
    for (const [i, masks] of changed) doc.steps[i].masks = masks
    return count
  }
  function check(condition) {
    if (!condition) throw new Error('Ce fichier ne correspond pas à un projet Déclic lisible.')
  }
  function string(value, max) {
    check(typeof value === 'string' && value.length <= max)
    return value
  }
  function area(r) {
    check(
      r &&
        [r.x, r.y, r.w, r.h].every(Number.isFinite) &&
        r.x >= 0 &&
        r.y >= 0 &&
        r.w > 0 &&
        r.h > 0 &&
        r.x + r.w <= 1.00001 &&
        r.y + r.h <= 1.00001
    )
    return { x: r.x, y: r.y, w: r.w, h: r.h }
  }
  function asset(v) {
    check(
      v &&
        Number.isInteger(v.w) &&
        Number.isInteger(v.h) &&
        v.h > 0 &&
        v.w > 0 &&
        v.h <= 2560 &&
        v.w <= 2560 &&
        Array.isArray(v.words) &&
        v.words.length <= 800 &&
        typeof v.data === 'string' &&
        v.data.length < 44000000 &&
        /^data:image\/(?:jpeg|png);base64,[A-Za-z0-9+/]+=*$/.test(v.data)
    )
    const result = {
      data: v.data,
      w: v.w,
      h: v.h,
      ocr: v.ocr === true,
      words: v.words.map((w) => {
        const label = { text: string(w.text, 600), box: area(w.box) }
        if (w.flag) {
          label.flag = string(w.flag, 80)
          label.text = ''
        }
        return label
      })
    }
    if (Number.isFinite(v.time) && v.time >= 0) result.time = v.time
    return result
  }
  const maxSteps = 80
  function validate(doc) {
    check(
      doc?.version === 1 &&
        Array.isArray(doc.steps) &&
        doc.steps.length > 0 &&
        doc.steps.length <= maxSteps &&
        doc.assets
    )
    const assets = {},
      ids = new Set()
    const steps = doc.steps.map((s) => {
      check(
        s &&
          /^[\w-]{1,72}$/.test(string(s.id, 72)) &&
          !ids.has(s.id) &&
          /^[\w-]{1,72}$/.test(string(s.asset, 72)) &&
          !(s.asset in Object.prototype) &&
          Object.hasOwn(doc.assets, s.asset) &&
          Array.isArray(s.masks) &&
          s.masks.length <= 300
      )
      ids.add(s.id)
      if (!assets[s.asset]) assets[s.asset] = asset(doc.assets[s.asset])
      return {
        id: s.id,
        asset: s.asset,
        title: string(s.title, 140),
        note: string(s.note, 480),
        target: s.target === null ? null : area(s.target),
        ...(s.drop === undefined ? {} : { drop: area(s.drop) }),
        trap: s.trap === null ? null : { box: area(s.trap.box), text: string(s.trap.text, 260) },
        masks: s.masks.map(area)
      }
    })
    return { version: 1, title: string(doc.title, 120), author: string(doc.author, 80), assets, steps }
  }
  function problems(doc) {
    const problems = []
    if (!doc.title.trim()) problems.push({ i: 0, message: 'Nommez le guide.' })
    if (!doc.steps.length) problems.push({ i: 0, message: 'Ajoutez une image.' })
    doc.steps.forEach((s, i) => {
      const add = (message) => problems.push({ i, message: `Étape ${i + 1} · ${message}` })
      if (!s.title.trim()) add('Écrivez une consigne.')
      if (s.target && covered(s, s.target)) add('Un masque recouvre la cible.')
      if (s.drop) {
        if (!s.target) add('Définissez le départ du glissement.')
        else if (hits(s.target, s.drop)) add('Le départ et l’arrivée se chevauchent.')
        if (covered(s, s.drop)) add('Un masque recouvre l’arrivée.')
        if (s.trap && hits(s.trap.box, s.drop)) add('La fausse piste recouvre l’arrivée.')
      }
      if (s.trap) {
        if (!s.target) add('Définissez une cible ou retirez la fausse piste.')
        else if (hits(s.target, s.trap.box)) add('La fausse piste recouvre la cible.')
        if (!s.trap.text.trim()) add('Expliquez la fausse piste.')
        if (covered(s, s.trap.box)) add('Un masque recouvre la fausse piste.')
      }
    })
    return problems
  }
  // Rien de privé ne transite dans le lecteur, même si le projet acquiert de nouveaux champs
  async function publish(doc, bake) {
    const issues = problems(doc)
    if (issues.length) throw new Error(issues[0].message)
    const images = [],
      steps = [],
      unique = new Map()
    for (const s of doc.steps) {
      const key = JSON.stringify([s.asset, s.masks])
      if (!unique.has(key)) {
        const original = doc.assets[s.asset]
        const data = await bake(original, s.masks)
        unique.set(key, images.length)
        images.push({ data, w: original.w, h: original.h })
      }
      steps.push({
        title: s.title.trim(),
        note: s.note.trim(),
        target: s.target ? area(s.target) : null,
        ...(s.drop ? { drop: area(s.drop) } : {}),
        trap: s.trap ? { box: area(s.trap.box), text: s.trap.text.trim() } : null,
        image: unique.get(key)
      })
    }
    return { title: doc.title.trim(), author: doc.author.trim(), images, steps }
  }
  function scriptJSON(value) {
    return JSON.stringify(value)
      .replaceAll('<', '\\u003c')
      .replaceAll('>', '\\u003e')
      .replaceAll('&', '\\u0026')
      .replaceAll('\u2028', '\\u2028')
      .replaceAll('\u2029', '\\u2029')
  }
  class History {
    constructor(limit = 60) {
      this.limit = limit
      this.clear()
    }
    clear() {
      this.past = []
      this.future = []
      this.breakGroup()
    }
    breakGroup() {
      this.key = null
      this.last = 0
    }
    remember(snapshot, key = null, now = Date.now()) {
      if (!key || this.key !== key || now - this.last > 750) {
        this.past.push(snapshot)
        if (this.past.length > this.limit) this.past.shift()
      }
      this.future = []
      this.last = now
      this.key = key
    }
    get canUndo() {
      return this.past.length > 0
    }
    get canRedo() {
      return this.future.length > 0
    }
    undo(current) {
      return this.move(this.past, this.future, current)
    }
    redo(current) {
      return this.move(this.future, this.past, current)
    }
    move(from, to, current) {
      if (!from.length) return current
      this.breakGroup()
      to.push(current)
      return from.pop()
    }
  }
  return {
    clamp,
    rect,
    around,
    grow,
    labelBox,
    has,
    hits,
    covered,
    concealed,
    sharedMasks,
    word,
    search,
    maskResults,
    validate,
    problems,
    publish,
    scriptJSON,
    History,
    maxSteps
  }
})()
