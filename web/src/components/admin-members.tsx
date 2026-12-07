// 管理画面: 会員の一覧の見た目 (2026-12-07)。データベースに触らない (見本のデータでも描ける)。
// 会員は 1 人 1 行にたたむ。動いていない受け子と値の無い行は出さない。要確認の会員を上に並べる。
import Link from 'next/link'
import { fmtJst } from '@/lib/jst'
import { Card, Stat } from '@/components/card'
import { modeLabel, summarize, type LiveRow, type MemberView, type RecvView } from '@/lib/admin-live'
import { LivePanel } from '@/components/admin-live'
import { pnlClass, signedUsd, usd } from '@/lib/money'
import { fmtBalance } from '@/lib/wallet-core'

const ROLE_JA: Record<string, string> = { owner: 'オーナー', staff: '運営', member: '会員' }

export type Member = {
  user_id: string
  display_name: string | null
  role: string
  can_master: boolean | null
  joined_at: string
  staff_label: string | null
  title: string | null
}

/** たたんだ行に出す、受け子 1 台の 1 行: ● 名前 · 残高 · 今日の損益 */
function RecvLine({ r }: { r: RecvView }) {
  return (
    <div className="rg-mrow">
      <span className={'rg-online grow' + (r.online ? '' : ' off')}><i />{r.executor_id}{!r.online && <span className="faint"> · 最後 {fmtJst(r.last_seen_at)}</span>}</span>
      {r.live && r.live.balance != null && <span className="num">{fmtBalance(r.live.balance, r.live.currency || '')}</span>}
      {r.todayPnl != null && <span className={'num ' + pnlClass(r.todayPnl)} style={{ width: 76, textAlign: 'right' }}>{signedUsd(r.todayPnl)}</span>}
    </div>
  )
}

type Act = (fd: FormData) => void | Promise<void>

