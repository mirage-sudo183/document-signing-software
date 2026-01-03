import nodemailer from 'nodemailer'
import { getSigningRequestTemplate, getCompletionNotificationTemplate } from './email-templates'

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: parseInt(process.env.SMTP_PORT || '587'),
  secure: process.env.SMTP_SECURE === 'true',
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
})

const FROM_ADDRESS = process.env.SMTP_FROM || 'noreply@documentsigning.app'

export async function sendSigningRequest(params: {
  to: string
  signerName: string
  senderName: string
  documentName: string
  signUrl: string
}): Promise<void> {
  const { to, signerName, senderName, documentName, signUrl } = params

  const { subject, html, text } = getSigningRequestTemplate({
    signerName,
    senderName,
    documentName,
    signUrl,
  })

  await transporter.sendMail({
    from: FROM_ADDRESS,
    to,
    subject,
    html,
    text,
  })
}

export async function sendCompletionNotification(params: {
  to: string
  documentName: string
  signerName: string
}): Promise<void> {
  const { to, documentName, signerName } = params

  const { subject, html, text } = getCompletionNotificationTemplate({
    documentName,
    signerName,
  })

  await transporter.sendMail({
    from: FROM_ADDRESS,
    to,
    subject,
    html,
    text,
  })
}

// Verify the SMTP connection
export async function verifyEmailConnection(): Promise<boolean> {
  try {
    await transporter.verify()
    return true
  } catch (error) {
    console.error('Email connection verification failed:', error)
    return false
  }
}
