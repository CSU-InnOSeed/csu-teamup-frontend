import { lazy, Suspense, useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { loginPath } from '../../shared/navigation'
import { event, query } from '../../shared/api'
import { useEntries, useResource, useSession } from '../../shared/hooks'
import { categoryOrder, type Category, type Entry, type Me } from '../../shared/model'
import { isDate, shanghaiDay, validStart } from '../following/filters'
import { Failure, Skeleton } from '../../shared/ui/Feedback'
import { Icon } from '../../shared/ui/Icon'
import { Modal } from '../../shared/ui/Modal'
import { DiscoverBar } from './DiscoverBar'
import { filterKeys } from './filterOptions'
import { DiscoverFeed } from './DiscoverFeed'
import { VerificationHelp } from './SearchResume'
import { useLocatedCity } from './location'

const Subscribe = lazy(() => import('../following/Subscribe'))
export default function Discover({
  profile,
  categories,
  active,
  savedSearch,
}: {
  profile: ReturnType<typeof useResource<Me>>
  categories: ReturnType<typeof useResource<Category[]>>
  active: boolean
  savedSearch: string
}) {
  const [current, setSearch] = useSearchParams()
  const [entry, setEntry] = useState<'EMPTY' | 'RESULTS'>()
  const navigate = useNavigate()
  const params = active ? current : new URLSearchParams(savedSearch)
  const [panel, setPanel] = useState<'location' | 'verify'>()
  const me = profile.data
  const [tags, setTags] = useState<string[]>([])
  const identity = me?.verification.verified ? me.verification.identity : undefined
  const category = params.get('category') || ''
  const seeking = category === 'COMPETITION' && params.get('seeking') === 'true'
  const keyword = params.get('q') || ''
  const activeTag = params.get('tag') || ''
  const signedIn = Boolean(useSession())
  const waitingForProfile = signedIn && !me
  const nationwide = params.get('scope') === 'all'
  const autoLocate = !nationwide && !waitingForProfile && !me?.verification.verified
  const locatedCity = useLocatedCity(active && autoLocate)
  const locating = autoLocate && locatedCity === undefined
  const cityId = nationwide ? undefined : autoLocate ? locatedCity?.id : identity?.city_id
  const cities = useEntries(active && identity && cityId ? '/cities' : null)
  const cityName = autoLocate ? locatedCity?.name : cities.data?.find((city) => city.id === cityId)?.name

  // 本校订阅链接可以缩小范围，链接中的其他学校和城市不能覆盖自动匹配的地区。
  const requestedSchool = params.get('school_id')
  const schoolOnly =
    params.get('scope') === 'school' && identity && (!requestedSchool || requestedSchool === identity.school_id)
  const campusId = schoolOnly ? params.get('campus_id') : null
  const campuses = useResource<Entry[]>(campusId ? '/schools/' + identity?.school_id + '/campuses' : null)
  const campus = campuses.data?.find((item) => item.id === campusId)
  const scope = schoolOnly ? 'school' : cityId ? 'city' : 'all'
  const locationLabel = waitingForProfile && !nationwide ? '核对中…'
    : locating ? '定位中…'
    : cityId ? cityName || '本市' : '全国'
  const activeFilters = seeking ? [] : filterKeys.filter((key) => params.has(key))
  const filtered = Boolean(category || keyword || activeTag || activeFilters.length)
  const choices = categoryOrder.flatMap((code) =>
    (categories.data || []).filter((item) => item.code === code && item.enabled),
  )
  const filters = {
    scope,
    school_id: scope === 'school' ? identity?.school_id : undefined,
    campus_id: campus?.id,
    city_id: cityId,
    seeking: seeking ? 'true' : undefined,
    q: keyword,
    ...Object.fromEntries(activeFilters.map((key) => [key, params.get(key) || undefined])),
    category,
  }
  const feedPath = query('/recruitments', filters)
  // 订阅接口只接受学校或城市其中一种范围。
  const subscriptionPath = schoolOnly ? query('/recruitments', { ...filters, city_id: undefined }) : feedPath
  const waitingForScope = waitingForProfile || locating || !!(campusId && !campus)
  const timeValue = seeking ? '' : params.get('time') || ''
  const invalidStart = !seeking && !validStart(timeValue, params.get('start_after') || '', params.get('evening') === 'true')
  const expired = isDate(timeValue) && timeValue < shanghaiDay()
  const badCategory = !!category && !!categories.data && !choices.some((c) => c.code === category)
  useEffect(() => {
    if (active) event('discovery_view')
  }, [active])

  function update(values: Record<string, string>) {
    // 连续切换地区、分类和搜索时，地址栏可能已更新，但上一轮路由还没渲染完成。
    const next = new URLSearchParams(window.location.search)
    for (const [key, value] of Object.entries(values)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    setSearch(next, { replace: true })
  }

  function switchRegion(all: boolean) {
    update({ scope: all ? 'all' : '', campus_id: '', school_id: '', city_id: '' })
    setPanel(undefined)
    window.scrollTo(0, 0)
  }

  return (
    <div hidden={!active} className="discover-page">
      <div className="discover-top discover-controls">
        <header className="heading discover-header">
          <h1>
            <span className="desktop-title">发现组队</span>
          </h1>
        </header>
        <div className="discover-query">
          <button
            type="button"
            className="link-button school-picker"
            aria-haspopup="dialog"
            aria-label={'浏览地区：' + locationLabel}
            onClick={() => setPanel('location')}
          >
            <Icon name="pin" size={17} />
            <span>{locationLabel}</span>
            <Icon name="down" size={14} />
          </button>
          <form
            className="search-box"
            role="search"
            onSubmit={(e) => {
              e.preventDefault()
              update({ q: String(new FormData(e.currentTarget).get('q') || '').trim() })
            }}
          >
            <Icon name="search" size={19} />
            <input
              key={keyword}
              name="q"
              type="search"
              aria-label="搜索活动、角色或技能"
              placeholder="搜索活动、角色或技能"
              enterKeyHint="search"
              defaultValue={keyword}
              maxLength={50}
            />
            {keyword && (
              <button className="link-button" type="button" onClick={() => update({ q: '' })}>
                清除
              </button>
            )}
            <button className="button discover-search-submit" type="submit">
              搜索
            </button>
          </form>
        </div>
        {active && (
          <DiscoverBar
            categories={choices}
            params={params}
            signedIn={signedIn}
            seeking={seeking}
            tags={tags}
            update={update}
          />
        )}
        {schoolOnly && (
          <button className="link-button" onClick={() => switchRegion(false)}>
            {campus?.name || '本校'} · 取消范围限制
          </button>
        )}
        <Failure error={categories.error} retry={categories.reload} />
      </div>
      <main className="page tab-page">
        {invalidStart || expired || badCategory || (params.has('hide_conflicts') && !signedIn) ? (
          <div className="banner stack">
            <p>
              {invalidStart
                ? '最早开始时间无效，请指定日期并重新选择时刻。'
                : expired
                ? '指定日期已过，请重新选择日期。'
                : badCategory
                  ? '当前分类已不可用。'
                  : '登录后可以隐藏与自己日程冲突的场次。'}
            </p>
            <button
              className="link-button"
              onClick={() => update(expired ? { time: '', start_after: '', evening: '' } :
                { [invalidStart ? 'start_after' : badCategory ? 'category' : 'hide_conflicts']: '' })}
            >
              移除这项条件
            </button>
          </div>
        ) : waitingForProfile && profile.error ? (
          <Failure error={profile.error} retry={profile.reload} />
        ) : campusId && campuses.error ? (
          <Failure error={campuses.error} retry={campuses.reload} />
        ) : campusId && campuses.data && !campus ? (
          <p className="banner">该校区已不可用，请取消范围限制。</p>
        ) : waitingForScope ? (
          <Skeleton />
        ) : (
          <DiscoverFeed
            explain={() => setPanel('verify')}
            key={feedPath + ':' + signedIn + ':' + (me?.account.id || '') + ':' + (identity?.school_id || '')}
            me={me}
            path={feedPath}
            onSubscribe={(from) => {
              setEntry(from)
              if (signedIn) {
                update({ subscribe: '1' })
                return
              }
              const next = new URLSearchParams(params)
              next.set('subscribe', '1')
              navigate(loginPath('/?' + next))
            }}
            active={active}
            scope={scope}
            filtered={filtered}
            keyword={keyword}
            tag={activeTag}
            onTags={setTags}
            clearClock={() => update({ start_after: '' })}
            clear={() =>
              update({
                q: '',
                category: '',
                seeking: '',
                tag: '',
                ...Object.fromEntries(filterKeys.map((key) => [key, ''])),
              })
            }
          />
        )}
        {active && signedIn && me && !waitingForScope && !invalidStart && !expired && params.get('subscribe') === '1' && (
          <Suspense fallback={null}>
            <Subscribe path={subscriptionPath} entry={entry} me={me} onClose={() => update({ subscribe: '' })} />
          </Suspense>
        )}
      </main>
      {active && panel === 'location' && (
        <Modal title="浏览地区" onClose={() => setPanel(undefined)}>
          <div className="discover-option-list">
            <button type="button" className="link-button" aria-pressed={!nationwide} onClick={() => switchRegion(false)}>
              {identity ? '认证校区所在城市' : '自动定位'}
              {!nationwide && <Icon name="check" size={17} />}
            </button>
            <button type="button" className="link-button" aria-pressed={nationwide} onClick={() => switchRegion(true)}>
              全国
              {nationwide && <Icon name="check" size={17} />}
            </button>
          </div>
        </Modal>
      )}
      {active && panel === 'verify' && !waitingForScope && (
        <VerificationHelp signedIn={signedIn} path={feedPath} close={() => setPanel(undefined)} />
      )}
      <Link
        className="discover-publish"
        to={seeking ? '/publish?category=COMPETITION&seeking=true' : '/publish'}
        state={{ from: '/' + (params.size ? '?' + params.toString() : '') }}
      >
        <Icon name="plus" size={17} />
        发布
      </Link>
    </div>
  )
}
