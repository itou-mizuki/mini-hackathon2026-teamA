import { mockRequest } from './mockApi'

const base = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api').replace(/\/$/, '')
const modeKey = 'focus-data-mode'
const tokenKey = 'focus-api-token'
export const canSwitchMode = import.meta.env.DEV && import.meta.env.VITE_ENABLE_MOCK_MODE === 'true'
export const getMode = () => canSwitchMode && (localStorage.getItem(modeKey) || import.meta.env.VITE_DATA_MODE) === 'mock' ? 'mock' : 'api'
export const setMode = mode => { if (canSwitchMode) localStorage.setItem(modeKey, mode) }
export const getToken = () => sessionStorage.getItem(tokenKey)
export const setToken = token => token ? sessionStorage.setItem(tokenKey, token) : sessionStorage.removeItem(tokenKey)

export class ApiError extends Error {
  constructor(status, message, errors = {}) {
    super(message)
    this.status = status
    this.errors = errors
  }
}

export async function request(path, { method = 'GET', body } = {}) {
  if (getMode() === 'mock') return mockRequest(path, { method, body })
  const headers = { Accept: 'application/json' }
  const multipart = body instanceof FormData
  if (body !== undefined && !multipart) headers['Content-Type'] = 'application/json'
  if (getToken() && !['/login', '/register', '/health'].includes(path)) headers.Authorization = `Bearer ${getToken()}`
  let response
  try {
    response = await fetch(base + path, { method, headers, ...(body !== undefined ? { body: multipart ? body : JSON.stringify(body) } : {}) })
  } catch {
    throw new ApiError(0, '通信できません。接続先とバックエンドの稼働状態を確認してください。')
  }
  if (response.status === 204) return { data: null }
  const json = await response.json().catch(() => null)
  if (!response.ok) {
    if (response.status === 401 && !['/login', '/register'].includes(path)) {
      setToken(null)
      window.dispatchEvent(new Event('focus-unauthorized'))
    }
    const message = response.status >= 500
      ? 'サーバーで処理できませんでした。時間をおいて再試行してください。'
      : json?.message || `通信エラー (${response.status})`
    throw new ApiError(response.status, message, response.status === 422 ? json?.errors : {})
  }
  if (!json || !('data' in json)) throw new ApiError(response.status, 'APIレスポンスの形式を確認してください。')
  return json
}

export const send = (path, method, body) => request(path, { method, body })
export async function listAll(path) {
  const items = []
  let page = 1
  let result
  do {
    result = await request(`${path}${path.includes('?') ? '&' : '?'}page=${page}&per_page=100`)
    items.push(...result.data)
    page++
  } while (result.meta && page <= result.meta.last_page)
  return items
}
