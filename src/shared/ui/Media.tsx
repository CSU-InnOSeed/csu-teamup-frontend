import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { admin } from '../api'
import { Icon } from './Icon'
import { Modal } from './Modal'
import './media.css'

type GalleryProps = { base: string; assets?: string[]; alt: string; numbered?: boolean }

export function PhotoGallery({ base, assets, alt, numbered }: GalleryProps) {
  if (!assets?.length) return null
  const photos = assets.map((asset, index) => ({
    path: base + '/assets/' + asset,
    alt: alt + (numbered || assets.length > 1 ? ' ' + (index + 1) : ''),
  }))
  // A different record must never inherit a preview or blob URL from the previous one.
  return <Gallery key={base + ':' + assets.join(',')} photos={photos} />
}

type Photo = { path: string; alt: string }

function Gallery({ photos }: { photos: Photo[] }) {
  const [active, setActive] = useState<number>()
  const [urls, setUrls] = useState<Record<number, string>>({})
  const previous = photos.findLastIndex((_, i) => active !== undefined && i < active && !!urls[i])
  const next = photos.findIndex((_, i) => active !== undefined && i > active && !!urls[i])
  return (
    <div className="photo-grid" data-count={photos.length}>
      {photos.map((photo, index) => (
        <Thumbnail
          key={photo.path}
          photo={photo}
          ready={!!urls[index]}
          register={url => setUrls(previous => ({ ...previous, [index]: url }))}
          open={() => setActive(index)}
        />
      ))}
      {active !== undefined && (
        <Preview
          alt={photos[active].alt} url={urls[active]} index={active} total={photos.length}
          previous={previous >= 0 ? () => setActive(previous) : undefined}
          next={next >= 0 ? () => setActive(next) : undefined}
          close={() => setActive(undefined)}
        />
      )}
    </div>
  )
}

function Thumbnail({ photo, ready, register, open }: {
  photo: Photo
  ready: boolean
  register: (url: string) => void
  open: () => void
}) {
  const [attempt, setAttempt] = useState(0)
  const [url, setUrl] = useState<string | null>()
  useEffect(() => {
    let disposed = false
    let objectUrl: string | undefined
    void admin.blob(photo.path, attempt > 0)
      .then(blob => {
        if (disposed) return
        objectUrl = URL.createObjectURL(blob)
        setUrl(objectUrl)
      })
      .catch(() => {
        if (!disposed) setUrl(null)
      })
    return () => {
      disposed = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [attempt, photo.path])

  if (url === null) return (
    <div className="photo-error">
      <span>图片无法读取</span>
      <button type="button" className="link-button accent" onClick={() => {
        setUrl(undefined)
        setAttempt(value => value + 1)
      }}>
        <Icon name="refresh" size={16} />重试加载
      </button>
    </div>
  )
  return (
    <button type="button" className="upload-preview" disabled={!ready} aria-label={'预览' + photo.alt} onClick={open}>
      {url && (
        <img className="asset-photo" alt={photo.alt} src={url}
          onLoad={() => register(url)} onError={() => setUrl(null)} />
      )}
      {ready ? <span className="photo-expand"><Icon name="expand" size={16} /></span> :
        <span role="status">图片加载中</span>}
    </button>
  )
}

type PreviewProps = {
  url: string
  alt: string
  index: number
  total: number
  previous?: () => void
  next?: () => void
  close: () => void
}

function Preview({ url, alt, index, total, previous, next, close }: PreviewProps) {
  const [scale, setScale] = useState(1)
  const [angle, setAngle] = useState(0)
  const frame = useRef<HTMLDivElement>(null)
  const sideways = angle % 180 !== 0
  const percent = Math.round(scale * 100) + '%'
  useLayoutEffect(() => {
    const box = frame.current!
    // A navigation or zoom button can disable itself and send keyboard focus to the page.
    if (document.activeElement === document.body || document.activeElement?.matches(':disabled')) {
      box.focus({ preventScroll: true })
    }
    box.scrollLeft = (box.scrollWidth - box.clientWidth) / 2
    box.scrollTop = (box.scrollHeight - box.clientHeight) / 2
  }, [scale, angle, index])
  function reset() {
    setAngle(0)
    setScale(1)
  }
  function change(show?: () => void) {
    if (!show) return
    reset()
    show()
  }
  const zoom = (step: number) => setScale(value => Math.min(4, Math.max(1, value + step)))
  const rotate = () => setAngle(value => (value + 90) % 360)
  function keyDown(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.metaKey || event.ctrlKey || event.altKey || event.nativeEvent.isComposing) return
    switch (event.key) {
      case 'ArrowLeft': change(previous); break
      case 'ArrowRight': change(next); break
      case '+': case '=': zoom(.5); break
      case '-': zoom(-.5); break
      case '0': reset(); break
      case 'r': case 'R': rotate(); break
      default: return
    }
    event.preventDefault()
  }

  return (
    <Modal dismissOnBackdrop title="图片预览" className="image-preview-dialog" onClose={close} onKeyDown={keyDown}>
      <div className="photo-frame" ref={frame} tabIndex={0} aria-label="图片查看区">
        <div className="photo-canvas" style={{ width: percent, height: percent }}>
          <img src={url} alt={alt} draggable={false} style={{
            width: sideways ? scale * 100 + 'cqh' : '100%',
            height: sideways ? scale * 100 + 'cqw' : '100%',
            transform: 'translate(-50%, -50%) rotate(' + angle + 'deg)',
          }} />
        </div>
      </div>
      <div className="photo-tools">
        {total > 1 && (
          <div className="inline">
            <button type="button" aria-label="上一张" title="上一张（向左键）" disabled={!previous} onClick={() => change(previous)}>
              <Icon name="back" />
            </button>
            <span role="status">{index + 1} / {total}</span>
            <button type="button" aria-label="下一张" title="下一张（向右键）" disabled={!next} onClick={() => change(next)}>
              <Icon name="chevron" />
            </button>
          </div>
        )}
        <div className="inline">
          <button type="button" aria-label="缩小" title="缩小（-）" disabled={scale <= 1} onClick={() => zoom(-.5)}>
            <Icon name="minus" />
          </button>
          <span aria-live="polite">{percent}</span>
          <button type="button" aria-label="放大" title="放大（+）" disabled={scale >= 4} onClick={() => zoom(.5)}>
            <Icon name="plus" />
          </button>
          <button type="button" aria-label="顺时针旋转" title="顺时针旋转（R）" onClick={rotate}><Icon name="rotate" /></button>
          <button type="button" onClick={reset}>复位</button>
        </div>
      </div>
    </Modal>
  )
}
