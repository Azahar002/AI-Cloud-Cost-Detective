import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api'
import Navbar from '../components/Navbar'
import ProgressTracker from '../components/ProgressTracker'

export default function Dashboard() {
  const navigate = useNavigate()
  const [groups, setGroups] = useState<string[]>([])
  const [groupsError, setGroupsError] = useState('')
  const [selected, setSelected] = useState('')
  const [starting, setStarting] = useState(false)
  const [running, setRunning] = useState(false)
  const [messages, setMessages] = useState<string[]>([])
  const wsRef = useRef<WebSocket | null>(null)

  useEffect(() => {
    api
      .getResourceGroups()
      .then(r => setGroups(r.resource_groups))
      .catch(err => setGroupsError(err instanceof Error ? err.message : 'Failed to load resource groups'))
    return () => wsRef.current?.close()
  }, [])

  async function runAnalysis() {
    if (!selected || running || starting) return
    setMessages([])
    setStarting(true)

    try {
      const { analysis_id } = await api.startAnalysis(selected)
      setStarting(false)
      setRunning(true)

      const proto = window.location.protocol === 'https:' ? 'wss' : 'ws'
      const ws = new WebSocket(`${proto}://${window.location.host}/ws/progress/${analysis_id}`)
      wsRef.current = ws

      ws.onmessage = e => {
        const msg: string = e.data as string
        if (msg === 'ping') return

        if (msg.startsWith('Analysis complete:')) {
          setMessages(prev => [...prev, 'Analysis complete!'])
          setRunning(false)
          ws.close()
          navigate(`/report/${analysis_id}`)
        } else if (msg.startsWith('Analysis error:')) {
          setMessages(prev => [...prev, `Error: ${msg.replace('Analysis error:', '').trim()}`])
          setRunning(false)
          ws.close()
        } else {
          setMessages(prev => [...prev, msg])
        }
      }

      ws.onerror = () => {
        setMessages(prev => [...prev, 'WebSocket connection error'])
        setRunning(false)
      }
    } catch (err: unknown) {
      setMessages([`Error: ${err instanceof Error ? err.message : 'Failed to start analysis'}`])
      setStarting(false)
      setRunning(false)
    }
  }

  return (
    <div className="min-h-screen bg-gray-950">
      <Navbar />
      <main className="max-w-3xl mx-auto px-6 py-10">
        <h1 className="text-3xl font-bold text-white mb-2">Dashboard</h1>
        <p className="text-gray-400 mb-8">Analyze Azure resource costs with AI.</p>

        <div className="bg-gray-900 border border-gray-700 rounded-xl p-6 space-y-6">
          <div>
            <label className="block text-sm font-medium text-gray-400 mb-2">
              Resource Group
            </label>
            {groupsError ? (
              <p className="text-red-400 text-sm">{groupsError}</p>
            ) : (
              <select
                value={selected}
                onChange={e => setSelected(e.target.value)}
                disabled={running || starting}
                className="w-full bg-gray-800 border border-gray-600 rounded-lg px-4 py-2.5 text-white focus:outline-none focus:border-blue-500 transition-colors disabled:opacity-50"
              >
                <option value="">Select a resource group...</option>
                {groups.map(g => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            )}
          </div>

          <button
            onClick={runAnalysis}
            disabled={!selected || running || starting}
            className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-medium px-6 py-2.5 rounded-lg transition-colors"
          >
            {starting ? 'Starting...' : running ? 'Analyzing...' : 'Run Analysis'}
          </button>

          <div>
            <h2 className="text-sm font-medium text-gray-400 mb-2">Progress</h2>
            <ProgressTracker messages={messages} isRunning={running} />
          </div>
        </div>
      </main>
    </div>
  )
}
