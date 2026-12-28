import test from 'node:test'
import assert from 'node:assert/strict'
import '../Web/model.js'
const D = globalThis.Declic
const b = { x: 0.1, y: 0.2, w: 0.2, h: 0.06 }
const mockImage = {
  w: 1920,
  h: 1080,
  data: 'data:image/png;base64,ZWNyYW4=',
  words: [{ text: 'Paramètres', box: b }],
  time: 23,
  ocr: true
}
const make = () => ({
  version: 1,
  title: 'Cours',
  author: 'Laboratoire',
  assets: { a: structuredClone(mockImage) },
  steps: [{ id: 'step1', asset: 'a', title: 'Ouvrez', note: 'À vous', target: b, trap: null, masks: [] }]
})
test('coordonnées normalisées et bords sur toutes les tailles', () => {
  for (let i = 0; i < 500; i++) {
    const a = i / 499,
      box = D.around(a, 1 - a, 0.12, 0.08)
    assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.w <= 1 + 1e-10 && box.y + box.h <= 1 + 1e-10)
    assert.ok(D.has(box, a, 1 - a))
  }
})
test('rectangles dessinés dans les quatre sens', () => {
  assert.deepEqual(D.rect(0.75, 0.875, 0.25, 0.125), { x: 0.25, y: 0.125, w: 0.5, h: 0.75 })
  assert.deepEqual(D.rect(-4, 1, 1, -1), { x: 0, y: 0, w: 1, h: 1 })
})
test('la recherche ignore accents, casse et zones masquées, y compris les recouvrements partiels', () => {
  const d = make()
  assert.equal(D.search(d, 'parametres').length, 1)
  d.steps[0].masks = [{ x: 0.26, y: 0.21, w: 0.06, h: 0.3 }]
  assert.equal(D.search(d, 'PARAMÈTRES').length, 0)
})
test('aimantation au texte le plus précis', () => {
  const d = make(),
    a = d.assets.a
  a.words.push({ text: 'Court', box: { x: 0.16, y: 0.2, w: 0.05, h: 0.04 } })
  assert.equal(D.word(a, d.steps[0], 0.18, 0.21).text, 'Court')
  assert.equal(D.word(a, d.steps[0], 0.98, 0.98), undefined)
  a.words[1].flag = 'Réservé'
  assert.equal(D.word(a, d.steps[0], 0.18, 0.21).text, 'Paramètres')
})
test('validation stricte de la structure et des images du projet', () => {
  assert.deepEqual(D.validate(make()), make())
  for (const alter of [
    (d) => (d.version = 9),
    (d) => (d.assets.a.data = 'https://invalid.example/'),
    (d) => (d.steps[0].asset = '__proto__'),
    (d) => (d.steps[0].target = { ...b, w: -2 }),
    (d) => (d.steps[0].target = { ...b, w: 1.6 }),
    (d) => (d.steps[0].target = { ...b, x: NaN }),
    (d) => d.steps.push(d.steps[0]),
    (d) => (d.steps[0].masks = [{}]),
    (d) => (d.assets.a.w = 99999),
    (d) => (d.steps[0].title = {}),
    (d) => (d.steps[0].trap = { box: null, text: 'Erreur' }),
    (d) => (d.steps = [])
  ]) {
    const d = make()
    alter(d)
    assert.throws(() => D.validate(d))
  }
})
test('un projet ouvert ne conserve aucun champ arbitraire ou image orpheline', () => {
  const d = make()
  d.steps[0].unrelated = 'marqueur'
  d.assets.aside = { ...mockImage, data: 'marqueur' }
  assert.equal(JSON.stringify(D.validate(d)).includes('marqueur'), false)
})
test('une zone masquée ne peut pas servir de cible, ni signaler une fausse piste', () => {
  const d = make()
  assert.equal(D.problems(d).length, 0)
  d.steps[0].masks = [b]
  assert.equal(D.problems(d).length, 1)
  d.steps[0].masks = []
  d.steps[0].trap = { box: b, text: 'Ici' }
  assert.equal(D.problems(d).length, 1)
  d.steps[0].target = null
  d.steps[0].trap = null
  assert.equal(D.problems(d).length, 0)
})
test('publication par liste explicite sans texte reconnu, origine, champs cachés ou horodatage', async () => {
  const d = make()
  d.assets.a.source = 'SOURCE_PRIVEE'
  d.assets.a.words.push({ text: 'LECTURE_PRIVEE', box: b })
  d.steps[0].private = 'INVISIBLE'
  d.steps.push({ ...d.steps[0], id: 'step2' })
  const result = await D.publish(d, async () => 'image aplatie')
  const s = JSON.stringify(result)
  for (const word of ['SOURCE_PRIVEE', 'LECTURE_PRIVEE', 'INVISIBLE', 'time', 'ZWNyYW4', 'step1', 'words'])
    assert.equal(s.includes(word), false)
  assert.equal(result.images.length, 1)
  assert.equal(result.steps[0].image, result.steps[1].image)
})
test('deux masques différents ne partagent pas le même rendu', async () => {
  const d = make(),
    m = { x: 0.8, y: 0.8, w: 0.1, h: 0.1 }
  d.steps.push({ ...d.steps[0], masks: [m], id: 'step2' })
  let calls = 0
  const p = await D.publish(d, async (_image, masks) => {
    calls++
    return masks.length ? 'expurgée' : 'publique'
  })
  assert.equal(calls, 2)
  assert.notEqual(p.steps[0].image, p.steps[1].image)
  assert.equal(p.images[1].data, 'expurgée')
})
test('une cible masquée bloque la publication', async () => {
  const d = make()
  d.steps[0].masks = [b]
  await assert.rejects(
    D.publish(d, async () => ''),
    /tape 1/
  )
})
test('le document livré reste inerte si un titre contient une fin de script ou un motif de remplacement', () => {
  const hostile = 'Or <' + '/script><script>1<2 & $& $' + "'"
  const escaped = D.scriptJSON({ hostile })
  assert.equal(escaped.includes('<'), false)
  assert.equal(JSON.parse(escaped).hostile, hostile)
})
test('historique avec coalescence de frappe, limite et bifurcation après annulation', () => {
  const h = new D.History(3)
  h.remember('a', 'title', 100)
  h.remember('b', 'title', 180)
  h.remember('c', 'note', 190)
  assert.equal(h.undo('d'), 'c')
  assert.equal(h.undo('c'), 'a')
  assert.equal(h.redo('a'), 'c')
  h.remember('c', 'note', 200)
  assert.equal(h.canRedo, false)
  for (let i = 0; i < 20; i++) h.remember(i)
  for (const i of [19, 18, 17]) assert.equal(h.undo(i + 1), i)
  assert.equal(h.canUndo, false)
})
test('masquage d’un mot sur plusieurs images sans duplication, limite transactionnelle', () => {
  const d = make()
  d.steps.push({ ...d.steps[0], id: 'step2', masks: [] })
  const matches = D.search(d, 'paramètres')
  assert.equal(D.maskResults(d, matches), 2)
  assert.equal(D.search(d, 'parametres').length, 0)
  assert.equal(D.maskResults(d, matches), 0)
  const bad = make()
  bad.steps.push({ ...bad.steps[0], id: 'step2', masks: Array(300).fill({ x: 0.9, y: 0.9, w: 0.1, h: 0.1 }) })
  assert.throws(() => D.maskResults(bad, D.search(bad, 'paramètres')))
  assert.equal(bad.steps[0].masks.length, 0)
})

