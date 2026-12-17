// BET 履歴の期間と合計 (2026-12-17)。
// - 合計は DB の rg_bet_summary で数える (REST は 1 回 1,000 件までなので、1 件ずつ読んで足すと多い月で少なく出る)。
// - 会員は入会日 (日本時間) より前の記録を出さない (オーナー決定 12/17)。
// 日付まわりは純粋な関数にして、scripts/check-bet-history.mts で確かめる。

export type Bucket = { key: string; bets: number; wins: number; losses: number; ties: number; pnl: number; rolling: number }
export type Totals = Omit<Bucket, 'key'>

export const EMPTY_TOTALS: Totals = { bets: 0, wins: 0, losses: 0, ties: 0, pnl: 0, rolling: 0 }

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/
const DAY_RE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/

export function isMonth(s: string | undefined | null): s is string {
  return !!s && MONTH_RE.test(s)
}
export function isDay(s: string | undefined | null): s is string {
  return !!s && DAY_RE.test(s) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s
}

/** 'YYYY-MM' を n か月ずらす。 */
export function addMonths(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number)
  const t = y * 12 + (m - 1) + n
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`
}

/** 'YYYY-MM' → '2026年11月' */
export function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number)
  return `${y}年${m}月`
}

export function sumBuckets(rows: Bucket[]): Totals {
  const t = { ...EMPTY_TOTALS }
  for (const r of rows) {
    t.bets += r.bets
    t.wins += r.wins
    t.losses += r.losses
    t.ties += r.ties
    t.pnl += r.pnl
    t.rolling += r.rolling
  }
  t.pnl = Math.round(t.pnl * 100) / 100
  t.rolling = Math.round(t.rolling * 100) / 100
  return t
}

export function winRate(t: Pick<Totals, 'wins' | 'losses'>): string {
  return t.wins + t.losses ? ((t.wins / (t.wins + t.losses)) * 100).toFixed(1) : '-'
}

/** 期間 [from, to) の日付 (日本時間・to は含まない) を、入会日から今日までに収める。空なら null。 */
export function clampRange(from: string, to: string, joinDay: string, today: string): { from: string; to: string } | null {
  const tomorrow = nextDay(today)
  const f = from < joinDay ? joinDay : from
  const t = to > tomorrow ? tomorrow : to
  return f < t ? { from: f, to: t } : null
}

export function nextDay(day: string): string {
  const d = new Date(`${day}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
}

/** 'YYYY-MM' の 1 日と、次の月の 1 日。 */
export function monthBounds(month: string): { from: string; to: string } {
  return { from: `${month}-01`, to: `${addMonths(month, 1)}-01` }
}

/** 月の ◀▶。入会の月より前・今月より後へは行けない (null)。 */
export function monthNav(month: string, joinDay: string, today: string): { prev: string | null; next: string | null } {
  const prev = addMonths(month, -1)
  const next = addMonths(month, 1)
  return {
    prev: prev >= joinDay.slice(0, 7) ? prev : null,
    next: next <= today.slice(0, 7) ? next : null,
  }
}

/** URL の m を、入会の月〜今月に収める。形がおかしければ今月。 */
export function clampMonth(m: string | undefined, joinDay: string, today: string): string {
  const cur = today.slice(0, 7)
  if (!isMonth(m)) return cur
  if (m > cur) return cur
  const first = joinDay.slice(0, 7)
  return m < first ? first : m
}

/** 入会日 (日本時間)。joined_at は UTC の時刻なので、日本時間の日付にする。 */
export function joinDayJst(joinedAt: string): string {
  return new Date(joinedAt).toLocaleDateString('en-CA', { timeZone: 'Asia/Tokyo' })
}

type RpcClient = {
  rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string } | null }>
}

/** DB で数えた合計 (日本時間の月か日ごと・新しい順)。 */
export async function loadBuckets(
  admin: RpcClient,
  userId: string,
  fromUtc: string,
  toUtc: string,
  unit: 'month' | 'day'
): Promise<Bucket[]> {
  const { data, error } = await admin.rpc('rg_bet_summary', { p_user: userId, p_from: fromUtc, p_to: toUtc, p_unit: unit })
  if (error) throw new Error(`rg_bet_summary: ${error.message}`)
  return ((data as Record<string, unknown>[]) || []).map((r) => ({
    key: String(r.bucket),
    bets: Number(r.bets || 0),
    wins: Number(r.wins || 0),
    losses: Number(r.losses || 0),
    ties: Number(r.ties || 0),
    pnl: Number(r.pnl || 0),
    rolling: Number(r.rolling || 0),
  }))
}
