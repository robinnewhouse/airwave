import {createHash} from 'node:crypto'
import {readFile,writeFile} from 'node:fs/promises'

const path = new URL('../public/hand_landmarker.task', import.meta.url)
const url = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'
const digest = 'fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1'
const valid = bytes => createHash('sha256').update(bytes).digest('hex') === digest
const data = await readFile(path).catch(err => {
  if (err.code !== 'ENOENT') throw err
})
if (!data || !valid(data)) {
  console.log('Downloading the MediaPipe hand model from Google…')
  const response = await fetch(url, {signal: AbortSignal.timeout(90000)})
  if (!response.ok) throw new Error('Model download failed with HTTP ' + response.status)
  const model = Buffer.from(await response.arrayBuffer())
  if (!valid(model)) throw new Error('Unexpected model checksum. The download was discarded.')
  await writeFile(path,model)
}
console.log('Hand model ready.')
