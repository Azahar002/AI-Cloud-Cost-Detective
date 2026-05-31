const BASE = '/api'

function authHeaders(): Record<string, string> {
  const token = localStorage.getItem('token')
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (token) headers['Authorization'] = `Bearer ${token}`
  return headers
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers: { ...authHeaders(), ...(options.headers as Record<string, string>) },
  })
  if (res.status === 401) {
    localStorage.removeItem('token')
    localStorage.removeItem('email')
    window.location.href = '/login'
    throw new Error('Unauthorized')
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }))
    throw new Error((err as { detail?: string }).detail || 'Request failed')
  }
  return res.json() as Promise<T>
}

export const api = {
  signup: (email: string, password: string) =>
    request<{ token: string; email: string }>('/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  login: (email: string, password: string) =>
    request<{ token: string; email: string }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  getResourceGroups: () =>
    request<{ resource_groups: string[] }>('/resource-groups'),

  startAnalysis: (resource_group: string) =>
    request<{ analysis_id: string }>('/analyze', {
      method: 'POST',
      body: JSON.stringify({ resource_group }),
    }),

  getHistory: () =>
    request<{ analyses: Analysis[] }>('/history'),

  getAnalysis: (id: string) =>
    request<Analysis>(`/history/${id}`),
}

export interface Issue {
  resource_name: string
  resource_type: string
  severity: 'high' | 'medium' | 'low'
  description: string
  estimated_savings_usd: number
  fix_command?: string
}

export interface AnalysisResult {
  summary: string
  issues: Issue[]
  total_estimated_savings_usd: number
}

export interface Analysis {
  id: string
  resource_group: string
  resources_scanned: number
  issues_found: number
  estimated_savings: string
  analysis_result: AnalysisResult
  status: string
  created_at: string
}
