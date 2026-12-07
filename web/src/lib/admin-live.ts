// 管理画面: 受け子ごとの「お金の状態」(マスターから 1 分ごと・rg_receiver_live) を読む (2026-10-10)。
import { createAdminClient } from '@/lib/supabase/admin'

export type LiveMoney = {
  mode?: string
  mode_setting?: string
  master_mode?: string
  seq_shape?: string
  seq_start?: number
  bankroll?: number
  ratio?: number
  unit?: number
  next_amount?: number
  step?: number
  last_amount?: number
  last_kind?: string
  session_pnl?: number
  total_bets?: number
  wins?: number
  losses?: number
  ties?: number
  loss_cut?: number
  profit_stop?: number
  table_max?: number
  enabled?: boolean
  stopped?: boolean
  stopped_reason?: string
  session_open?: boolean
  daily_pnl?: number
  cap_skips_today?: { count: number; last?: { amount?: number; cap?: number; balance?: number; at?: string } }
  // 2026-10-11: SEQ はマイナスなら次のセッションへ持ち越す
  seq_carry?: boolean
  seq_carry_in?: { pnl?: number; count?: number; since?: string }
}

export type LiveRow = {
  executor_id: string
  balance?: number | null
  currency?: string
  table_name?: string | null
  status?: string | null
  error?: string | null
  updated_at?: string | null
  today?: { date?: string; pnl?: number | null; bets?: number | null; rolling?: number | null }
  money: LiveMoney
  pushed_at: string
}

export async function loadLive(): Promise<Map<string, LiveRow>> {
  const { data } = await createAdminClient().from('rg_receiver_live').select('executor_id, data, pushed_at')
  const m = new Map<string, LiveRow>()
  for (const r of data || []) m.set(r.executor_id, { ...(r.data as object), executor_id: r.executor_id, pushed_at: r.pushed_at, money: ((r.data as { money?: LiveMoney })?.money || {}) as LiveMoney } as LiveRow)
  return m
}

const MODE_JA: Record<string, string> = {
  seq: 'SEQ',
  martingale: 'マーチン',
  grand_martingale: 'グランドマーチン',
  dalembert: 'ダランベール',
  flat: 'フラット',
}
const SHAPE_JA: Record<string, string> = { attack: '攻撃型', defense: '守備型', balance: 'バランス型' }

/** 方式の表示。受け子の欄が空なら「マスターと同じ」。 */
export function modeLabel(m: LiveMoney): string {
  const mode = String(m.mode || '')
  let s = MODE_JA[mode] || mode || '-'
  if (mode === 'seq') s += ` ${SHAPE_JA[String(m.seq_shape || '')] || ''}・開始 $${Number(m.seq_start || 0)}`
  if (!m.mode_setting) s += ' (マスターと同じ)'
  return s
}

const STOP_JA: Record<string, string> = {
  below_min: '最小額未満 (1 回の額が $0.20 を下回るので配っていない)',
  table_max: '卓の上限に届いたので止めている',
  loss_cut: '損切りに届いた',
  profit_stop: '利確に届いた',
  limit: '損切り・利確に届いた',
}
export function stopLabel(m: LiveMoney): string {
  if (m.enabled === false) return 'この受け子は無効 (配っていない)'
  const r = String(m.stopped_reason || '')
  return r ? STOP_JA[r] || r : ''
}

/** 実際の残高が元本 (設定) の何割か。ドル建ての時だけ。 */
export function balanceShare(r: LiveRow): number | null {
  const cur = String(r.currency || '').toUpperCase()
  if (!['USD', 'USDT', 'USDC'].includes(cur)) return null
  const b = Number(r.balance)
  const k = Number(r.money?.bankroll)
  if (!isFinite(b) || !k) return null
  return b / k
}

export function isStale(r: LiveRow): boolean {
  return Date.now() - new Date(r.pushed_at).getTime() > 3 * 60_000
}

// ── 会員の一覧を見やすくまとめる (2026-12-07) ─────────────────────────────
// データベースに触らない純粋な関数だけ。画面は、ここで決めた「今の受け子 / 古い受け子」「注意」「並び順」をそのまま出す。

export const ONLINE_MS = 150_000 // この時間より新しい通信があれば「通信中」
export const RECENT_MS = 3 * 24 * 3600_000 // この時間より古い受け子は「古い受け子」にたたむ

export type StatusRow = { user_id: string; executor_id: string; last_seen_at: string | null; engine_running?: boolean | null; engine_sha?: string | null }
export type RecvView = {
  executor_id: string
  last_seen_at: string | null
  engine_sha: string | null
  online: boolean
  /** 今の画面に大きく出す受け子 (通信中か、3 日以内に通信があった) */
  active: boolean
  /** 同じ受け子が後から別の会員で動いている (この会員の記録は古い)。お金の状態は出さない。 */
  movedTo: string | null
  live: LiveRow | null
  /** 今日の損益 (マスターの記録が今日の分の時だけ) */
  todayPnl: number | null
  todayBets: number
  warns: string[]
}
export type MemberView<M> = {
  member: M
  active: RecvView[]
  old: RecvView[]
  online: number
  balanceUsd: number | null
  todayPnl: number | null
  due: number
  warns: number
  lastSeen: string | null
  /** 並び順: 0 = 要確認・1 = 通信中・2 = 最近動いた・3 = 動いていない */
  rank: number
}

