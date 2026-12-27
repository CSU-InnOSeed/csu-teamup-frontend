import { errorMessage } from './errorMessages'

type Tokens = {
  access_token: string
  return_to?: string
  must_change_password?: boolean
}

export class ApiError extends Error {
  preview?: unknown
  status: number
  code: string
  retryAfter: number
  requestId?: string

  constructor(status: number, code: string, retryAfter = 0, requestId?: string, path = '') {
    super(errorMessage(status, code, path.split('?')[0], retryAfter))
    this.status = status
    this.code = code
    this.retryAfter = retryAfter
    this.requestId = requestId
  }
}

class TransportError extends Error {}

export function needsRecheck(error: unknown) {
  return error instanceof TransportError || error instanceof SyntaxError ||
    (error instanceof ApiError && (error.status >= 500 || [401, 403, 404, 408, 409].includes(error.status)))
}

type Options = {
  method?: string
  body?: unknown
  signal?: AbortSignal
  key?: string
  anonymous?: boolean
  cache?: RequestCache
  keepalive?: boolean
}

// The deadline covers the response body as well as the initial headers.
// Preserve caller cancellations so changing screens never leaves a failure alert.
const requestTimeout = 60_000

async function withDeadline<T>(options: Options, read: (signal: AbortSignal) => Promise<T>) {
  const caller = options.signal
  caller?.throwIfAborted()
  const controller = new AbortController()
  const cancel = () => controller.abort(caller?.reason)
  caller?.addEventListener('abort', cancel, { once: true })
  const timer = window.setTimeout(() => controller.abort(), requestTimeout)
  try {
    const data = await read(controller.signal)
    controller.signal.throwIfAborted()
    return data
  } catch (error) {
    caller?.throwIfAborted()
    const timedOut = controller.signal.aborted
    if (!timedOut && !(error instanceof TypeError || error instanceof SyntaxError)) throw error
    const reason = timedOut ? '请求超时' : navigator.onLine === false ? '设备离线'
      : error instanceof SyntaxError ? '服务器返回内容不完整' : '连接中断'
    const write = options.method && options.method !== 'GET' && !options.anonymous
    const hint = write ? '无法确认本次操作是否成功。请先查看最新状态，避免重复提交。' : '请稍后重试。'
    throw new TransportError(reason + '，' + hint, { cause: error })
  } finally {
    window.clearTimeout(timer)
    caller?.removeEventListener('abort', cancel)
  }
}

export const apiOrigin = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '')

