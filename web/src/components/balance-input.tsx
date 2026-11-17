'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { setManualBalance } from '@/app/(app)/actions'

// 残高を手で入れる欄 (2026-11-17)。Stake で見た残高をそのまま入れる。表示のためだけ。
export function BalanceInput({ hasManual }: { hasManual: boolean }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [val, setVal] = useState('')
  const [msg, setMsg] = useState('')
  const [pending, start] = useTransition()

  function save(v: string) {
    setMsg('')
    start(async () => {
      const r = await setManualBalance(v)
      if (!r.ok) return setMsg(r.error || 'うまくいきませんでした')
      setMsg(v === '' ? '手で入れた残高を消しました。' : '保存しました。')
      setVal('')
      setOpen(false)
      router.refresh()
    })
  }

  if (!open) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginTop: 10 }}>
        <button type="button" className="rg-btn-sub rg-btn-sm" onClick={() => setOpen(true)}>残高を手で入れる</button>
        {msg && <span className="sub" style={{ fontSize: 12 }}>{msg}</span>}
      </div>
    )
  }
  return (
    <form
      onSubmit={(e) => { e.preventDefault(); if (val.trim()) save(val) }}
      style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 10 }}
    >
      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <span className="rg-label">Stake で見た今の残高</span>
        <input id="manual-balance" className="rg-input" inputMode="decimal" placeholder="例: 1200.50" value={val} onChange={(e) => setVal(e.target.value)} autoFocus />
      </label>
      <span className="sub" style={{ fontSize: 11, lineHeight: 1.6 }}>見るためだけの数字です。精算や資産の計算には使いません。PC のアプリで BET を動かすと、新しい方の数字が出ます。</span>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button className="rg-btn rg-btn-sm" disabled={pending || !val.trim()}>{pending ? '保存しています…' : '保存する'}</button>
        <button type="button" className="rg-btn-sub rg-btn-sm" onClick={() => { setOpen(false); setMsg('') }}>やめる</button>
        {hasManual && <button type="button" className="rg-btn-sub rg-btn-sm" disabled={pending} onClick={() => save('')}>手で入れた数字を消す</button>}
      </div>
      {msg && <span className="sub" style={{ fontSize: 12 }}>{msg}</span>}
    </form>
  )
}
