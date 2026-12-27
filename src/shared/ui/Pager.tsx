export function Pager({
  offset,
  hasNext,
  setOffset,
}: {
  offset: number
  hasNext: boolean
  setOffset: (value: number) => void
}) {
  function go(value: number, trigger: HTMLButtonElement) {
    setOffset(value)
    const container = trigger.closest('dialog') ?? window
    container.scrollTo({ top: 0 })
  }
  if (!offset && !hasNext) return null
  return (
    <div className="spread" aria-label="分页">
      <button type="button" className="button" disabled={!offset} onClick={event => go(Math.max(0, offset - 20), event.currentTarget)}>
        上一页
      </button>
      <small>第 {offset / 20 + 1} 页</small>
      <button type="button" className="button" disabled={!hasNext} onClick={event => go(offset + 20, event.currentTarget)}>
        下一页
      </button>
    </div>
  )
}
