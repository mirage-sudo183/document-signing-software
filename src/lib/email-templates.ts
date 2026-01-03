export function getSigningRequestTemplate(params: {
  signerName: string
  senderName: string
  documentName: string
  signUrl: string
}): { subject: string; html: string; text: string } {
  const { signerName, senderName, documentName, signUrl } = params

  const subject = `${senderName} has requested your signature on "${documentName}"`

  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Signature Request</title>
</head>
<body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background-color: #f4f4f5;">
  <table role="presentation" style="width: 100%; border-collapse: collapse;">
    <tr>
      <td style="padding: 40px 20px;">
        <table role="presentation" style="max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);">
          <!-- Header -->
          <tr>
            <td style="padding: 32px 40px; background-color: #18181b; text-align: center;">
              <h1 style="margin: 0; color: #ffffff; font-size: 24px; font-weight: 600;">Document Signing</h1>
            </td>
          </tr>

          <!-- Content -->
          <tr>
            <td style="padding: 40px;">
              <p style="margin: 0 0 24px; color: #3f3f46; font-size: 16px; line-height: 1.6;">
                Hello ${signerName},
              </p>

              <p style="margin: 0 0 24px; color: #3f3f46; font-size: 16px; line-height: 1.6;">
                <strong>${senderName}</strong> has requested your signature on the following document:
              </p>

              <div style="margin: 0 0 32px; padding: 20px; background-color: #f4f4f5; border-radius: 6px;">
                <p style="margin: 0; color: #18181b; font-size: 18px; font-weight: 600;">
                  ${documentName}
                </p>
              </div>

              <p style="margin: 0 0 32px; color: #3f3f46; font-size: 16px; line-height: 1.6;">
                Please click the button below to review and sign the document. The document will be encrypted end-to-end for your security.
              </p>

              <table role="presentation" style="width: 100%;">
                <tr>
                  <td style="text-align: center;">
                    <a href="${signUrl}" style="display: inline-block; padding: 14px 32px; background-color: #18181b; color: #ffffff; text-decoration: none; font-size: 16px; font-weight: 500; border-radius: 6px;">
                      Review &amp; Sign Document
                    </a>
                  </td>
                </tr>
              </table>

              <p style="margin: 32px 0 0; color: #71717a; font-size: 14px; line-height: 1.6;">
                If you have any questions about this request, please contact ${senderName} directly.
              </p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding: 24px 40px; background-color: #fafafa; border-top: 1px solid #e4e4e7;">
              <p style="margin: 0; color: #a1a1aa; font-size: 12px; text-align: center; line-height: 1.6;">
                This is an automated message from Document Signing Software.<br>
                Your document is protected with end-to-end encryption.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
`

  const text = `
Hello ${signerName},

${senderName} has requested your signature on the following document:

${documentName}

Please click the link below to review and sign the document:
${signUrl}

If you have any questions about this request, please contact ${senderName} directly.

---
This is an automated message from Document Signing Software.
Your document is protected with end-to-end encryption.
`

  return { subject, html, text }
}

export function getCompletionNotificationTemplate(params: {
  documentName: string
  signerName: string
}): { subject: string; html: string; text: string } {
  const { documentName, signerName } = params

  const subject = `"${documentName}" has been signed by ${signerName}`

  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Document Signed</title>
</head>
<body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background-color: #f4f4f5;">
  <table role="presentation" style="width: 100%; border-collapse: collapse;">
    <tr>
      <td style="padding: 40px 20px;">
        <table role="presentation" style="max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);">
          <!-- Header -->
          <tr>
            <td style="padding: 32px 40px; background-color: #16a34a; text-align: center;">
              <h1 style="margin: 0; color: #ffffff; font-size: 24px; font-weight: 600;">Document Signed</h1>
            </td>
          </tr>

          <!-- Content -->
          <tr>
            <td style="padding: 40px;">
              <div style="text-align: center; margin-bottom: 32px;">
                <div style="display: inline-block; width: 64px; height: 64px; background-color: #dcfce7; border-radius: 50%; line-height: 64px;">
                  <span style="font-size: 32px;">&#10003;</span>
                </div>
              </div>

              <p style="margin: 0 0 24px; color: #3f3f46; font-size: 16px; line-height: 1.6; text-align: center;">
                Great news! Your document has been signed.
              </p>

              <div style="margin: 0 0 24px; padding: 20px; background-color: #f4f4f5; border-radius: 6px;">
                <table role="presentation" style="width: 100%;">
                  <tr>
                    <td style="padding: 8px 0;">
                      <span style="color: #71717a; font-size: 14px;">Document:</span>
                    </td>
                    <td style="padding: 8px 0; text-align: right;">
                      <span style="color: #18181b; font-size: 14px; font-weight: 500;">${documentName}</span>
                    </td>
                  </tr>
                  <tr>
                    <td style="padding: 8px 0;">
                      <span style="color: #71717a; font-size: 14px;">Signed by:</span>
                    </td>
                    <td style="padding: 8px 0; text-align: right;">
                      <span style="color: #18181b; font-size: 14px; font-weight: 500;">${signerName}</span>
                    </td>
                  </tr>
                </table>
              </div>

              <p style="margin: 0; color: #3f3f46; font-size: 16px; line-height: 1.6; text-align: center;">
                You can view and download the signed document from your dashboard.
              </p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding: 24px 40px; background-color: #fafafa; border-top: 1px solid #e4e4e7;">
              <p style="margin: 0; color: #a1a1aa; font-size: 12px; text-align: center; line-height: 1.6;">
                This is an automated message from Document Signing Software.<br>
                Your document is protected with end-to-end encryption.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
`

  const text = `
Great news! Your document has been signed.

Document: ${documentName}
Signed by: ${signerName}

You can view and download the signed document from your dashboard.

---
This is an automated message from Document Signing Software.
Your document is protected with end-to-end encryption.
`

  return { subject, html, text }
}
