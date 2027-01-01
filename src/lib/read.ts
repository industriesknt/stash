import { createWorker, type Worker } from 'tesseract.js'

// Reading a proof happens on the phone, not on a server: the screenshot of his
// bank never leaves the device to be read, and there is no per-read bill. The
// language data and the wasm core are served from this app so a read works
// offline after the first one.
const base = import.meta.env.BASE_URL

export const READER_ID = 'tesseract-on-device-v1'

// A phone screenshot is a big frame with small print. The reader does better on
// a flattened, contrast-stretched copy at a width that makes the print big.
async function prepare(photo: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(photo, { imageOrientation: 'from-image' })
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) return photo

  const targetW = 1800
  const scale = Math.min(3, Math.max(1, targetW / bitmap.width))
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)

  const image = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const px = image.data
  let min = 255
  let max = 0
  const grey = new Uint8ClampedArray(px.length / 4)
  for (let i = 0, j = 0; i < px.length; i += 4, j++) {
    const g = (px[i] * 0.299 + px[i + 1] * 0.587 + px[i + 2] * 0.114) | 0
    grey[j] = g
    if (g < min) min = g
    if (g > max) max = g
  }
  const range = Math.max(1, max - min)
  for (let j = 0; j < grey.length; j++) {
    const v = ((grey[j] - min) * 255) / range
    const k = j * 4
    px[k] = v
    px[k + 1] = v
    px[k + 2] = v
    px[k + 3] = 255
  }
  ctx.putImageData(image, 0, 0)
  const out = await new Promise<Blob | null>((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'))
  return out ?? photo
}

let workerPromise: Promise<Worker> | null = null

function getWorker(onProgress?: (p: number) => void): Promise<Worker> {
  if (!workerPromise) {
    workerPromise = createWorker('eng', 1, {
      workerPath: `${base}tesseract/worker.min.js`,
      corePath: `${base}tesseract-core/`,
      langPath: `${base}tessdata`,
      gzip: false,
      logger: (m: { status: string; progress: number }) => {
        if (m.status === 'recognizing text' && onProgress) onProgress(m.progress)
      },
    }).catch((e) => {
      workerPromise = null
      throw e
    })
  }
  return workerPromise
}

function parseMoney(raw: string): number | null {
  const cleaned = raw.replace(/[^0-9.,]/g, '')
  if (!cleaned) return null
  const lastComma = cleaned.lastIndexOf(',')
  const lastDot = cleaned.lastIndexOf('.')
  const normalised = lastComma > lastDot
    ? cleaned.replace(/\./g, '').replace(',', '.')
    : cleaned.replace(/,/g, '')
  const n = Number(normalised)
  if (!Number.isFinite(n) || n <= 0) return null
  return Math.round(n * 100)
}

const MONEY = /(?:AUD|\$)?\s?(\d{1,3}(?:[ ,]\d{3})*[.,]\d{2}|\d+[.,]\d{2})/g

function moneyValues(line: string): number[] {
  const out: number[] = []
  for (const m of line.match(MONEY) ?? []) {
    const v = parseMoney(m)
    if (v != null) out.push(v)
  }
  return out
}

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
}

function iso(y: number, m: number, d: number): string | null {
  if (y < 100) y += 2000
  if (m < 1 || m > 12 || d < 1 || d > 31) return null
  const dt = new Date(Date.UTC(y, m - 1, d))
  if (dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null
  const tomorrow = Date.now() + 24 * 60 * 60 * 1000
  if (dt.getTime() > tomorrow) return null
  if (dt.getUTCFullYear() < new Date().getUTCFullYear() - 10) return null
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

// The reader reads 0 as O, 1 as l or I, 5 as S and 8 as B often enough that a
// date comes back unreadable. Inside a run of digits and separators, put them
// back before looking for a date. Whole words cannot match, so nothing else is
// touched.
function normaliseDigits(text: string): string {
  return text.replace(/[0-9OoIl|SsBb]{4,}/g, (tok) =>
    tok.replace(/[Oo]/g, '0').replace(/[Il|]/g, '1').replace(/S/g, '5').replace(/B/g, '8'),
  )
}

function findDate(text: string): string | null {
  text = normaliseDigits(text)
  const isoLike = text.match(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/)
  if (isoLike) return iso(Number(isoLike[1]), Number(isoLike[2]), Number(isoLike[3]))

  const dmy = text.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})\b/)
  if (dmy) {
    const a = Number(dmy[1])
    const b = Number(dmy[2])
    // Australian screenshots are day first; read it the other way only when the
    // first number cannot be a day.
    const dayFirst = a > 12 || b <= 12
    return dayFirst ? iso(Number(dmy[3]), b, a) : iso(Number(dmy[3]), a, b)
  }

  const named = text.match(/\b(\d{1,2})\s*(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s*(20\d{2}|\d{2})?\b/i)
  if (named) {
    const year = named[3] ? Number(named[3]) : new Date().getFullYear()
    return iso(year, MONTHS[named[2].toLowerCase()], Number(named[1]))
  }
  return null
}

// Words a bank app puts next to a transfer out. When the screenshot holds more
// than one amount, the one on a line with these words is the transfer.
const TRANSFER_WORDS = /(transfer|transferred|payment|paid|sent|debit|withdraw|outgoing|to |from )/i

export type ProofRead = {
  amount_cents: number | null
  date: string | null
  text: string
  ambiguous: boolean
}

// Amount and date are money figures: a guess is worse than nothing. The amount
// is only offered when one candidate is clearly it - a single amount in the
// picture, or a single amount on a line that talks about a transfer. The date
// comes back only when it reads as a real date. Everything is shown to him to
// confirm before it counts.
export function parseProof(text: string): ProofRead {
  const lines = text.split(/\n+/).map((l) => l.trim()).filter(Boolean)
  const all: number[] = []
  const hinted: number[] = []
  for (const line of lines) {
    const values = moneyValues(line)
    all.push(...values)
    if (TRANSFER_WORDS.test(line)) hinted.push(...values)
  }

  let amount: number | null = null
  let ambiguous = false
  if (hinted.length === 1) amount = hinted[0]
  else if (all.length === 1) amount = all[0]
  else if (hinted.length > 1) ambiguous = true
  else if (all.length > 1) ambiguous = true

  return { amount_cents: amount, date: findDate(text), text, ambiguous }
}

export async function readProof(photo: Blob, onProgress?: (p: number) => void): Promise<ProofRead> {
  const prepared = await prepare(photo)
  const worker = await getWorker(onProgress)
  const { data } = await worker.recognize(prepared)
  return parseProof(data.text ?? '')
}
