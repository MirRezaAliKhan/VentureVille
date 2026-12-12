import type { Business, UserProfile } from './types'

export type { Business, CostItem, UnitEconomics } from './types'

const API = import.meta.env.VITE_API_URL || '/api'
const TOKEN_STORAGE_KEY = 'firstrupee_auth_token'
const USER_STORAGE_KEY = 'firstrupee_auth_user'
const WORKSPACE_STORAGE_KEY = 'firstrupee_workspace_key'
const REQUEST_TIMEOUT_MS = 20_000
export const SESSION_EXPIRED_EVENT = 'firstrupee:session-expired'

function newGuestKey(): string {
  const random =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID().replace(/-/g, '')
      : Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join('')
  return `guest-${random}`
}

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY)
  } catch {
    return null
  }
}

export function getStoredUser(): UserProfile | null {
  try {
    const raw = localStorage.getItem(USER_STORAGE_KEY)
    return raw ? (JSON.parse(raw) as UserProfile) : null
  } catch {
    return null
  }
}

export function setStoredSession(token: string, user: UserProfile): void {
  try {
    localStorage.setItem(TOKEN_STORAGE_KEY, token)
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user))
  } catch {
    // Ignore storage errors in restricted environments
  }
}

export function clearStoredSession(): void {
  try {
    localStorage.removeItem(TOKEN_STORAGE_KEY)
    localStorage.removeItem(USER_STORAGE_KEY)
  } catch {
    // Ignore storage errors
  }
}

let volatileGuestKey: string | null = null

export function getWorkspaceKey(): string {
  try {
    const stored = localStorage.getItem(WORKSPACE_STORAGE_KEY)
    if (stored && stored !== 'demo') return stored
    const created = newGuestKey()
    localStorage.setItem(WORKSPACE_STORAGE_KEY, created)
    return created
  } catch {
    volatileGuestKey ??= newGuestKey()
    return volatileGuestKey
  }
}

export function resetGuestWorkspace(): void {
  try {
    localStorage.removeItem(WORKSPACE_STORAGE_KEY)
  } catch {
    volatileGuestKey = null
  }
}

export function setWorkspaceKey(key: string): void {
  try {
    localStorage.setItem(WORKSPACE_STORAGE_KEY, key)
  } catch {
    // Ignore
  }
}

function buildHeaders(extra?: HeadersInit): Record<string, string> {
  const token = getStoredToken()
  const base: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Workspace-Key': getWorkspaceKey(),
  }
  if (token) {
    base.Authorization = `Bearer ${token}`
  }
  if (extra) {
    const entries =
      extra instanceof Headers
        ? Array.from(extra.entries())
        : Array.isArray(extra)
          ? extra
          : Object.entries(extra)
    for (const [k, v] of entries) {
      base[k] = v
    }
  }
  return base
}

export function sanitizeBusinessPayload(business: Business): Omit<Business, 'id'> {
  return {
    name: business.name,
    description: business.description || '',
    category: business.category || 'Other',
    business_model: business.business_model || 'Product sales',
    target_customers: business.target_customers || 'College students & local buyers',
    location: business.location || 'Campus / Local',
    sales_channel: business.sales_channel || 'Direct outreach',
    stage: business.stage || 'Controlled Pilot',
    working_hours_weekly: business.working_hours_weekly ?? 14,
    share_with_incubator: Boolean(business.share_with_incubator),
    selling_price: Number(business.selling_price),
    monthly_sales: Number(business.monthly_sales),
    monthly_fixed_costs: Number(business.monthly_fixed_costs),
    startup_investment: Number(business.startup_investment ?? 0),
    available_cash: Number(business.available_cash ?? 0),
    discount_rate: Number(business.discount_rate ?? 0),
    refund_rate: Number(business.refund_rate ?? 0),
    recoverable_return_rate: Math.min(
      Number(business.recoverable_return_rate ?? 0),
      Number(business.refund_rate ?? 0),
    ),
    return_shipping_cost: Number(business.return_shipping_cost ?? 0),
    units_per_order: Number(business.units_per_order ?? 1),
    costs: business.costs.map((c) => ({
      name: c.name,
      amount: Number(c.amount),
      kind: c.kind || 'per_unit',
      category: c.category || 'Other',
      is_cash: c.is_cash ?? true,
    })),
  }
}

async function request(path: string, options?: RequestInit): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  const hadToken = Boolean(getStoredToken())
  let response: Response
  try {
    response = await fetch(`${API}${path}`, {
      ...options,
      headers: buildHeaders(options?.headers),
      signal: options?.signal ?? controller.signal,
    })
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('The VentureVille server took too long to respond. Please try again.')
    }
    throw new Error('Cannot reach the VentureVille server. Check that it is running and try again.')
  } finally {
    clearTimeout(timer)
  }

  if (!response.ok) {
    if (response.status === 401 && hadToken && !path.startsWith('/auth/')) {
      clearStoredSession()
      window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT))
    }
    const detail = await response.json().catch(() => null)
    if (response.status === 404 && detail?.detail === 'API route not found.') {
      throw new Error(
        'This feature is missing on the running server, which is an older version of the app. Stop the server and start it again (start.ps1), then reload this page.',
      )
    }
    const msg =
      typeof detail?.detail === 'string'
        ? detail.detail
        : Array.isArray(detail?.detail)
          ? detail.detail.map((d: { msg?: string }) => d.msg).join('; ')
          : `Request failed (${response.status})`
    throw new Error(msg)
  }
  return response
}

export async function api<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await request(path, options)
  if (response.status === 204) {
    return undefined as T
  }
  return response.json()
}

export const post = <T>(path: string, body: unknown) =>
  api<T>(path, { method: 'POST', body: JSON.stringify(body) })

export const put = <T>(path: string, body: unknown) =>
  api<T>(path, { method: 'PUT', body: JSON.stringify(body) })

export const patch = <T>(path: string, body: unknown) =>
  api<T>(path, { method: 'PATCH', body: JSON.stringify(body) })

export const del = (path: string) => api<void>(path, { method: 'DELETE' })

export async function openExecutiveReport(business: Business): Promise<void> {
  const payload = sanitizeBusinessPayload(business)
  const response = await request('/reports/feasibility', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
  const html = await response.text()
  const blob = new Blob([html], { type: 'text/html' })
  const url = URL.createObjectURL(blob)
  window.open(url, '_blank', 'noopener,noreferrer')
}

export async function downloadCsvReport(
  kind: 'unit-economics' | 'cash-flow' | 'sensitivity' | 'transactions',
  business: Business,
  ventureId?: number | null,
): Promise<void> {
  const payload = sanitizeBusinessPayload(business)
  const query = ventureId ? `?venture_id=${ventureId}` : ''
  const response = await request(`/reports/csv/${kind}${query}`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
  const csvText = await response.text()
  const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8' })
  const link = document.createElement('a')
  const slug = business.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'venture'
  link.href = URL.createObjectURL(blob)
  link.download = `${slug}-${kind}.csv`
  document.body.appendChild(link)
  link.click()
  link.remove()
}

export { API }