function ms(iso: string | null | undefined): number {
  const t = iso ? new Date(iso).getTime() : NaN
  return Number.isFinite(t) ? t : 0
}

/** 受け子 1 台の注意 (通信中か最近動いた受け子にだけ出す)。 */
export function liveWarns(r: LiveRow, online: boolean, now: number): string[] {
  const out: string[] = []
  const share = balanceShare(r)
  if (share != null && share < 0.7) out.push(`残高が元本の ${Math.round(share * 100)}% しかない`)
  const stop = stopLabel(r.money || {})
  if (stop) out.push(`止まっている: ${stop}`)
  const caps = r.money?.cap_skips_today
  if (caps && caps.count > 0) out.push(`上限の壁で今日 ${caps.count} 回 BET を配らなかった`)
  if (online && now - ms(r.pushed_at) > 3 * 60_000) out.push('マスターの記録が古い (届いていない)')
  return out
}

export function buildMemberViews<M extends { user_id: string; display_name?: string | null }>(
  members: M[],
  status: StatusRow[],
  live: Map<string, LiveRow>,
  dueUserIds: string[],
  today: string,
  now: number = Date.now(),
): MemberView<M>[] {
  // 同じ受け子の名前が 2 人の会員にある時は、通信がいちばん新しい方を「今の持ち主」にする
  const owner = new Map<string, StatusRow>()
  for (const r of status) {
    const cur = owner.get(r.executor_id)
    if (!cur || ms(r.last_seen_at) > ms(cur.last_seen_at)) owner.set(r.executor_id, r)
  }
  const nameOf = new Map(members.map((m) => [m.user_id, m.display_name || '(名前なし)']))

  const views = members.map((member, idx) => {
    const recv: RecvView[] = status
      .filter((r) => r.user_id === member.user_id)
      .map((r) => {
        const seen = ms(r.last_seen_at)
        const mine = owner.get(r.executor_id)?.user_id === member.user_id
        const online = mine && now - seen < ONLINE_MS && r.engine_running !== false
        const active = mine && (online || now - seen < RECENT_MS)
        const lv = mine ? live.get(r.executor_id) || null : null
        const isToday = !!lv && lv.today?.date === today
        return {
          executor_id: r.executor_id,
          last_seen_at: r.last_seen_at,
          engine_sha: r.engine_sha || null,
          online,
          active,
          movedTo: mine ? null : nameOf.get(owner.get(r.executor_id)?.user_id || '') || '別の会員',
          live: lv,
          todayPnl: isToday && lv?.today?.pnl != null ? Number(lv.today.pnl) : null,
          todayBets: isToday ? Number(lv?.today?.bets || 0) : 0,
          warns: active && lv ? liveWarns(lv, online, now) : [],
        }
      })
      .sort((a, b) => Number(b.online) - Number(a.online) || ms(b.last_seen_at) - ms(a.last_seen_at))
    const active = recv.filter((r) => r.active)
    const old = recv.filter((r) => !r.active)
    const usd = active.filter((r) => r.live && r.live.balance != null && ['', 'USD', 'USDT', 'USDC'].includes(String(r.live.currency || '').toUpperCase()))
    const pnls = active.filter((r) => r.todayPnl != null)
    const due = dueUserIds.filter((u) => u === member.user_id).length
    const warns = active.reduce((a, r) => a + r.warns.length, 0)
    const online = active.filter((r) => r.online).length
    const rank = due > 0 || warns > 0 ? 0 : online > 0 ? 1 : active.length > 0 ? 2 : 3
    return {
      v: {
        member,
        active,
        old,
        online,
        balanceUsd: usd.length ? usd.reduce((a, r) => a + Number(r.live!.balance), 0) : null,
        todayPnl: pnls.length ? pnls.reduce((a, r) => a + Number(r.todayPnl), 0) : null,
        due,
        warns,
        lastSeen: recv.length ? recv.reduce((a, r) => (ms(r.last_seen_at) > ms(a) ? r.last_seen_at : a), null as string | null) : null,
        rank,
      } as MemberView<M>,
      idx,
    }
  })
  return views.sort((a, b) => a.v.rank - b.v.rank || a.idx - b.idx).map((x) => x.v)
}

/** いちばん上のまとめ。 */
export function summarize<M>(views: MemberView<M>[]) {
  const bal = views.filter((v) => v.balanceUsd != null)
  const pnl = views.filter((v) => v.todayPnl != null)
  return {
    onlineReceivers: views.reduce((a, v) => a + v.online, 0),
    onlineMembers: views.filter((v) => v.online > 0).length,
    balanceUsd: bal.length ? bal.reduce((a, v) => a + Number(v.balanceUsd), 0) : null,
    todayPnl: pnl.length ? pnl.reduce((a, v) => a + Number(v.todayPnl), 0) : null,
    due: views.reduce((a, v) => a + v.due, 0),
    dueMembers: views.filter((v) => v.due > 0).length,
    warns: views.reduce((a, v) => a + v.warns, 0),
  }
}
