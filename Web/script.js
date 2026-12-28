// Rapproche le libellé cité d'un texte réellement présent sur une capture.
// Aucun modèle distant ni génération de clic en l'absence de correspondance.
globalThis.ScriptGuide = (() => {
  'use strict'
  const D = globalThis.Declic
  const normalize = (s) =>
    s
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .replace(/[^\p{L}\d]+/gu, ' ')
      .trim()
  const quotes = /«\s*([^»]+?)\s*»|“([^”]+)”|"([^"]+)"|`([^`]+)`/u
  const fields = (line) => {
    const title = line.replace(/^(?:[-*•]|\d{1,2}[.)])\s+/u, '').trim()
    const hit = title.match(quotes)
    const raw = hit ? hit.slice(1).find(Boolean)?.trim() : title
    const context = hit
      ? normalize(title.replace(quotes, ' '))
          .split(' ')
          .filter((token) => token.length > 2 || /^\d\d$/.test(token))
      : []
    return { title, context, raw, needle: normalize(raw), hasQuotes: !!hit }
  }
  const centerY = (b) => b.y + b.h / 2
  function contextScore(option, tokens) {
    if (!tokens.length) return 0
    let best = 0
    for (const word of option.nearby) {
      // Un mot distinctif sur la même ligne a plus de poids qu'un texte éloigné.
      const gap = Math.abs(centerY(option.box) - centerY(word.box))
      const distance = Math.max(0, gap - Math.max(word.box.h, option.box.h) * 0.7)
      if (distance > 0.055) continue
      const matches = word.tokens.filter((t) => tokens.includes(t))
      if (matches.length) {
        const weight = Math.max(...matches.map((t) => (t.length >= 4 || /^\d\d$/.test(t) ? 1 : 0.35)))
        best = Math.max(best, (1 - distance / 0.055) * 40 * weight)
      }
    }
    return best
  }
  function prepare(doc) {
    const seen = new Set(),
      plans = D.sharedMasks(doc),
      byToken = new Map()
    doc.steps.forEach((s, i) => {
      if (seen.has(s.asset)) return
      seen.add(s.asset)
      const image = doc.assets[s.asset]
      const masks = plans.get(i) || s.masks
      if (masks.length > 300) throw new Error('Une image réutilisée a plus de 300 masques différents.')
      const words = []
      for (const w of image.words) {
        if (w.flag || !w.text || D.covered({ masks }, w.box)) continue
        const norm = normalize(w.text)
        if (!norm) continue
        const target = D.labelBox(image, w)
        const item = {
          asset: s.asset,
          i,
          masks,
          box: w.box,
          text: w.text,
          norm,
          tokens: norm.split(' '),
          target: D.covered({ masks }, target) ? w.box : target,
          nearby: words
        }
        words.push(item)
        for (const token of new Set(item.tokens)) {
          if (!byToken.has(token)) byToken.set(token, [])
          byToken.get(token).push(item)
        }
      }
    })
    function match(text) {
      const lines = text
        .split(/\r\n?|\n/u)
        .map((s) => s.trim())
        .filter(Boolean)
      if (lines.length > D.maxSteps) throw new Error('Le texte dépasse 80 étapes.')
      let previous = 0,
        previousWord = ''
      return lines.map((line, n) => {
        const { title, raw, needle, context, hasQuotes } = fields(line)
        if (title.length > 140) throw new Error(`La ligne ${n + 1} dépasse 140 caractères.`)
        const token = needle.split(' ')[0]
        const choices = byToken.get(token) || []
        const ranked = []
        for (const option of choices) {
          const exact = option.norm === needle
          if (!exact && (!hasQuotes || !` ${option.norm} `.includes(` ${needle} `))) continue
          const textScore = exact ? 100 : 38 + (32 * needle.length) / option.norm.length
          const direction =
            option.i < previous ? -10 : option.i === previous && needle === previousWord ? -3 : 0
          const score = textScore + direction + contextScore(option, context)
          const { asset, i, text, target, masks } = option
          ranked.push({ asset, i, text, target, masks, score })
        }
        ranked.sort(
          (a, b) => b.score - a.score || a.i - b.i || a.target.y - b.target.y || a.target.x - b.target.x
        )
        const options = ranked.slice(0, 80)
        if (options[0]) previous = options[0].i
        previousWord = needle
        const newTitle = hasQuotes || !options.length || raw.length > 121 ? title : `Cliquez sur « ${raw} ».`
        return { title: newTitle, raw, options }
      })
    }
    return { match }
  }
  function make(doc, rows, selections, append, id) {
    if (!rows.length) throw new Error('Écrivez au moins une étape.')
    const steps = append ? [...doc.steps] : []
    if (steps.length + rows.length > D.maxSteps) throw new Error('Le guide dépasserait 80 étapes.')
    const assets = append ? { ...doc.assets } : {}
    rows.forEach((row, n) => {
      const choice = row.options[selections[n] || 0]
      if (!choice) throw new Error(`La ligne ${n + 1} n’a pas de cible.`)
      assets[choice.asset] = doc.assets[choice.asset]
      steps.push({
        id: id(),
        asset: choice.asset,
        title: row.title,
        note: '',
        target: { ...choice.target },
        trap: null,
        masks: structuredClone(choice.masks)
      })
    })
    return { ...doc, assets, steps }
  }
  return { prepare, make }
})()
