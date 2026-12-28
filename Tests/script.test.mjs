import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { exemple } from '../Assets/exercice.mjs'
import '../Web/model.js'
import '../Web/script.js'

const S = globalThis.ScriptGuide
const D = globalThis.Declic
const source = D.validate(exemple(JSON.parse(readFileSync('.build/photos.json', 'utf8'))))
const example =
  'Sur la ligne Caméra, cliquez sur « Tester ».\nRepérez « Mémoriser ce choix ».\nPour garder la caméra éteinte, choisissez « Refuser ».\nSur la ligne 02, repérez « Caméra bloquée ».'
const parse = (input, doc = source) => S.prepare(doc).match(input)
test('quatre consignes sur les trois images du film fictif', () => {
  const rows = parse(example)
  assert.deepEqual(
    rows.map((r) => r.options[0]?.asset),
    ['start', 'ask', 'ask', 'end']
  )
  for (const [i, j] of [0, 2, 3, 4].entries()) {
    const chosen = rows[i].options[0]
    const b = chosen.target
    assert.ok(D.has(source.steps[j].target, b.x + b.w / 2, b.y + b.h / 2), rows[i].title)
  }
  assert.ok(rows[0].options.length >= 5, 'Les autres boutons Tester doivent rester disponibles.')
})
test('un même bouton se distingue par la ligne citée dans le texte', () => {
  const rows = parse(
    'Sur la ligne Microphone, cliquez sur « Tester ».\nSur la ligne Caméra, cliquez sur « Tester ».'
  )
  const [first, second] = rows.map((r) => r.options[0].target)
  assert.ok(D.hits(first, source.steps[0].trap.box))
  assert.ok(D.hits(second, source.steps[0].target))
})
test('listes numérotées, guillemets, typographie et accents', () => {
  const list = parse('1. Testez “Caméra”.\n- Repérez "Refuser".\n\n3) Choisissez `Camera bloquee`.')
  assert.equal(list.length, 3)
  assert.equal(list[0].title, 'Testez “Caméra”.')
  assert.equal(list[2].options[0].text, 'Caméra bloquée')
  assert.equal(parse('Caméra bloquée')[0].title, 'Cliquez sur « Caméra bloquée ».')
  assert.ok(parse('« Autoriser »')[0].options[0].text === 'Autoriser')
})
test('exclusion des zones privées et de leurs copies dans une suggestion', () => {
  const d = structuredClone(source)
  d.steps[2].masks.push(source.steps[3].target)
  assert.ok(parse('« Refuser »', d)[0].options.length === 0)
  assert.ok(parse('« Autoriser »', d)[0].options[0].masks.length === 1)
  assert.equal(d.steps[1].masks.length, 0)
  d.assets.ask.words.find((w) => w.text === 'Autoriser').flag = 'Confidentiel'
  assert.equal(
    parse('« Autoriser »', d)[0].options.some((o) => o.text === 'Autoriser'),
    false
  )
})
test('aucune invention si le bouton manque, les longues lignes restent explicites', () => {
  assert.equal(parse('Sélectionnez « Bouton inexistant ».')[0].options.length, 0)
  assert.equal(parse('« Autori »')[0].options.length, 0)
  assert.throws(() => parse('a'.repeat(141)), /140/)
  assert.throws(() => parse('« Tester »\n'.repeat(81)), /80/)
  assert.deepEqual(parse(' \n  '), [])
})
test('compilation réversible avec le choix de l’auteur, sans toucher à la source', () => {
  const rows = parse(example)
  const other = rows[0].options.findIndex((o) => o.asset === 'start' && o.target.y > 0.75 && o.target.y < 0.8)
  const doc = S.make(source, rows, [other, 0, 0, 0], false, () => crypto.randomUUID())
  assert.equal(source.steps.length, 5)
  assert.equal(doc.steps.length, 4)
  assert.ok(D.hits(doc.steps[0].target, source.steps[0].trap.box))
  assert.deepEqual(D.problems(D.validate(doc)), [])
  assert.equal(S.make(source, rows, [], true, () => crypto.randomUUID()).steps.length, 9)
  assert.throws(() => S.make(source, parse('« rien ici »'), [], false, () => crypto.randomUUID()), /cible/)
})
test('les masques sont conservés sans être partagés par référence', () => {
  const d = structuredClone(source)
  d.steps[1].masks.push({ x: 0.9, y: 0.8, w: 0.02, h: 0.02 })
  const doc = S.make(d, parse('« Refuser »\n« Autoriser »', d), [], false, () => crypto.randomUUID())
  assert.deepEqual(doc.steps[0].masks, doc.steps[1].masks)
  doc.steps[0].masks[0].x = 0.3
  assert.equal(doc.steps[1].masks[0].x, 0.9)
  assert.equal(d.steps[1].masks[0].x, 0.9)
  assert.deepEqual(Object.keys(doc.assets), ['ask'])
})
