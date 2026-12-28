// Relire les publications sur disque, indépendamment de la fenêtre ayant effectué les exports.
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { readFileSync as file, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { Script } from 'node:vm'
import '../Web/model.js'
const build = process.argv[2] || '.build/Déclic.app'
const output = process.argv[3] || '.build/controls'
const bundle = join(build, 'Contents/Resources')
// Un module Intel seul imposerait Rosetta même si le programme principal est en ARM64.
const binaries = readdirSync(build, { recursive: true }).filter((name) =>
  execFileSync('/usr/bin/file', ['-b', join(build, name)], { encoding: 'utf8' }).startsWith('Mach-O')
)
assert.ok(binaries.includes('Contents/MacOS/Declic'))
for (const name of binaries) {
  const result = spawnSync('/usr/bin/lipo', [join(build, name), '-verify_arch', 'arm64'])
  assert.equal(result.status, 0, `Composant sans version Apple Silicon · ${name}`)
}
console.log('OK · Tous les binaires de Déclic prennent en charge Apple Silicon')
const utf8 = (name) => file(name, 'utf8')
const checkRead = (path, expected, expectedImages) => {
  const raw = utf8(path)
  assert.ok(raw.startsWith('<!doctype html>'))
  assert.ok(raw.includes("default-src 'none'") && raw.includes("connect-src 'none'"))
  assert.doesNotMatch(raw, /file:\/\/|\/Users\/|\.messageHandlers|<iframe\b|__GUIDE__|<script\s+src=/iu)
  const data = raw.match(/<script type="application\/json" id="data">(.+?)<\/script>/u)
  assert.ok(data)
  const doc = JSON.parse(data[1])
  assert.deepEqual(Object.keys(doc).sort(), ['author', 'images', 'steps', 'title'])
  assert.equal(doc.steps.length, expected)
  assert.equal(doc.images.length, expectedImages)
  for (const image of doc.images) {
    assert.deepEqual(Object.keys(image).sort(), ['data', 'h', 'w'])
    assert.ok(image.w > 0 && image.h > 0 && image.data.startsWith('data:image/'))
    const bytes = Buffer.from(image.data.split(',')[1], 'base64')
    assert.ok(bytes.length > 10000)
    assert.equal(bytes.includes('Exif\0\0'), false)
  }
  for (const step of doc.steps) {
    assert.deepEqual(Object.keys(step).sort(), [
      ...(step.drop ? ['drop'] : []),
      'image',
      'note',
      'target',
      'title',
      'trap'
    ])
    if (step.drop) assert.equal(globalThis.Declic.hits(step.drop, step.target), false)
    assert.ok(doc.images[step.image])
    assert.ok(step.target && step.title && step.note)
    if (step.trap) assert.equal(globalThis.Declic.hits(step.trap.box, step.target), false)
  }
  const code = raw.slice(raw.indexOf('<script>') + 8, raw.lastIndexOf('</script>'))
  assert.doesNotMatch(
    code,
    /\bfetch\s*\(|\bXMLHttpRequest\b|\bWebSocket\b|localStorage|sendBeacon|indexedDB|document\.cookie/u
  )
  new Script(code)
  console.log(`OK · ${doc.title} · ${expected} étapes, ${expectedImages} images, un seul fichier autonome`)
  return doc
}
const course = checkRead(join(output, 'Luciole.html'), 5, 3)
const tuto = checkRead(join(output, 'Prise en main.html'), 13, 13)
assert.ok(tuto.steps[6].drop)
assert.deepEqual(tuto, JSON.parse(utf8(join(bundle, 'PremierGuide.json'))))
const example = globalThis.Declic.validate(JSON.parse(utf8(join(bundle, 'Luciole.declic'))))
assert.equal(example.title, course.title)
assert.deepEqual(
  example.steps.map((s) => s.title),
  course.steps.map((s) => s.title)
)
assert.equal(globalThis.Declic.problems(example).length, 0)
assert.deepEqual(file(join(bundle, 'Luciole.mp4')), file('.build/Luciole.mp4'))
assert.ok(file(join(output, 'Luciole.pdf')).subarray(0, 5).toString() === '%PDF-')
const interfaceSource = utf8(join(bundle, 'Atelier.html'))
assert.ok(interfaceSource.includes('window.Studio=') || interfaceSource.includes('window.Studio ='))
assert.ok(interfaceSource.includes('Studio.boot()'))
assert.doesNotMatch(interfaceSource, /\bExerciseTest\b|\.build\/|\/Users\//u)
console.log('OK · Tutoriel inclus, correspondance avec le projet, PDF et ressources de production')
