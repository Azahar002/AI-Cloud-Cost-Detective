import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Analysis, api } from '../api'
import Navbar from '../components/Navbar'

export default function History() {
  const [analyses, setAnalyses] = useState<Analysis[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    api
      .getHistory()
      .then(r => setAnalyses(r.analyses))
      .catch(err => setError(err instanceof Error ? err.message : 'Failed to load history'))
      .finally(() => setLoading(false))
  }, [])

  return (
    <div className="min-h-screen bg-gray-950">
      <Navbar />
      <main className="max-w-3xl mx-auto px-6 py-10">
        <h1 className="text-3xl font-bold text-white mb-2">History</h1>
        <p className="text-gray-400 mb-8">Past analyses for your resource groups.</p>

        {loading && <p className="text-gray-400 animate-pulse">Loading...</p>}
        {error && <p className="text-red-400">{error}</p>}

        {!loading && !error && analyses.length === 0 && (
          <div className="bg-gray-900 border border-gray-700 rounded-xl p-8 text-center">
            <p className="text-gray-400 mb-4">No analyses yet.</p>
            <Link to="/" className="text-blue-400 hover:underline text-sm">
              Run your first analysis →
            </Link>
          </div>
        )}

        {analyses.length > 0 && (
          <div className="space-y-3">
            {analyses.map(a => (
              <Link
                key={a.id}
                to={`/report/${a.id}`}
                className="block bg-gray-900 border border-gray-700 hover:border-gray-500 rounded-xl p-5 transition-colors"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-white font-medium truncate">{a.resource_group}</p>
                    <p className="text-gray-400 text-sm mt-0.5">
                      {new Date(a.created_at).toLocaleString()}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-green-400 font-medium">{a.estimated_savings}</p>
                    <p className="text-gray-400 text-sm">
                      {a.issues_found} {a.issues_found === 1 ? 'issue' : 'issues'}
                    </p>
                  </div>
                </div>
                <div className="mt-3 flex items-center gap-3">
                  <span
                    className={`text-xs px-2 py-0.5 rounded border ${
                      a.status === 'complete'
                        ? 'bg-green-900 text-green-300 border-green-700'
                        : a.status === 'error'
                          ? 'bg-red-900 text-red-300 border-red-700'
                          : 'bg-gray-800 text-gray-400 border-gray-600'
                    }`}
                  >
                    {a.status}
                  </span>
                  {a.resources_scanned != null && (
                    <span className="text-gray-500 text-xs">
                      {a.resources_scanned} resources scanned
                    </span>
                  )}
                </div>
              </Link>
            ))}
          </div>
        )}
      </main>
    </div>
  )
}
