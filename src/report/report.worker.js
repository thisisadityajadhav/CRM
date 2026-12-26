import interRegular from '../assets/pdf-fonts/Inter-400.ttf?inline'
import interBold from '../assets/pdf-fonts/Inter-600.ttf?inline'
import jakarta from '../assets/pdf-fonts/Jakarta-700.ttf?inline'
import { buildReport } from './build.js'
import { makePdf } from './pdf.js'

const body = (dataUrl) => dataUrl.slice(dataUrl.indexOf(',') + 1)
const fonts = { 'Inter-400.ttf': body(interRegular), 'Inter-600.ttf': body(interBold), 'Jakarta-700.ttf': body(jakarta) }

self.onmessage = async ({ data }) => {
  try {
    const bytes = await makePdf(buildReport(data.input), fonts)
    self.postMessage({ id: data.id, bytes }, [bytes.buffer])
  } catch (e) {
    self.postMessage({ id: data.id, error: String(e?.message ?? e) })
  }
}
