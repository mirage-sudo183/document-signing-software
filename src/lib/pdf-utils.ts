import { PDFDocument, rgb, StandardFonts } from 'pdf-lib'

/**
 * Adds a signature image to a PDF at the specified position
 */
export async function addSignatureToPdf(
  pdfBytes: ArrayBuffer,
  signatureDataUrl: string,
  x: number,
  y: number,
  width: number,
  height: number,
  pageIndex: number
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.load(pdfBytes)
  const pages = pdfDoc.getPages()

  if (pageIndex < 0 || pageIndex >= pages.length) {
    throw new Error(`Invalid page index: ${pageIndex}. PDF has ${pages.length} pages.`)
  }

  const page = pages[pageIndex]

  // Extract base64 data from data URL
  const base64Data = signatureDataUrl.split(',')[1]
  const imageBytes = Uint8Array.from(atob(base64Data), c => c.charCodeAt(0))

  // Determine image type and embed accordingly
  let image
  if (signatureDataUrl.includes('image/png')) {
    image = await pdfDoc.embedPng(imageBytes)
  } else if (signatureDataUrl.includes('image/jpeg') || signatureDataUrl.includes('image/jpg')) {
    image = await pdfDoc.embedJpg(imageBytes)
  } else {
    // Default to PNG
    image = await pdfDoc.embedPng(imageBytes)
  }

  // PDF coordinates start from bottom-left, so we need to flip y
  const pageHeight = page.getHeight()
  const pdfY = pageHeight - y - height

  page.drawImage(image, {
    x,
    y: pdfY,
    width,
    height,
  })

  return pdfDoc.save()
}

/**
 * Adds text (e.g., name) to a PDF at the specified position
 */
export async function addTextToPdf(
  pdfBytes: ArrayBuffer,
  text: string,
  x: number,
  y: number,
  pageIndex: number,
  fontSize: number = 12
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.load(pdfBytes)
  const pages = pdfDoc.getPages()

  if (pageIndex < 0 || pageIndex >= pages.length) {
    throw new Error(`Invalid page index: ${pageIndex}. PDF has ${pages.length} pages.`)
  }

  const page = pages[pageIndex]
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica)

  // PDF coordinates start from bottom-left, so we need to flip y
  const pageHeight = page.getHeight()
  const pdfY = pageHeight - y - fontSize

  page.drawText(text, {
    x,
    y: pdfY,
    size: fontSize,
    font,
    color: rgb(0, 0, 0),
  })

  return pdfDoc.save()
}

/**
 * Adds an audit trail page to the end of the PDF
 */
