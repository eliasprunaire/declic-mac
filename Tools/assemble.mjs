import fs from 'node:fs'
import path from 'node:path'
import { exemple } from '../Assets/exercice.mjs'
import '../Web/model.js'
const read = (file) => fs.readFileSync(file, 'utf8')
const data = path.resolve(process.argv[2] || '.build/Resources')
fs.mkdirSync(data, { recursive: true })
const write = (name, content) => fs.writeFileSync(path.join(data, name), content)
const source = JSON.parse(read('.build/photos.json'))
const dc = globalThis.Declic
const sample = dc.validate(exemple(source))
if (dc.problems(sample).length) throw new Error('L’exercice doit être complet')
write('Luciole.declic', JSON.stringify(sample))
fs.copyFileSync('.build/Luciole.mp4', path.join(data, 'Luciole.mp4'))
const head = `<!doctype html>
<html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src 'none'; media-src 'none'; connect-src 'none'; base-uri 'none'; form-action 'none'; frame-src 'none'; object-src 'none'">
<meta name="referrer" content="no-referrer">
<meta name="color-scheme" content="dark">`
const shared = read('Web/reader.css')
const icons = read('Web/icons.js')
const reader = read('Web/reader.js')
const base = `${head}<title>Déclic</title><style>${shared}</style></head>
<body><main id="guide"></main>
<script type="application/json" id="data">__GUIDE__</script>
<script>${icons};\n${reader};
const data=JSON.parse(document.getElementById('data').textContent);
document.title=data.title+' · Déclic';
Lecteur.start(document.getElementById('guide'),data);
</script></body></html>`
const sourceJS = ['icons', 'model', 'script', 'reader', 'studio', 'imports', 'scriptDialog', 'exchange']
  .map((name) => read('Web/' + name + '.js'))
  .join('\n;\n')
const template = `${head}<title>Déclic</title><style>${shared}\n${read('Web/studio.css')}</style></head>
<body>${read('Web/studio.html')}
<script>const readerTemplate=${dc.scriptJSON(base)};\n${sourceJS};\nStudio.boot();</script></body></html>`
write('Atelier.html', template)
