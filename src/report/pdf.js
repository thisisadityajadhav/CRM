import * as pdfmakeNS from 'pdfmake/build/pdfmake.js'

const pdfMake = pdfmakeNS.default ?? pdfmakeNS
let ready = false
/** @param fonts { name: base64 } */
export async function makePdf(doc, fonts) {
  if (!ready) {
    pdfMake.addVirtualFileSystem(fonts)
    pdfMake.addFonts({
      Inter: { normal: 'Inter-400.ttf', bold: 'Inter-600.ttf', italics: 'Inter-400.ttf', bolditalics: 'Inter-600.ttf' },
      Jakarta: { normal: 'Jakarta-700.ttf', bold: 'Jakarta-700.ttf', italics: 'Jakarta-700.ttf', bolditalics: 'Jakarta-700.ttf' }
    })
    ready = true
  }
  const out = pdfMake.createPdf(doc)
  return new Uint8Array(await out.getBuffer())
}
