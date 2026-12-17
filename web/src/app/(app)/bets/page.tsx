import { requireMember } from '@/lib/member'
import { createAdminClient } from '@/lib/supabase/admin'
import { addDays, jstDate, jstMidnightUtc } from '@/lib/jst'
import {
  EMPTY_TOTALS,
  clampMonth,
  clampRange,
  isDay,
  joinDayJst,
  loadBuckets,
  monthBounds,
  monthLabel,
  monthNav,
  sumBuckets,
  winRate,
} from '@/lib/bet-history'
import { BetHistoryView, type BetHistoryProps, type BetRow } from '@/components/bet-history-view'

// BET 履歴 (2026-12-17 作り直し)
//   今日 / 7 日       … 期間の合計 → 日ごと → 1 回ずつ (新しい 300 件)
//   今月・?m=YYYY-MM  … ◀ 月 ▶ → 月の合計 → 日ごと (押すとその日の 1 回ずつ)
//   月ごと (?r=months) … 入会からの合計 → 月ごとの一覧 (押すとその月)
//   ?day=YYYY-MM-DD   … その日の合計 → 1 回ずつ
// 合計は DB (rg_bet_summary) で数える。入会日 (日本時間) より前の記録は出さない。

const BET_LIST_LIMIT = 300

export default async function Bets({ searchParams }: { searchParams: Promise<{ r?: string; m?: string; day?: string }> }) {
  const { userId, member } = await requireMember()
  const sp = await searchParams
  const today = jstDate()
  const joinDay = joinDayJst(member.joined_at)
  const curMonth = today.slice(0, 7)
  const admin = createAdminClient()

  // 見る形を決める (古い ?r=month は今月として扱う)
  const day = isDay(sp.day) ? sp.day : undefined
  const mode: 'today' | '7d' | 'month' | 'months' | 'day' = day
    ? 'day'
    : sp.m || sp.r === 'month'
      ? 'month'
      : sp.r === 'months'
        ? 'months'
        : sp.r === '7d'
          ? '7d'
          : 'today'
  const month = mode === 'month' ? clampMonth(sp.m, joinDay, today) : curMonth

  const chips = [
    { href: '/bets?r=today', label: '今日', on: mode === 'today' },
    { href: '/bets?r=7d', label: '7 日', on: mode === '7d' },
    { href: `/bets?m=${curMonth}`, label: '今月', on: mode === 'month' && month === curMonth },
    { href: '/bets?r=months', label: '月ごと', on: mode === 'months' || (mode === 'month' && month !== curMonth) },
  ]

  // 期間 [from, to) (日本時間の日付)
  const want =
    mode === 'day'
      ? { from: day!, to: addDays(day!, 1) }
      : mode === 'month'
        ? monthBounds(month)
        : mode === 'months'
          ? { from: joinDay, to: addDays(today, 1) }
          : mode === '7d'
            ? { from: addDays(today, -6), to: addDays(today, 1) }
            : { from: today, to: addDays(today, 1) }
  const range = clampRange(want.from, want.to, joinDay, today)

  const unit = mode === 'months' ? 'month' : 'day'
  const wantsBets = mode === 'today' || mode === '7d' || mode === 'day'
  const [buckets, betRows] = range
    ? await Promise.all([
        loadBuckets(admin, userId, jstMidnightUtc(range.from), jstMidnightUtc(range.to), unit),
        wantsBets
          ? admin
              .from('receiver_bets')
              .select('occurred_at, table_name, side, amount, outcome, pnl')
              .eq('user_id', userId)
              .gte('occurred_at', jstMidnightUtc(range.from))
              .lt('occurred_at', jstMidnightUtc(range.to))
              .order('occurred_at', { ascending: false })
              .limit(BET_LIST_LIMIT)
              .then(({ data }) => (data || []) as BetRow[])
          : Promise.resolve([] as BetRow[]),
      ])
    : [[], [] as BetRow[]]
  const totals = range ? sumBuckets(buckets) : { ...EMPTY_TOTALS }

  const props: BetHistoryProps = { chips, heroJa: '期間の合計', totals }

  if (mode === 'months') {
    props.heroJa = '入会からの合計'
    props.heroAside = `${joinDay.replaceAll('-', '/')} から`
    props.groups = {
      en: 'MONTHLY',
      ja: '月ごと',
      aside: '押すとその月の日ごと',
      empty: 'まだ BET はありません',
      rows: buckets.map((b) => ({ href: `/bets?m=${b.key}`, label: monthLabel(b.key), bets: b.bets, pnl: b.pnl, rate: winRate(b) })),
    }
  } else if (mode === 'month') {
    const nav = monthNav(month, joinDay, today)
    props.monthNav = { label: monthLabel(month), prev: nav.prev, next: nav.next }
    props.heroJa = '月の合計'
    if (month === joinDay.slice(0, 7) && joinDay > `${month}-01`) props.heroAside = `${joinDay.slice(5).replace('-', '/')} の入会から`
    props.groups = {
      en: 'DAILY',
      ja: '日ごと',
      aside: '押すとその日の 1 回ずつ',
      empty: 'この月の BET はありません',
      rows: buckets.map((b) => ({ href: `/bets?day=${b.key}`, label: b.key, bets: b.bets, pnl: b.pnl, rate: winRate(b) })),
    }
  } else {
    if (mode === '7d' && buckets.length > 1) {
      props.groups = {
        en: 'DAILY',
        ja: '日ごと',
        empty: '',
        rows: buckets.map((b) => ({ href: `/bets?day=${b.key}`, label: b.key, bets: b.bets, pnl: b.pnl })),
      }
    }
    if (mode === 'day') {
      props.heroJa = `${day!.replaceAll('-', '/')} の合計`
      props.back = { href: `/bets?m=${day!.slice(0, 7)}`, label: monthLabel(day!.slice(0, 7)) }
    }
    props.bets = { rows: betRows, total: totals.bets }
  }
  if (!range && mode === 'day') props.note = '入会日より前の記録は出しません。'

  return <BetHistoryView {...props} />
}