export async function addAuditTrailPage(
  pdfBytes: ArrayBuffer,
  auditData: {
    documentName: string
    documentHash: string
    createdAt: string
    senderName: string
    senderEmail: string
    signerName: string
    signerEmail: string
    signedAt: string
    events: Array<{
      action: string
      actor: string
      timestamp: string
      ip?: string
    }>
  }
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.load(pdfBytes)

  // Add a new page at the end
  const page = pdfDoc.addPage([612, 792]) // US Letter size
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica)
  const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold)

  const pageWidth = page.getWidth()
  const margin = 50
  let currentY = 742 // Start near top

  // Title
  page.drawText('Document Audit Trail', {
    x: margin,
    y: currentY,
    size: 20,
    font: boldFont,
    color: rgb(0, 0, 0),
  })
  currentY -= 40

  // Horizontal line
  page.drawLine({
    start: { x: margin, y: currentY },
    end: { x: pageWidth - margin, y: currentY },
    thickness: 1,
    color: rgb(0.7, 0.7, 0.7),
  })
  currentY -= 30

  // Document Information Section
  page.drawText('Document Information', {
    x: margin,
    y: currentY,
    size: 14,
    font: boldFont,
    color: rgb(0.2, 0.2, 0.2),
  })
  currentY -= 25

  const drawLabelValue = (label: string, value: string) => {
    page.drawText(`${label}:`, {
      x: margin,
      y: currentY,
      size: 10,
      font: boldFont,
      color: rgb(0.3, 0.3, 0.3),
    })
    page.drawText(value, {
      x: margin + 120,
      y: currentY,
      size: 10,
      font,
      color: rgb(0, 0, 0),
    })
    currentY -= 18
  }

  drawLabelValue('Document Name', auditData.documentName)
  drawLabelValue('Document Hash', auditData.documentHash.substring(0, 40) + '...')
  drawLabelValue('Created At', auditData.createdAt)

  currentY -= 20

  // Sender Information
  page.drawText('Sender Information', {
    x: margin,
    y: currentY,
    size: 14,
    font: boldFont,
    color: rgb(0.2, 0.2, 0.2),
  })
  currentY -= 25

  drawLabelValue('Name', auditData.senderName)
  drawLabelValue('Email', auditData.senderEmail)

  currentY -= 20

  // Signer Information
  page.drawText('Signer Information', {
    x: margin,
    y: currentY,
    size: 14,
    font: boldFont,
    color: rgb(0.2, 0.2, 0.2),
  })
  currentY -= 25

  drawLabelValue('Name', auditData.signerName)
  drawLabelValue('Email', auditData.signerEmail)
  drawLabelValue('Signed At', auditData.signedAt)

  currentY -= 30

  // Event Timeline
  page.drawText('Event Timeline', {
    x: margin,
    y: currentY,
    size: 14,
    font: boldFont,
    color: rgb(0.2, 0.2, 0.2),
  })
  currentY -= 25

  // Table header
  page.drawRectangle({
    x: margin,
    y: currentY - 5,
    width: pageWidth - 2 * margin,
    height: 20,
    color: rgb(0.95, 0.95, 0.95),
  })

  page.drawText('Timestamp', {
    x: margin + 5,
    y: currentY,
    size: 9,
    font: boldFont,
    color: rgb(0.3, 0.3, 0.3),
  })
  page.drawText('Action', {
    x: margin + 150,
    y: currentY,
    size: 9,
    font: boldFont,
    color: rgb(0.3, 0.3, 0.3),
  })
  page.drawText('Actor', {
    x: margin + 300,
    y: currentY,
    size: 9,
    font: boldFont,
    color: rgb(0.3, 0.3, 0.3),
  })
  page.drawText('IP Address', {
    x: margin + 420,
    y: currentY,
    size: 9,
    font: boldFont,
    color: rgb(0.3, 0.3, 0.3),
  })
  currentY -= 25

  // Event rows
  for (const event of auditData.events) {
    if (currentY < 50) break // Don't go below margin

    page.drawText(event.timestamp, {
      x: margin + 5,
      y: currentY,
      size: 8,
      font,
      color: rgb(0, 0, 0),
    })
    page.drawText(event.action, {
      x: margin + 150,
      y: currentY,
      size: 8,
      font,
      color: rgb(0, 0, 0),
    })
    page.drawText(event.actor, {
      x: margin + 300,
      y: currentY,
      size: 8,
      font,
      color: rgb(0, 0, 0),
    })
    page.drawText(event.ip || 'N/A', {
      x: margin + 420,
      y: currentY,
      size: 8,
      font,
      color: rgb(0.5, 0.5, 0.5),
    })
    currentY -= 18
  }

  // Footer
  page.drawText('This audit trail was automatically generated and is an integral part of this document.', {
    x: margin,
    y: 30,
    size: 8,
    font,
    color: rgb(0.5, 0.5, 0.5),
  })

  return pdfDoc.save()
}

/**
 * Gets the total number of pages in a PDF
 */
export async function getPdfPageCount(pdfBytes: ArrayBuffer): Promise<number> {
  const pdfDoc = await PDFDocument.load(pdfBytes)
  return pdfDoc.getPageCount()
}

/**
 * Applies all fields (signatures and text) to a PDF
 */
export async function applyFieldsToPdf(
  pdfBytes: ArrayBuffer,
  fields: Array<{
    type: 'name' | 'signature'
    x: number
    y: number
    width: number
    height: number
    page: number
    value: string // For name: the text, for signature: the data URL
  }>
): Promise<Uint8Array> {
  let currentPdfBytes: ArrayBuffer = pdfBytes

  for (const field of fields) {
    let result: Uint8Array
    if (field.type === 'signature') {
      result = await addSignatureToPdf(
        currentPdfBytes,
        field.value,
        field.x,
        field.y,
        field.width,
        field.height,
        field.page
      )
    } else if (field.type === 'name') {
      result = await addTextToPdf(
        currentPdfBytes,
        field.value,
        field.x,
        field.y,
        field.page,
        12
      )
    } else {
      continue
    }
    // Convert Uint8Array back to ArrayBuffer for next iteration
    currentPdfBytes = result.buffer.slice(result.byteOffset, result.byteOffset + result.byteLength) as ArrayBuffer
  }

  return new Uint8Array(currentPdfBytes)
}