function createApi(namespace: string, storageKey: string) {
  // Remove credentials left by earlier releases without reading them.
  for (const storage of ['localStorage', 'sessionStorage'] as const) {
    try {
      window[storage].removeItem(storageKey)
    } catch {
      // Storage may be disabled.
    }
  }

  const pendingImages = new Map<string, Promise<Blob>>()
  let tokens: Tokens | null = null
  // Renewal keeps the session. Login and logout invalidate every outstanding operation.
  let generation = 0
  let refreshing: Promise<Tokens | null> | undefined
  const listeners = new Set<() => void>()
  const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel(storageKey) : null

  function update(value: Tokens | null) {
    tokens = value
    listeners.forEach((listener) => listener())
  }

  function changeSession(value: Tokens | null) {
    generation++
    refreshing = undefined
    pendingImages.clear()
    update(value)
  }

  function ensureCurrent(owner: number, signal?: AbortSignal) {
    signal?.throwIfAborted()
    if (owner !== generation) throw new DOMException('登录状态已改变，请重新核对。', 'AbortError')
  }

  function set(value: Tokens | null) {
    changeSession(value)
    if (!value) channel?.postMessage('logout')
  }

  channel?.addEventListener('message', ({ data }) => {
    if (data === 'logout' || data === 'login') changeSession(null)
    if (data === 'login') window.location.reload()
  })

  async function readSession(response: Response): Promise<Tokens> {
    const { access_token, must_change_password, return_to } = await response.json()
    if (!access_token) throw new Error('登录响应缺少访问令牌')
    return { access_token, must_change_password, return_to }
  }

  function send(path: string, options: Options, token?: string) {
    const headers = new Headers()
    const sessionRequest = path.startsWith('/auth/')
    if (sessionRequest) headers.set('X-Session-Mode', 'cookie')
    if (token) headers.set('Authorization', 'Bearer ' + token)
    if (options.key) headers.set('Idempotency-Key', options.key)
    const multipart = options.body instanceof FormData
    if (options.body !== undefined && !multipart) headers.set('Content-Type', 'application/json')
    return fetch(apiOrigin + namespace + path, {
      method: options.method || 'GET',
      headers,
      cache: options.cache ?? 'no-store',
      credentials: sessionRequest ? 'include' : 'omit',
      signal: options.signal,
      keepalive: options.keepalive,
      body: multipart ? (options.body as FormData) : JSON.stringify(options.body),
    })
  }

  async function fail(response: Response, path: string): Promise<never> {
    const result = await response.json().catch(() => ({}))
    const error = new ApiError(
      response.status,
      typeof result?.code === 'string' ? result.code : '',
      Number(response.headers.get('Retry-After')) || 0,
      typeof result?.request_id === 'string' ? result.request_id : response.headers.get('X-Request-ID') || undefined,
      path,
    )
    error.preview = result?.preview
    throw error
  }

  function refresh(previous: Tokens | null) {
    if (tokens !== previous) return Promise.resolve(tokens)
    if (!refreshing) {
      const owner = generation
      const renew = async (signal: AbortSignal) => {
        if (owner !== generation) return null
        if (tokens !== previous) return tokens
        const result = await send('/auth/refresh', { method: 'POST', body: {}, signal })
        if (owner !== generation) return null
        if (result.status === 401 || result.status === 403) {
          if (previous && tokens === previous) set(null)
          return null
        }
        if (!result.ok) return fail(result, '/auth/refresh')
        const renewed = await readSession(result)
        if (owner !== generation) return null
        if (tokens === previous) update(renewed)
        return tokens
      }
      // The server rotates the cookie on every refresh, including across tabs.
      const task = withDeadline({}, signal => navigator.locks
        ? navigator.locks.request(storageKey, { signal }, () => renew(signal))
        : renew(signal))
      refreshing = task.finally(() => {
        if (owner === generation) refreshing = undefined
      })
    }
    return refreshing
  }

  async function response(owner: number, path: string, options: Options) {
    const previous = options.anonymous ? null : tokens
    let result = await send(path, options, previous?.access_token)
    ensureCurrent(owner, options.signal)
    if (previous && result.status === 401) {
      const renewed = await refresh(previous)
      ensureCurrent(owner, options.signal)
      if (renewed) result = await send(path, options, renewed.access_token)
      ensureCurrent(owner, options.signal)
    }
    if (!result.ok) return fail(result, path)
    return result
  }

  function read<T>(path: string, options: Options, decode: (result: Response) => Promise<T>) {
    const owner = generation
    return withDeadline(options, async signal => {
      const result = await response(owner, path, { ...options, signal })
      const data = await decode(result)
      ensureCurrent(owner, signal)
      return data
    })
  }

  return {
    set,
    get: () => tokens,
    async restore() {
      if (!tokens) await refresh(null)
      return null
    },
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    getJson<T>(path: string, options: Options = {}): Promise<T> {
      return read(path, options, async result => result.status === 204 ? undefined : result.json())
    },
    blob(path: string, retry = false) {
      // Only coalesce concurrent reads. The server controls storage and revalidation.
      const pending = pendingImages.get(path)
      if (pending) return pending
      const request = read(path, { cache: retry ? 'no-store' : 'default' }, result => result.blob())
        .finally(() => {
          if (pendingImages.get(path) === request) pendingImages.delete(path)
        })
      pendingImages.set(path, request)
      return request
    },
    async login(path: string, body: unknown) {
      const owner = generation
      const next = await read(path, { method: 'POST', body, anonymous: true }, readSession)
      ensureCurrent(owner)
      set(next)
      channel?.postMessage('login')
      return next
    },
  }
}

export const admin = createApi('/admin/api/v1', 'teamup.admin')
export type Api = typeof admin

export function query(path: string, params: Record<string, string | number | undefined>) {
  const search = new URLSearchParams()
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== '') search.set(key, String(value))
  })
  return search.size ? path + '?' + search : path
}