test('une mention partiellement recouverte reste signalée', () => {
  const d = make(),
    step = d.steps[0]
  step.masks = [{ x: 0.08, y: 0.19, w: 0.15, h: 0.1 }]
  assert.equal(D.covered(step, b), true)
  assert.equal(D.concealed(step, b), false)
  step.masks.push(D.grow(b, 0.01, 0.01))
  assert.equal(D.concealed(step, b), true)
})

test('le contrôle des copies aligne les masques uniquement pour les images partagées', () => {
  const d = make()
  const original = d.steps[0],
    a = { x: 0.01, y: 0.015, w: 0.02, h: 0.02 },
    b = { x: 0.75, y: 0.66, w: 0.01, h: 0.05 }
  original.masks = [a]
  d.steps.push(
    { ...original, id: 'bis', masks: [b] },
    { ...original, id: 'autre', asset: 'autre', masks: [] }
  )
  d.assets.autre = structuredClone(d.assets.a)
  const plan = D.sharedMasks(d)
  assert.deepEqual([...plan.keys()], [0, 1])
  assert.deepEqual(plan.get(0), [a, b])
  assert.deepEqual(original.masks, [a])
  for (const [i, masks] of plan) d.steps[i].masks = structuredClone(masks)
  assert.equal(D.sharedMasks(d).size, 0)
  assert.deepEqual(d.steps[2].masks, [])
  assert.deepEqual(d.steps[1].masks, [a, b])
})

test('un glissement conserve ses deux zones à la réouverture et dans la publication', async () => {
  const d = make(),
    landing = { x: 0.65, y: 0.62, w: 0.1, h: 0.065 }
  d.steps[0].drop = landing
  const loaded = D.validate(d)
  assert.deepEqual(loaded.steps[0].drop, landing)
  assert.equal(D.problems(loaded).length, 0)
  assert.deepEqual((await D.publish(loaded, async () => 'copie')).steps[0].drop, landing)
  const out = make()
  out.steps[0].drop = { ...landing, x: 1.04 }
  assert.throws(() => D.validate(out))
})
test('un glissement incomplet, chevauché ou masqué bloque la publication', async () => {
  const landing = { x: 0.65, y: 0.62, w: 0.1, h: 0.065 }
  for (const change of [
    (s) => (s.target = null),
    (s) => (s.drop = s.target),
    (s) => (s.masks = [{ ...landing, x: 0.7 }]),
    (s) => (s.trap = { text: 'Mauvais choix', box: landing })
  ]) {
    const d = make()
    d.steps[0].drop = landing
    change(d.steps[0])
    assert.ok(D.problems(d).length)
    await assert.rejects(D.publish(d, async () => 'copie'))
  }
})
