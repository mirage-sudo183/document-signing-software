import { getServerSession } from 'next-auth'
import { redirect } from 'next/navigation'
import Link from 'next/link'

export default async function Home() {
  const session = await getServerSession()

  // Redirect authenticated users to dashboard
  if (session?.user) {
    redirect('/dashboard')
  }

  return (
    <div className="min-h-screen bg-zinc-50">
      {/* Header */}
      <header className="bg-white border-b border-zinc-200">
        <div className="max-w-6xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <svg className="w-8 h-8 text-zinc-900" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            <span className="text-xl font-bold text-zinc-900">DocSign</span>
          </div>
          <Link
            href="/api/auth/signin"
            className="px-4 py-2 bg-zinc-900 text-white rounded-lg font-medium hover:bg-zinc-800 transition-colors"
          >
            Sign In
          </Link>
        </div>
      </header>

      {/* Hero Section */}
      <main>
        <section className="max-w-6xl mx-auto px-4 py-24 text-center">
          <h1 className="text-5xl font-bold text-zinc-900 mb-6">
            Secure Document Signing
            <br />
            <span className="text-zinc-500">Made Simple</span>
          </h1>
          <p className="text-xl text-zinc-600 mb-8 max-w-2xl mx-auto">
            Sign and send documents with end-to-end encryption. Your documents are protected
            with zero-knowledge encryption - we never see your content.
          </p>
          <div className="flex gap-4 justify-center">
            <Link
              href="/api/auth/signin"
              className="px-8 py-3 bg-zinc-900 text-white rounded-lg font-medium text-lg hover:bg-zinc-800 transition-colors"
            >
              Get Started Free
            </Link>
            <a
              href="#features"
              className="px-8 py-3 border border-zinc-300 text-zinc-700 rounded-lg font-medium text-lg hover:bg-zinc-50 transition-colors"
            >
              Learn More
            </a>
          </div>
        </section>

        {/* Features Section */}
        <section id="features" className="bg-white py-24 border-t border-zinc-200">
          <div className="max-w-6xl mx-auto px-4">
            <h2 className="text-3xl font-bold text-zinc-900 text-center mb-12">
              Why Choose DocSign?
            </h2>

            <div className="grid md:grid-cols-3 gap-8">
              {/* Feature 1 */}
              <div className="text-center p-6">
                <div className="w-16 h-16 bg-blue-100 rounded-2xl flex items-center justify-center mx-auto mb-4">
                  <svg className="w-8 h-8 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                  </svg>
                </div>
                <h3 className="text-xl font-semibold text-zinc-900 mb-2">
                  End-to-End Encryption
                </h3>
                <p className="text-zinc-600">
                  Your documents are encrypted before leaving your browser. The encryption key
                  is shared only with your signer through a secure link.
                </p>
              </div>

              {/* Feature 2 */}
              <div className="text-center p-6">
                <div className="w-16 h-16 bg-green-100 rounded-2xl flex items-center justify-center mx-auto mb-4">
                  <svg className="w-8 h-8 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                </div>
                <h3 className="text-xl font-semibold text-zinc-900 mb-2">
                  Legally Binding
                </h3>
                <p className="text-zinc-600">
                  Electronic signatures created with DocSign are legally binding and comply
                  with eSignature laws worldwide.
                </p>
              </div>

              {/* Feature 3 */}
              <div className="text-center p-6">
                <div className="w-16 h-16 bg-purple-100 rounded-2xl flex items-center justify-center mx-auto mb-4">
                  <svg className="w-8 h-8 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                  </svg>
                </div>
                <h3 className="text-xl font-semibold text-zinc-900 mb-2">
                  Fast & Simple
                </h3>
                <p className="text-zinc-600">
                  Upload your document, place signature fields, and send. Your signer can
                  complete the process in minutes.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* How It Works Section */}
        <section className="py-24">
          <div className="max-w-6xl mx-auto px-4">
            <h2 className="text-3xl font-bold text-zinc-900 text-center mb-12">
              How It Works
            </h2>

            <div className="grid md:grid-cols-4 gap-6">
              {[
                {
                  step: '1',
                  title: 'Upload',
                  description: 'Upload your PDF document',
                  icon: 'M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12',
                },
                {
                  step: '2',
                  title: 'Place Fields',
                  description: 'Add signature and text fields',
                  icon: 'M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z',
                },
                {
                  step: '3',
                  title: 'Send',
                  description: 'Enter signer email and send',
                  icon: 'M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z',
                },
                {
                  step: '4',
                  title: 'Done',
                  description: 'Get notified when signed',
                  icon: 'M5 13l4 4L19 7',
                },
              ].map((item) => (
                <div key={item.step} className="text-center">
                  <div className="w-12 h-12 bg-zinc-900 text-white rounded-full flex items-center justify-center mx-auto mb-4 text-lg font-bold">
                    {item.step}
                  </div>
                  <h3 className="text-lg font-semibold text-zinc-900 mb-2">{item.title}</h3>
                  <p className="text-zinc-600 text-sm">{item.description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Security Section */}
        <section className="bg-zinc-900 text-white py-24">
          <div className="max-w-6xl mx-auto px-4">
            <div className="grid md:grid-cols-2 gap-12 items-center">
              <div>
                <h2 className="text-3xl font-bold mb-6">
                  Your Security is Our Priority
                </h2>
                <ul className="space-y-4">
                  <li className="flex items-start gap-3">
                    <svg className="w-6 h-6 text-green-400 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                    <span>AES-256 encryption for all documents</span>
                  </li>
                  <li className="flex items-start gap-3">
                    <svg className="w-6 h-6 text-green-400 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                    <span>Zero-knowledge architecture - we cannot read your documents</span>
                  </li>
                  <li className="flex items-start gap-3">
                    <svg className="w-6 h-6 text-green-400 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                    <span>Peer-to-peer document transfer when possible</span>
                  </li>
                  <li className="flex items-start gap-3">
                    <svg className="w-6 h-6 text-green-400 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                    <span>Complete audit trail for every document</span>
                  </li>
                </ul>
              </div>
              <div className="hidden md:block">
                <div className="bg-zinc-800 rounded-2xl p-8 border border-zinc-700">
                  <div className="flex items-center gap-3 mb-6">
                    <div className="w-3 h-3 rounded-full bg-red-500"></div>
                    <div className="w-3 h-3 rounded-full bg-yellow-500"></div>
                    <div className="w-3 h-3 rounded-full bg-green-500"></div>
                  </div>
                  <pre className="text-green-400 text-sm font-mono">
{`// Encryption happens in your browser
const key = await crypto.generateKey();
const encrypted = await crypto.encrypt(
  key,
  documentBytes
);

// Key is shared via URL fragment
// Never sent to our servers
const signUrl = \`/sign/\${id}#\${key}\`;`}
                  </pre>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* CTA Section */}
        <section className="py-24">
          <div className="max-w-3xl mx-auto px-4 text-center">
            <h2 className="text-3xl font-bold text-zinc-900 mb-4">
              Ready to Get Started?
            </h2>
            <p className="text-xl text-zinc-600 mb-8">
              Join thousands of users who trust DocSign for their document signing needs.
            </p>
            <Link
              href="/api/auth/signin"
              className="inline-block px-8 py-3 bg-zinc-900 text-white rounded-lg font-medium text-lg hover:bg-zinc-800 transition-colors"
            >
              Start Signing for Free
            </Link>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="bg-white border-t border-zinc-200 py-8">
        <div className="max-w-6xl mx-auto px-4 text-center text-zinc-500 text-sm">
          <p>DocSign - Secure Document Signing with End-to-End Encryption</p>
        </div>
      </footer>
    </div>
  )
}
