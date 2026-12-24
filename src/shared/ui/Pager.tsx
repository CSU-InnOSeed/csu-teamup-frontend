export function Pager({
  offset,
  hasNext,
  setOffset,
}: {
  offset: number
  hasNext: boolean
  setOffset: (value: number) => void
}) {
  function go(value: number) {
    setOffset(value)
    window.scrollTo({ top: 0 })
  }
  if (!offset && !hasNext) return null
  return (
    <div className="spread" aria-label="分页">
      <button className="button" disabled={!offset} onClick={() => go(Math.max(0, offset - 20))}>
        上一页
      </button>
      <small>第 {offset / 20 + 1} 页</small>
      <button className="button" disabled={!hasNext} onClick={() => go(offset + 20)}>
        下一页
      </button>
    </div>
  )
}
