// Runs before `vite` and `vite build`: copies the label reader's engine (tesseract.js worker and
// its WebAssembly core) from node_modules into public/ocr/core/, so the app serves it itself
// instead of loading it from a CDN. The language data (public/ocr/lang/) is committed.
// Only the LSTM cores are copied: the app reads with the LSTM engine only.
import { copyFileSync, mkdirSync } from 'node:fs'

const out = 'public/ocr/core'
mkdirSync(out, { recursive: true })
copyFileSync('node_modules/tesseract.js/dist/worker.min.js', `${out}/worker.min.js`)
for (const v of ['', '-simd', '-relaxedsimd']) {
  const f = `tesseract-core${v}-lstm.wasm.js`
  copyFileSync(`node_modules/tesseract.js-core/${f}`, `${out}/${f}`)
}
