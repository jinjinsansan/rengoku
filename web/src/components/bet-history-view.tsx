import Link from 'next/link'
import { fmtJst } from '@/lib/jst'
import { pnlClass, signedUsd, usd } from '@/lib/money'
import { winRate, type Totals } from '@/lib/bet-history'
import { Card, Stat } from '@/components/card'

// BET 履歴の見た目 (2026-12-17)。数字は page.tsx が DB から集めて渡す。ここは描くだけ。

export type BetRow = { occurred_at: string; table_name: string | null; side: string | null; amount: number | null; outcome: string | null; pnl: number | null }
export type GroupRow = { href: string; label: string; bets: number; pnl: number; rate?: string }

export type BetHistoryProps = {
  chips: { href: string; label: string; on: boolean }[]
  /** 月の ◀ 2026年11月 ▶。prev/next が null なら押せない。 */
  monthNav?: { label: string; prev: string | null; next: string | null }
  /** 日を見ている時の「← 2026年11月」 */
  back?: { href: string; label: string }
  heroJa: string
  heroAside?: string
  totals: Totals
  groups?: { en: string; ja: string; aside?: string; rows: GroupRow[]; empty: string }
  bets?: { rows: BetRow[]; total: number }
  note?: string
}

export function BetHistoryView(p: BetHistoryProps) {
  const t = p.totals
  return (
    <div className="rg-stack">
      <div className="rg-chips" style={{ marginBottom: 0 }}>
        {p.chips.map((c) => (
          <Link key={c.href} href={c.href} className={'rg-chip' + (c.on ? ' on' : '')}>{c.label}</Link>
        ))}
      </div>

      {p.monthNav && (
        <div className="rg-monthnav">
          {p.monthNav.prev ? (
            <Link href={`/bets?m=${p.monthNav.prev}`} className="rg-monthnav-btn" aria-label="前の月">◀</Link>
          ) : (
            <span className="rg-monthnav-btn off" aria-hidden>◀</span>
          )}
          <span className="rg-monthnav-label">{p.monthNav.label}</span>
          {p.monthNav.next ? (
            <Link href={`/bets?m=${p.monthNav.next}`} className="rg-monthnav-btn" aria-label="次の月">▶</Link>
          ) : (
            <span className="rg-monthnav-btn off" aria-hidden>▶</span>
          )}
        </div>
      )}

      {p.back && (
        <div className="rg-chips" style={{ marginBottom: 0 }}>
          <Link href={p.back.href} className="rg-chip">← {p.back.label} に戻る</Link>
        </div>
      )}

      <Card tone="hero" en="TOTAL" ja={p.heroJa} aside={p.heroAside}>
        <div className={'rg-hero-num ' + pnlClass(t.pnl)} style={{ fontSize: 56 }}>{signedUsd(t.pnl)}</div>
        <div className="rg-sep" />
        <div className="rg-stats">
          <Stat label="ローリング">{usd(t.rolling)}</Stat>
          <Stat label="BET 回数">{t.bets.toLocaleString('en-US')}</Stat>
          <Stat label="勝率">{winRate(t)}%</Stat>
        </div>
      </Card>

      {p.groups && (
        <Card en={p.groups.en} ja={p.groups.ja} aside={p.groups.aside}>
          {p.groups.rows.length === 0 && <p className="sub">{p.groups.empty}</p>}
          {p.groups.rows.map((g) => (
            <Link key={g.href} href={g.href} className="rg-row">
              <span className="num">{g.label}</span>
              <span className="sub" style={{ fontSize: 12, flex: 1, textAlign: 'right' }}>
                <span className="num">{g.bets.toLocaleString('en-US')}</span> 回
                {g.rate !== undefined && <> · 勝率 <span className="num">{g.rate}</span>%</>}
              </span>
              <span className={'num ' + pnlClass(g.pnl)} style={{ fontSize: 17, minWidth: 92, textAlign: 'right' }}>{signedUsd(g.pnl)}</span>
            </Link>
          ))}
        </Card>
      )}

      {p.bets && (
        <Card
          en="BETS"
          ja="1 回ずつ"
          aside={p.bets.total > p.bets.rows.length ? `新しい ${p.bets.rows.length} 件 / ${p.bets.total.toLocaleString('en-US')} 件` : `${p.bets.total} 件`}
        >
          {p.bets.rows.length === 0 && <p className="sub">この期間の BET はありません</p>}
          {p.bets.rows.map((b, i) => (
            <div key={i} className="rg-row" style={{ fontSize: 12 }}>
              <span className="num sub" style={{ width: 86 }}>{fmtJst(b.occurred_at)}</span>
              <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{b.table_name}</span>
              <span className="num">{String(b.side || '').slice(0, 1).toUpperCase()} {usd(b.amount)}</span>
              <span className={'num ' + (b.outcome === 'push' ? 'draw' : pnlClass(b.pnl))} style={{ width: 64, textAlign: 'right', fontSize: 15 }}>
                {b.outcome === 'push' ? '±0' : signedUsd(b.pnl)}
              </span>
            </div>
          ))}
        </Card>
      )}

      {p.note && <p className="sub" style={{ fontSize: 12 }}>{p.note}</p>}
    </div>
  )
}
