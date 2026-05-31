import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Analysis, Issue, api } from '../api'
import Navbar from '../components/Navbar'

const SEVERITY_STYLES: Record<Issue['severity'], string> = {
  high: 'bg-red-900 text-red-300 border-red-700',
  medium: 'bg-yellow-900 text-yellow-300 border-yellow-700',
  low: 'bg-green-900 text-green-300 border-green-700',
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)

  function copy() {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    })
  }

  return (
    <button
      onClick={copy}
      className="text-xs text-gray-400 hover:text-white transition-colors px-2 py-1 rounded border border-gray-600 hover:border-gray-400"
    >
      {copied ? 'Copied!' : 'Copy'}
    </button>
  )
}

export default function Report() {
  const { id } = useParams<{ id: string }>()
  const [analysis, setAnalysis] = useState<Analysis | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!id) return
    api
      .getAnalysis(id)
      .then(setAnalysis)
      .catch(err => setError(err instanceof Error ? err.message : 'Failed to load report'))
  }, [id])

  if (error) {
    return (
      <div className="min-h-screen bg-gray-950">
        <Navbar />
        <main className="max-w-3xl mx-auto px-6 py-10">
          <p className="text-red-400">{error}</p>
          <Link to="/" className="text-blue-400 hover:underline text-sm mt-4 block">
            ← Back to Dashboard
          </Link>
        </main>
      </div>
    )
  }

  if (!analysis) {
    return (
      <div className="min-h-screen bg-gray-950">
        <Navbar />
        <main className="max-w-3xl mx-auto px-6 py-10">
          <p className="text-gray-400 animate-pulse">Loading report...</p>
        </main>
      </div>
    )
  }

  const result = analysis.analysis_result

  return (
    <div className="min-h-screen bg-gray-950">
      <Navbar />
      <main className="max-w-3xl mx-auto px-6 py-10 space-y-8">
        <div>
          <Link to="/history" className="text-blue-400 hover:underline text-sm">
            ← History
          </Link>
          <h1 className="text-3xl font-bold text-white mt-3 mb-1">Analysis Report</h1>
          <p className="text-gray-400 text-sm">
            {analysis.resource_group} &middot;{' '}
            {new Date(analysis.created_at).toLocaleString()}
          </p>
        </div>

        <div className="grid grid-cols-3 gap-4">
          <div className="bg-gray-900 border border-gray-700 rounded-xl p-4">
            <p className="text-gray-400 text-xs mb-1">Resources scanned</p>
            <p className="text-2xl font-bold text-white">{analysis.resources_scanned ?? '—'}</p>
          </div>
          <div className="bg-gray-900 border border-gray-700 rounded-xl p-4">
            <p className="text-gray-400 text-xs mb-1">Issues found</p>
            <p className="text-2xl font-bold text-white">{analysis.issues_found}</p>
          </div>
          <div className="bg-gray-900 border border-gray-700 rounded-xl p-4">
            <p className="text-gray-400 text-xs mb-1">Est. savings</p>
            <p className="text-2xl font-bold text-green-400">{analysis.estimated_savings}</p>
          </div>
        </div>

        {result?.summary && (
          <div className="bg-gray-900 border border-gray-700 rounded-xl p-6">
            <h2 className="text-lg font-semibold text-white mb-3">Summary</h2>
            <p className="text-gray-300 leading-relaxed">{result.summary}</p>
          </div>
        )}

        {result?.issues && result.issues.length > 0 && (
          <div>
            <h2 className="text-lg font-semibold text-white mb-4">Issues</h2>
            <div className="space-y-4">
              {result.issues.map((issue, i) => (
                <div
                  key={i}
                  className="bg-gray-900 border border-gray-700 rounded-xl p-5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-white font-medium truncate">{issue.resource_name}</h3>
                      {issue.resource_type && (
                        <p className="text-gray-500 text-xs mt-0.5 capitalize">{issue.resource_type}</p>
                      )}
                    </div>
                    <span
                      className={`shrink-0 text-xs font-medium px-2 py-0.5 rounded border uppercase tracking-wide ${SEVERITY_STYLES[issue.severity] ?? SEVERITY_STYLES.low}`}
                    >
                      {issue.severity}
                    </span>
                  </div>
                  <p className="text-gray-300 text-sm leading-relaxed">{issue.description}</p>
                  {issue.estimated_savings_usd > 0 && (
                    <p className="text-green-400 text-sm font-medium">
                      Est. savings: ${issue.estimated_savings_usd.toFixed(2)}/mo
                    </p>
                  )}
                  {issue.fix_command && (
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-xs text-gray-500">Fix command</span>
                        <CopyButton text={issue.fix_command} />
                      </div>
                      <pre className="bg-gray-950 border border-gray-700 rounded-lg px-4 py-3 text-sm text-blue-300 overflow-x-auto">
                        {issue.fix_command}
                      </pre>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {(!result?.issues || result.issues.length === 0) && (
          <div className="bg-gray-900 border border-gray-700 rounded-xl p-6 text-center">
            <p className="text-gray-400">No issues found — your resources look healthy!</p>
          </div>
        )}
      </main>
    </div>
  )
}
