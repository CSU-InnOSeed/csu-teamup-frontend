import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { ApiError, admin, needsRecheck, type Api } from './api'
import { type Entry } from './model'

export function usePageTransition<T extends HTMLElement>(pathname: string) {
  const page = useRef<T>(null)
  const previousPath = useRef(pathname)

  useLayoutEffect(() => {
    if (previousPath.current === pathname) return
    previousPath.current = pathname

    const root = page.current
    if (!root) return
    window.scrollTo({ top: 0, behavior: 'instant' })
    root.focus({ preventScroll: true })
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (preference.matches) return
    const animation = root.animate([{ opacity: 0.8 }, { opacity: 1 }], { duration: 140, easing: 'ease-out' })
    const stop = () => animation.cancel()
    preference.addEventListener('change', stop)
    return () => {
      stop()
      preference.removeEventListener('change', stop)
    }
  }, [pathname])

  return page
}

export function useSession(api: Api = admin) {
  return useSyncExternalStore(api.subscribe, api.get)
}

type Loader<T> = (api: Api, path: string, signal: AbortSignal) => Promise<T>

async function readEntries(api: Api, path: string, signal: AbortSignal) {
  const entries: Entry[] = []
  const limit = 50
  for (let offset = 0; ; offset += limit) {
    const params = new URLSearchParams({ limit: String(limit), offset: String(offset) })
    const page = await api.getJson<Entry[]>(path + (path.includes('?') ? '&' : '?') + params, { signal })
    entries.push(...page)
    if (page.length < limit) return entries
  }
}

export function useSearchTerm(value: string) {
  const text = value.trim()
  const [term, setTerm] = useState(text)
  useEffect(() => {
    if (term === text) return
    const timer = window.setTimeout(() => setTerm(text), 250)
    return () => window.clearTimeout(timer)
  }, [term, text])
  return term
}

// School names are searchable server-side. Load only the first page for the common case.
export function useSchoolChoices(enabled: boolean) {
  return useResource<Entry[]>(enabled ? '/schools?limit=50&offset=0' : null)
}

export function useEntries(path: string | null, api = admin) {
  return useResource(path, api, 0, readEntries)
}

export function useResource<T>(path: string | null, api: Api = admin, poll = 0, loader?: Loader<T>) {
  const active = Boolean(useSession(api))
  const [epoch, setEpoch] = useState(0)
  const [state, setState] = useState<{
    key: string
    epoch: number
    data?: T
    error?: Error
    requestedAt?: number
    receivedAt?: number
  }>()
  const key = path ? active + ':' + path : ''
  // Closing a protected resource must discard its data, even if the same URL reopens.
  if (state && state.key !== key) setState(undefined)
  const reload = useCallback(() => setEpoch((value) => value + 1), [])
  useEffect(() => {
    if (!path) return
    let controller: AbortController | undefined
    const run = () => {
      if (controller) return
      const request = new AbortController()
      controller = request
      const requestedAt = performance.now()
      const result = loader
        ? loader(api, path, request.signal)
        : api.getJson<T>(path, { signal: request.signal })
      void result
        .then((data) => {
          if (!request.signal.aborted) setState({ key, epoch, data, requestedAt, receivedAt: performance.now() })
        })
        .catch((error: Error) => {
          if (request.signal.aborted) return
          const denied = error instanceof ApiError && [401, 403, 404].includes(error.status)
          setState((previous) => ({
            key,
            epoch,
            data: !denied && previous?.key === key ? previous.data : undefined,
            requestedAt: !denied && previous?.key === key ? previous.requestedAt : undefined,
            receivedAt: !denied && previous?.key === key ? previous.receivedAt : undefined,
            error,
          }))
        })
        .finally(() => {
          if (controller === request) controller = undefined
        })
    }
    // Polling and both foreground events must share the same pending read.
    const visible = () => {
      if (!document.hidden) run()
    }
    run()
    const timer = poll ? window.setInterval(visible, poll) : undefined
    if (poll) document.addEventListener('visibilitychange', visible)
    if (poll) window.addEventListener('focus', visible)
    return () => {
      controller?.abort()
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', visible)
      window.removeEventListener('focus', visible)
    }
  }, [api, path, key, epoch, poll, loader])

  const current = key && state?.key === key ? state : undefined
  return {
    data: current?.data,
    error: current?.error,
    requestedAt: current?.requestedAt,
    receivedAt: current?.receivedAt,
    loading: Boolean(path && !current),
    refreshing: Boolean(current && current.epoch !== epoch),
    reload,
  }
}

export function useAction() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<Error>()
  const lock = useRef(false)
  async function run(operation: () => Promise<void>) {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setError(undefined)
    try {
      await operation()
    } catch (failure) {
      setError(failure instanceof Error ? failure : new Error('请稍后重试'))
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  const clear = () => setError(undefined)
  return { run, busy, error, clear }
}

// After an ambiguous write the only retry is a fresh read, including when closing a dialog.
export function useMutation(reload: () => void) {
  const action = useAction()
  const check = needsRecheck(action.error) ? () => {
    action.clear()
    reload()
  } : undefined
  return {
    ...action,
    check,
    disabled: action.busy || !!check,
    run: (submit: () => Promise<void>) => check ? Promise.resolve() : action.run(submit),
  }
}

export const useAdminSession = () => useSession(admin)
