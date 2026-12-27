import { useState } from 'react'
import { admin, ApiError } from '../../shared/api'
import { useAction, useResource } from '../../shared/hooks'

type Receipt = { message: string; previous: string; canContinue: boolean }

export function useReview<T>(path: string, statusOf: (item: T) => string) {
  const source = useResource<T>(path)
  const action = useAction()
  const [receipt, setReceipt] = useState<Receipt>()
  const [uncertain, setUncertain] = useState<Error>()
  const data = source.error || source.refreshing ? undefined : source.data
  const stale = !!data && receipt?.previous === statusOf(data)
  const blocked = !data || action.busy || !!uncertain || stale

  async function submit(url: string, body: unknown, message: string, canContinue = true) {
    if (!data || blocked) return false
    setReceipt(undefined)
    try {
      await admin.getJson(url, { method: 'POST', body })
    } catch (error) {
      // A definite form error is safe to edit in place. Never replay an ambiguous write.
      if (error instanceof ApiError && error.status < 500 && ![401, 403, 404, 408, 409].includes(error.status)) {
        throw error
      }
      setUncertain(error instanceof Error ? error : new Error('无法确认本次处理结果。'))
      return false
    }
    setReceipt({ message, previous: statusOf(data), canContinue })
    source.reload()
    return true
  }

  function check() {
    setUncertain(undefined)
    source.reload()
  }

  return {
    data, action, submit, blocked,
    result: {
      error: uncertain || source.error,
      uncertain: !!uncertain,
      loading: source.loading || source.refreshing,
      receipt, stale, check,
    },
  }
}
