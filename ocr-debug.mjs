import { createWorker } from 'tesseract.js'
const w = await createWorker('eng', 1, {
  langPath: '/workspace/stash-app/public/tessdata',
  gzip: false,
  cachePath: '/tmp',
})
const { data } = await w.recognize('/workspace/proof-dmy.png')
console.log('--- TEXT ---')
console.log(JSON.stringify(data.text))
await w.terminate()