export function AdminMembersView({
  views, emails, master, today, owner, addMember, updateMember,
}: {
  views: MemberView<Member>[]; emails: Record<string, string>; master?: LiveRow; today: string; owner: boolean; addMember?: Act; updateMember?: Act
}) {
  const sum = summarize(views)
  return (
    <div className="rg-stack">
      <div className="rg-chips" style={{ marginBottom: 0 }}>
        <Link href="/admin" className="rg-chip">‹ 管理者画面</Link>
        <span className="rg-chip on">会員 {views.length} 人</span>
      </div>

      <Card tone="hero" en="NOW" ja="今の様子">
        <div className="rg-stats">
          <Stat label="通信中">{sum.onlineReceivers} 台<span className="faint" style={{ fontSize: 11 }}> / {sum.onlineMembers} 人</span></Stat>
          <Stat label="残高の合計">{sum.balanceUsd == null ? '-' : usd(sum.balanceUsd)}</Stat>
          <Stat label="今日の損益"><span className={pnlClass(sum.todayPnl)}>{sum.todayPnl == null ? '-' : signedUsd(sum.todayPnl)}</span></Stat>
        </div>
        <div className="rg-sep" />
        <div className="rg-stats two">
          <Stat label="未払い">{sum.due} 件<span className="faint" style={{ fontSize: 11 }}> / {sum.dueMembers} 人</span></Stat>
          <Stat label="注意"><span style={{ color: sum.warns ? 'var(--rg-w-warn)' : undefined }}>{sum.warns} 件</span></Stat>
        </div>
        {master && (
          <>
            <div className="rg-sep" />
            <div style={{ fontSize: 12, lineHeight: 1.8 }}>
              <span className="faint">マスター</span> {modeLabel(master.money)}
              {Number(master.money.next_amount || 0) > 0 && <> · 次 <span className="num">{usd(Number(master.money.next_amount))}</span></>}
              {' '}· セッション <span className={'num ' + pnlClass(Number(master.money.session_pnl || 0))}>{signedUsd(Number(master.money.session_pnl || 0))}</span>
              <span className="faint"> · 勝-負-分 {master.money.wins ?? 0}-{master.money.losses ?? 0}-{master.money.ties ?? 0}</span>
            </div>
          </>
        )}
        <p className="faint" style={{ fontSize: 10, margin: '8px 0 0' }}>残高と損益は、通信中か 3 日以内に動いた受け子の合計です (ドル建てだけ)。会員を押すとくわしく開きます。</p>
      </Card>

      {views.map((v) => {
        const m = v.member
        const email = emails[m.user_id] || ''
        return (
          <details key={m.user_id} className={'rg-card rg-fold' + (v.due || v.warns ? ' strong' : '')}>
            <summary>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
                <span className="rg-fold-mark">▶</span>
                <span className="mincho" style={{ fontWeight: 700, fontSize: 15 }}>{m.display_name || '(名前なし)'}</span>
                <span className={'rg-badge ' + (m.role === 'owner' ? 'maintenance' : m.role === 'staff' ? 'report' : 'general')}>{ROLE_JA[m.role]}</span>
                {m.can_master && <span className="rg-badge event">マスター</span>}
                {v.due > 0 && <span className="win" style={{ fontSize: 12, marginLeft: 'auto' }}>未払い {v.due} 件</span>}
              </div>
              <div style={{ marginTop: 6 }}>
                {v.active.map((r) => <RecvLine key={r.executor_id} r={r} />)}
                {v.active.length === 0 && (
                  <div className="faint" style={{ fontSize: 12 }}>
                    動いている受け子はありません{v.lastSeen ? ` (最後の通信 ${fmtJst(v.lastSeen)})` : ''}
                  </div>
                )}
                {v.active.flatMap((r) => r.warns.map((w) => (
                  <div key={r.executor_id + w} style={{ fontSize: 12, color: 'var(--rg-w-warn)', padding: '2px 0' }}>⚠ {r.executor_id}: {w}</div>
                )))}
              </div>
            </summary>

            <div className="rg-fold-body">
              <div className="faint" style={{ fontSize: 11 }}>{email} · 入会 <span className="num">{String(m.joined_at).slice(0, 10)}</span></div>

              {/* 止まっていて出す中身が無い受け子は、上の 1 行だけ (ここでは繰り返さない) */}
              {v.active.filter((r) => r.online || (r.live && (r.live.balance != null || r.todayBets > 0))).map((r) => (
                <div key={r.executor_id} style={{ marginTop: 10 }}>
                  <div className={'rg-online' + (r.online ? '' : ' off')}>
                    <i />{r.executor_id} · {r.online ? '通信中' : `最後の通信 ${fmtJst(r.last_seen_at)}`}
                    {r.engine_sha && <span className="faint"> · engine <span className="num">{r.engine_sha.slice(0, 8).toUpperCase()}</span></span>}
                  </div>
                  {/* 注意は上の行に出しているので、ここでは繰り返さない。止まっていて残高も今日の BET も無い受け子は 1 行だけ。 */}
                  {r.live && (r.online || r.live.balance != null || r.todayBets > 0) && <LivePanel r={r.live} today={today} />}
                  {!r.live && r.online && <p className="faint" style={{ fontSize: 11, margin: '4px 0 0' }}>マスターからのお金の状態は届いていません (田辺版の受け子だけ出ます)。</p>}
                </div>
              ))}

              {v.old.length > 0 && (
                <details className="rg-fold" style={{ marginTop: 10 }}>
                  <summary className="faint" style={{ fontSize: 12 }}><span className="rg-fold-mark">▶</span> 古い受け子 {v.old.length} 台 (3 日より前)</summary>
                  <div style={{ marginTop: 4 }}>
                    {v.old.map((r) => (
                      <div key={r.executor_id} className="rg-mrow faint">
                        <span className="grow">{r.executor_id}{r.movedTo ? ` (今は ${r.movedTo} で動いている)` : ''}</span>
                        <span className="num">最後 {fmtJst(r.last_seen_at)}</span>
                      </div>
                    ))}
                  </div>
                </details>
              )}

              <Link href={`/admin/members/${m.user_id}`} className="win" style={{ display: 'inline-block', fontSize: 12, marginTop: 12 }}>くわしく (BET の履歴・精算・資産・古い受け子のお金の状態) ›</Link>

              <details className="rg-fold" style={{ marginTop: 10 }}>
                <summary className="win" style={{ fontSize: 12 }}><span className="rg-fold-mark">▶</span> 編集する</summary>
                <form action={updateMember} className="rg-stack" style={{ marginTop: 10 }}>
                  <input type="hidden" name="user_id" value={m.user_id} />
                  <label><span className="rg-label">肩書き (運営のみ表示)</span><input name="staff_label" className="rg-input" defaultValue={m.staff_label || ''} maxLength={24} /></label>
                  <label><span className="rg-label">称号</span><input name="title" className="rg-input" defaultValue={m.title || ''} maxLength={24} /></label>
                  {owner && (
                    <>
                      <label>
                        <span className="rg-label">役割</span>
                        <select name="role" className="rg-input" defaultValue={m.role}>
                          <option value="member">会員</option>
                          <option value="staff">運営</option>
                          <option value="owner">オーナー</option>
                        </select>
                      </label>
                      <label style={{ fontSize: 13 }}><input type="checkbox" name="can_master" defaultChecked={!!m.can_master} /> ダッシュボードにマスター画面のボタンを出す</label>
                    </>
                  )}
                  <button className="rg-btn-sub rg-btn-sm">保存する</button>
                </form>
              </details>
            </div>
          </details>
        )
      })}

      {owner && (
        <Card en="ADD" ja="bafather.uk の会員を加える">
          <form action={addMember} style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 8 }}>
            <input name="email" type="email" className="rg-input" placeholder="メールアドレス" required />
            <button className="rg-btn rg-btn-sm" style={{ padding: '0 16px' }}>加える</button>
          </form>
          <p className="faint" style={{ fontSize: 11, marginBottom: 0 }}>加えると、bafather.uk 側の課金は自動で「無料・0%」になります (Rengoku のチャージで精算するため)。</p>
        </Card>
      )}
    </div>
  )
}
