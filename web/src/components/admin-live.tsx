// 管理画面: 受け子 1 台の「お金の状態」のパネル (2026-10-10)。見るだけ (変えるのはマスター画面)。
// 2026-12-07: 値が無い行 ($0.00・0 回) は出さない。注意は呼び出す側 (会員の一覧) がまとめて出す。
import { fmtJst } from '@/lib/jst'
import { pnlClass, signedUsd, usd } from '@/lib/money'
import { fmtBalance } from '@/lib/wallet-core'
import { isStale, modeLabel, type LiveRow } from '@/lib/admin-live'

function Row({ k, children, warn }: { k: string; children: React.ReactNode; warn?: boolean }) {
  return (
    <div style={{ display: 'flex', gap: 10, fontSize: 12, padding: '3px 0' }}>
      <span className="faint" style={{ width: 92, flex: 'none' }}>{k}</span>
      <span style={{ flex: 1, color: warn ? 'var(--rg-w-warn)' : undefined }}>{children}</span>
    </div>
  )
}

const KIND_JA: Record<string, string> = { win: '勝ち', lose: '負け', tie: '引き分け' }

/** today: 今日の日付 (JST)。マスターの「今日」の数字が別の日の分なら出さない。 */
export function LivePanel({ r, today, warns = [] }: { r: LiveRow; today?: string; warns?: string[] }) {
  const m = r.money || {}
  const bankroll = Number(m.bankroll || 0)
  const ratio = Number(m.ratio || 0)
  const unit = Number(m.unit || 0)
  const next = Number(m.next_amount || 0)
  const step = Number(m.step || 0)
  const games = Number(m.wins || 0) + Number(m.losses || 0) + Number(m.ties || 0)
  const sess = Number(m.session_pnl || 0)
  const t = !today || r.today?.date === today ? r.today : undefined
  const tBets = Number(t?.bets || 0)
  const hasToday = !!t && (t.pnl != null || tBets > 0)
  const quiet = !hasToday && games === 0 && sess === 0
  return (
    <div style={{ marginTop: 6, padding: '8px 10px', borderRadius: 8, border: '1px solid rgba(255,200,61,.18)', background: 'rgba(10,5,3,.35)' }}>
      {warns.map((w) => (
        <div key={w} style={{ fontSize: 12, color: 'var(--rg-w-warn)', padding: '2px 0' }}>⚠ {w}</div>
      ))}
      <Row k="Stake の残高"><span className="num" style={{ fontSize: 14 }}>{fmtBalance(r.balance ?? null, r.currency || '')}</span></Row>
      {hasToday && (
        <Row k="今日">
          <span className={'num ' + pnlClass(Number(t?.pnl || 0))}>{t?.pnl == null ? '-' : signedUsd(Number(t.pnl))}</span>
          <span className="faint"> · BET {tBets} 回{Number(t?.rolling || 0) > 0 && <> · ローリング <span className="num">{usd(Number(t?.rolling))}</span></>}</span>
        </Row>
      )}
      {(games > 0 || sess !== 0) && (
        <Row k="今のセッション">
          <span className={'num ' + pnlClass(sess)}>{signedUsd(sess)}</span>
          <span className="faint"> · 勝-負-分 {m.wins ?? 0}-{m.losses ?? 0}-{m.ties ?? 0}</span>
        </Row>
      )}
      {quiet && <div className="faint" style={{ fontSize: 12, padding: '3px 0' }}>今日はまだ BET していません</div>}
      <Row k="方式">{modeLabel(m)}</Row>
      {(bankroll > 0 || ratio > 0 || unit > 0) && (
        <Row k="元本 (設定)">
          {bankroll > 0 && <span className="num">{usd(bankroll)}</span>}
          <span className="faint">
            {ratio > 0 && <>{bankroll > 0 ? ' · ' : ''}倍率 {ratio.toFixed(2)}</>}
            {unit > 0 && <>{bankroll > 0 || ratio > 0 ? ' · ' : ''}1 段目 <span className="num">{usd(unit)}</span></>}
          </span>
        </Row>
      )}
      {(next > 0 || step > 0) && (
        <Row k="今の段・次の額">
          {step + 1} 段目 · 次 <span className="num">{usd(next)}</span>
          {m.last_kind && <span className="faint"> · 直前 {KIND_JA[m.last_kind] || m.last_kind} <span className="num">{usd(Number(m.last_amount || 0))}</span></span>}
        </Row>
      )}
      {m.seq_carry_in && (
        <Row k="SEQ 持ち越し">
          前のセッションまで <span className={'num ' + pnlClass(Number(m.seq_carry_in.pnl || 0))}>{signedUsd(Number(m.seq_carry_in.pnl || 0))}</span>
          <span className="faint"> · {m.seq_carry_in.count ?? 1} 回目{m.seq_carry_in.since ? ` · ${fmtJst(m.seq_carry_in.since)} から` : ''}</span>
        </Row>
      )}
      {m.cap_skips_today && m.cap_skips_today.count > 0 && m.cap_skips_today.last?.amount != null && (
        <Row k="上限の壁" warn>
          最後 {m.cap_skips_today.last.at ? fmtJst(m.cap_skips_today.last.at) : ''}: ${m.cap_skips_today.last.amount} が上限 ${m.cap_skips_today.last.cap} を超えた (残高 ${m.cap_skips_today.last.balance})
        </Row>
      )}
      {(r.table_name || isStale(r)) && (
        <div className="faint" style={{ fontSize: 10, marginTop: 4 }}>
          {r.table_name ? `卓 ${r.table_name}` : ''}{isStale(r) ? `${r.table_name ? ' · ' : ''}マスターの記録 ${fmtJst(r.pushed_at)} (古い)` : ''}
        </div>
      )}
    </div>
  )
}
