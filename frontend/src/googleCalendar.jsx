import { useCallback, useEffect, useRef, useState } from 'react'
import { request, send } from './api'

const base = '/google-calendar'
const oauthKey = 'commute-google-link'

export function useGoogleCalendar(mode, page, onSync) {
  const [state, setState] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const active = useRef(false)
  const lastAuto = useRef(0)
  const apply = useCallback((data, refresh) => {
    setState(data)
    if (refresh) onSync()
  }, [onSync])

  const run = useCallback(async operation => {
    if (active.current) return
    active.current = true
    setBusy(true); setError('')
    try { await operation() } catch (e) { setError(e.message) }
    finally { active.current = false; setBusy(false) }
  }, [])

  useEffect(() => {
    if (mode !== 'api') return
    const url = new URL(location.href)
    const result = url.searchParams.get('google_calendar')
    const nonce = url.searchParams.get('nonce')
    if (result) {
      url.searchParams.delete('google_calendar')
      url.searchParams.delete('nonce')
      history.replaceState(null, '', url)
    }
    run(async () => {
      if (result) {
        const pending = JSON.parse(sessionStorage.getItem(oauthKey) || 'null')
        sessionStorage.removeItem(oauthKey)
        if (result === 'ready' && pending?.nonce === nonce) {
          try {
            const { data } = await send(base + '/confirm', 'POST', pending)
            apply(data, true)
            return
          } catch (e) { setError(e.message) }
        } else setError('Google カレンダーを連携できませんでした。同じタブからやり直してください。')
      }
      apply((await request(base)).data, false)
    })
  }, [mode, apply, run])

  const sync = useCallback((force = true) => run(async () => {
    lastAuto.current = Date.now()
    const { data } = await send(base + '/sync', 'POST', { force })
    const changed = state?.synced_at !== data.synced_at || state?.status !== data.status
    apply(data, changed)
  }), [run, apply, state?.status, state?.synced_at])

  const connected = !!state && state.status !== 'disconnected' && state.status !== 'expired'
  useEffect(() => {
    if (!connected || !state.selected.length || !['home', 'calendar'].includes(page)) return
    const refresh = () => {
      if (!document.hidden && Date.now() - lastAuto.current > 300000) sync(false)
    }
    refresh()
    const timer = setInterval(refresh, 60000)
    window.addEventListener('focus', refresh)
    return () => { clearInterval(timer); window.removeEventListener('focus', refresh) }
  }, [connected, state?.selected.length, page, sync])

  return {
    state, busy, error, connected, sync,
    connect: () => run(async () => {
      const { data } = await send(base + '/start', 'POST')
      sessionStorage.setItem(oauthKey, JSON.stringify({ nonce: data.nonce, proof: data.proof }))
      location.assign(data.url)
    }),
    calendars: async () => (await request(base + '/calendars')).data,
    select: ids => run(async () => apply((await send(base + '/calendars', 'PUT', { calendar_ids: ids })).data, true)),
    disconnect: () => run(async () => {
      await send(base, 'DELETE')
      apply((await request(base)).data, true)
    }),
  }
}

const labels = { disconnected: '未連携', syncing: '同期中', connected: '連携済み', failed: '同期失敗', expired: '認証期限切れ' }

export function GoogleSettings({ google }) {
  const { state, error, busy, connected } = google
  const [calendars, setCalendars] = useState(null)
  const [selection, setSelection] = useState(null)
  const [loadingCalendars, setLoadingCalendars] = useState(false)
  const [listError, setListError] = useState('')
  async function loadCalendars() {
    setListError(''); setLoadingCalendars(true)
    try { setCalendars(await google.calendars()); setSelection(state.selected) }
    catch (e) { setListError(e.message) } finally { setLoadingCalendars(false) }
  }
  return <section className="google-settings">
    <p role="status">{busy ? connected ? '同期・設定を処理中…' : '連携を処理中…' : labels[state?.status] || '接続状態を確認中…'}</p>
    <p className="muted">選んだカレンダーの予定を読み取り、空き時間の提案に使います。</p>
    {state?.synced_at && <p className="muted">最終同期 {new Date(state.synced_at).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' })}</p>}
    {state && !state.configured && <p className="muted">Google OAuth のサーバー設定が必要です。</p>}
    {(error || listError) && <p className="error" role="alert">{error || listError}</p>}
    {state?.stale && <p className="muted">同期が古くなっています。更新するまで予定の候補・確定を停止しています。</p>}
    {state?.configured && !connected && <button className="primary" disabled={busy} onClick={google.connect}>{state.status === 'expired' ? '再連携する' : 'Google と連携する'}</button>}
    {connected && <>
      <div className="task-actions">
        <button className="primary" disabled={busy} onClick={() => google.sync()}>手動で更新</button>
        <button className="secondary" disabled={busy || loadingCalendars} onClick={loadCalendars}>{loadingCalendars ? '取得中…' : 'カレンダーを選ぶ'}</button>
      </div>
      {calendars && selection && <div className="google-calendars">
        {calendars.map(calendar => <label className="inline-label" key={calendar.id}><input type="checkbox" checked={selection.includes(calendar.id)}
          onChange={e => setSelection(e.target.checked ? [...selection, calendar.id] : selection.filter(id => id !== calendar.id))}/>{calendar.name}</label>)}
        <button className="secondary" disabled={busy || selection.length > 8} onClick={() => google.select(selection)}>選択を保存して同期</button>
        {selection.length > 8 && <p className="muted">同期するカレンダーは8件まで選べます。</p>}
      </div>}
    </>}
    {state && state.status !== 'disconnected' && <button className="text-button" disabled={busy}
      onClick={() => { if (window.confirm('Google カレンダーの連携を解除しますか？')) google.disconnect() }}>連携を解除する</button>}
  </section>
}
