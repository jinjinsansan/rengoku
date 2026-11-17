// 会員に見せる「残高」を決める (2026-11-17 オーナー: 山口さんが GUI を動かしていない間も自分の残高を見たい)。
//   - 自動 = 受け子が Stake の画面から読んでマスター経由で届けた数字 (rg_wallet_snapshots)。BET を動かしている間だけ届く。
//   - 手入力 = 会員が自分で入れた数字 (rg_members.settings.manual_balance)。表示のためだけ。精算・資産の計算には使わない。
//   新しい方を出し、いつの時点かを必ず添える。
export type BalanceSource = 'auto' | 'manual'
export type ShownBalance = { amount: number; currency: string; at: string; source: BalanceSource; stale: boolean } | null
export type ManualBalance = { amount: number; currency: string; at: string }

export const STALE_MIN = 60 // これより古い数字には「最新ではありません」を添える

export function readManual(settings: Record<string, unknown> | null | undefined): ManualBalance | null {
  const m = (settings || {})['manual_balance'] as Record<string, unknown> | undefined
  if (!m) return null
  const amount = Number(m.amount)
  const at = String(m.at || '')
  if (!isFinite(amount) || !at || Number.isNaN(new Date(at).getTime())) return null
  return { amount, currency: String(m.currency || ''), at }
}

export function pickBalance(
  auto: { balance: number | null | undefined; currency?: string; at?: string | null } | null | undefined,
  manual: ManualBalance | null,
  nowMs: number = Date.now(),
): ShownBalance {
  const a = auto && auto.balance != null && isFinite(Number(auto.balance)) && auto.at
    ? { amount: Number(auto.balance), currency: String(auto.currency || ''), at: String(auto.at), source: 'auto' as const }
    : null
  const m = manual ? { ...manual, source: 'manual' as const } : null
  const pick = a && m ? (new Date(m.at).getTime() > new Date(a.at).getTime() ? m : a) : a || m
  if (!pick) return null
  return { ...pick, stale: nowMs - new Date(pick.at).getTime() > STALE_MIN * 60_000 }
}

// 日本時間の「M/D HH:MM」
export function fmtJstAt(iso: string): string {
  const t = new Date(new Date(iso).getTime() + 9 * 3600_000)
  return `${t.getUTCMonth() + 1}/${t.getUTCDate()} ${String(t.getUTCHours()).padStart(2, '0')}:${String(t.getUTCMinutes()).padStart(2, '0')}`
}

export function balanceNote(b: NonNullable<ShownBalance>): string {
  return `${fmtJstAt(b.at)} 時点 · ${b.source === 'manual' ? '手で入れた数字' : 'PC のアプリから'}`
}
