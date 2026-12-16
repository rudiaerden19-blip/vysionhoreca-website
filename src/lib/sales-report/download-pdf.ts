/** PDF uit DOM van het reeds geladen rapport (geen server-roundtrip). */

function restoreStack(restores: Array<() => void>) {
  for (let i = restores.length - 1; i >= 0; i -= 1) restores[i]()
}

/** html2canvas pakt geen opacity-0 / off-screen wrappers — kort zichtbaar tijdens export. */
function revealForHtml2Canvas(element: HTMLElement): () => void {
  const restores: Array<() => void> = []
  let node: HTMLElement | null = element
  while (node) {
    const snap = {
      position: node.style.position,
      left: node.style.left,
      top: node.style.top,
      opacity: node.style.opacity,
      visibility: node.style.visibility,
      zIndex: node.style.zIndex,
      pointerEvents: node.style.pointerEvents,
      transform: node.style.transform,
    }
    restores.push(() => {
      node!.style.position = snap.position
      node!.style.left = snap.left
      node!.style.top = snap.top
      node!.style.opacity = snap.opacity
      node!.style.visibility = snap.visibility
      node!.style.zIndex = snap.zIndex
      node!.style.pointerEvents = snap.pointerEvents
      node!.style.transform = snap.transform
    })
    node.style.position = 'fixed'
    node.style.left = '0'
    node.style.top = '0'
    node.style.opacity = '1'
    node.style.visibility = 'visible'
    node.style.zIndex = '2147483646'
    node.style.pointerEvents = 'none'
    node.style.transform = 'none'
    node = node.parentElement
  }
  return () => restoreStack(restores)
}

function unhideOnClone(_doc: Document, clonedElement: HTMLElement) {
  let node: HTMLElement | null = clonedElement
  while (node) {
    node.style.opacity = '1'
    node.style.visibility = 'visible'
    node.style.position = 'static'
    node.style.left = 'auto'
    node.style.top = 'auto'
    node.style.zIndex = 'auto'
    node.style.transform = 'none'
    node = node.parentElement
  }
}

export async function downloadSalesReportPdfFromElement(
  element: HTMLElement,
  filename: string,
): Promise<void> {
  const html2pdf = (await import('html2pdf.js')).default
  const restore = revealForHtml2Canvas(element)
  await new Promise<void>((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
  })

  try {
    const w = Math.max(element.scrollWidth, element.offsetWidth, 1)
    const h = Math.max(element.scrollHeight, element.offsetHeight, 1)

    await html2pdf()
      .set({
        margin: [8, 8, 8, 8] as [number, number, number, number],
        filename,
        image: { type: 'jpeg' as const, quality: 0.92 },
        html2canvas: {
          scale: 1.15,
          useCORS: true,
          letterRendering: true,
          backgroundColor: '#ffffff',
          width: w,
          height: h,
          scrollX: 0,
          scrollY: 0,
          onclone: (doc: Document, cloned: Element) => {
            if (cloned instanceof HTMLElement) unhideOnClone(doc, cloned)
          },
        },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'landscape' as const },
      })
      .from(element)
      .save()
  } finally {
    restore()
  }
}

export function salesReportPdfFilename(from: string, to: string): string {
  const period = from === to ? from : `${from}-${to}`
  return `vysion-verkooprapport-${period}.pdf`
}