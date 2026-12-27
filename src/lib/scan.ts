/**
 * Camera scanning, loaded only when someone scans: a barcode read from a photo (then looked up in
 * Open Food Facts), or the nutrition table read from a photo on the phone itself (tesseract.js,
 * English and Greek). The reader's files are served from ./ocr/ by the app, never from a CDN.
 */
import { BarcodeDetector, prepareZXingModule } from 'barcode-detector/ponyfill'
import zxingWasm from 'zxing-wasm/reader/zxing_reader.wasm?url'
import { OEM, PSM, createWorker } from 'tesseract.js'
import { isBarcode, parseProduct, productUrl, type ProductResult } from './off'

prepareZXingModule({ overrides: { locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? zxingWasm : prefix + path) } })

/** Decodes a photo, scaled so its long side is at most `max` px. */
async function draw(file: Blob, max: number): Promise<HTMLCanvasElement> {
  const img = await createImageBitmap(file)
  const scale = Math.min(1, max / Math.max(img.width, img.height))
  const c = document.createElement('canvas')
  c.width = Math.round(img.width * scale)
  c.height = Math.round(img.height * scale)
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
  img.close()
  return c
}

/** The product barcode in a photo, or null. Tries a small copy first (fast), then a larger one. */
export async function readBarcode(file: Blob): Promise<string | null> {
  const detector = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] })
  for (const max of [1200, 2400]) {
    const found = (await detector.detect(await draw(file, max))).map((b) => b.rawValue).find(isBarcode)
    if (found) return found
  }
  return null
}

/** 'missing' when the product isn't in the database or has no numbers. Throws when offline. */
export async function lookupBarcode(code: string): Promise<ProductResult | 'missing'> {
  const res = await fetch(productUrl(code))
  if (res.status === 404) return 'missing'
  if (!res.ok) throw new Error(`Open Food Facts answered ${res.status}`)
  return parseProduct(await res.json()) ?? 'missing'
}

type Line = { text: string; y0: number; y1: number }

/**
 * The text of a photographed nutrition table. `onProgress` gets 0..1 while it reads.
 * Two readings of the same photo, merged row by row: English + Greek finds the row names
 * (Greek letters confuse its digits), then English alone at higher resolution reads the numbers.
 */
export async function readLabelText(file: Blob, onProgress: (p: number) => void): Promise<string> {
  const base = new URL('./ocr/', document.baseURI).href
  let stage = 0
  const worker = await createWorker(['eng', 'ell'], OEM.LSTM_ONLY, {
    workerPath: `${base}core/worker.min.js`,
    corePath: `${base}core/`,
    langPath: `${base}lang`,
    // The service worker caches these files; tesseract's own copy in IndexedDB would double the space.
    cacheMethod: 'none',
    logger: (m) => {
      if (m.status === 'recognizing text') onProgress((stage + m.progress) / 2)
    },
  })
  /** Reads the photo at `max` px, returning its lines with their height on the photo (0..1). */
  const read = async (max: number): Promise<Line[]> => {
    const canvas = await draw(file, max)
    // One column of rows: keeps each label row (name … numbers) on one line.
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_COLUMN, preserve_interword_spaces: '1' })
    const { data } = await worker.recognize(canvas, {}, { blocks: true })
    return (data.blocks ?? [])
      .flatMap((b) => b.paragraphs.flatMap((p) => p.lines))
      .map((l) => ({ text: l.text.trim(), y0: l.bbox.y0 / canvas.height, y1: l.bbox.y1 / canvas.height }))
  }
  try {
    const words = await read(1600)
    stage = 1
    await worker.reinitialize('eng', OEM.LSTM_ONLY)
    const numbers = await read(3200)
    return mergeLines(words, numbers)
  } finally {
    await worker.terminate()
  }
}

/** Each numbers line, followed by the words (no digits) of the words lines beside it. */
function mergeLines(words: Line[], numbers: Line[]): string {
  const rows = numbers.map((n) => ({ ...n, extra: [] as string[] }))
  for (const w of words) {
    const text = w.text.split(/\s+/).filter((t) => !/\d/.test(t)).join(' ')
    if (!text) continue
    const overlap = rows.map((r) => Math.min(r.y1, w.y1) - Math.max(r.y0, w.y0))
    const best = overlap.indexOf(Math.max(...overlap))
    if (best >= 0 && overlap[best] > 0) rows[best].extra.push(text)
    else rows.push({ text, y0: w.y0, y1: w.y1, extra: [] })
  }
  return rows
    .sort((a, b) => a.y0 - b.y0)
    .map((r) => [r.text, ...r.extra].join(' '))
    .join('\n')
}
