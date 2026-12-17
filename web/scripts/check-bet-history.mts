// BET 履歴の日付の決まりを確かめる (2026-12-17)。実行: node scripts/check-bet-history.mts
import assert from 'node:assert/strict'
import {
  addMonths,
  clampMonth,
  clampRange,
  isDay,
  isMonth,
  joinDayJst,
  monthBounds,
  monthLabel,
  monthNav,
  sumBuckets,
  winRate,
} from '../src/lib/bet-history.ts'

// 月の足し引き (年をまたぐ)
assert.equal(addMonths('2026-12', 1), '2027-01')
assert.equal(addMonths('2026-01', -1), '2025-12')
assert.equal(addMonths('2026-11', -14), '2025-09')
assert.equal(monthLabel('2026-09'), '2026年9月')
assert.deepEqual(monthBounds('2026-12'), { from: '2026-12-01', to: '2027-01-01' })

// 入会日は日本時間: 10/08 18:09 UTC = 10/09 03:09 JST
assert.equal(joinDayJst('2026-10-08T18:09:09.353327+00:00'), '2026-10-09')

// 入会前を切る
assert.deepEqual(clampRange('2026-10-01', '2026-11-01', '2026-10-09', '2026-12-17'), { from: '2026-10-09', to: '2026-11-01' })
assert.equal(clampRange('2026-09-01', '2026-10-01', '2026-10-09', '2026-12-17'), null) // 入会前の月は空
assert.equal(clampRange('2026-10-08', '2026-10-09', '2026-10-09', '2026-12-17'), null) // 入会前日は空
assert.deepEqual(clampRange('2026-10-09', '2026-10-10', '2026-10-09', '2026-12-17'), { from: '2026-10-09', to: '2026-10-10' })
// 7 日が入会日をまたぐ (12/05 入会・今日 12/07)
assert.deepEqual(clampRange('2026-12-01', '2026-12-08', '2026-12-05', '2026-12-07'), { from: '2026-12-05', to: '2026-12-08' })
// 未来は今日まで
assert.deepEqual(clampRange('2026-12-01', '2027-01-01', '2026-10-09', '2026-12-17'), { from: '2026-12-01', to: '2026-12-18' })

// ◀▶
assert.deepEqual(monthNav('2026-12', '2026-10-09', '2026-12-17'), { prev: '2026-11', next: null })
assert.deepEqual(monthNav('2026-10', '2026-10-09', '2026-12-17'), { prev: null, next: '2026-11' })
assert.deepEqual(monthNav('2026-12', '2026-12-05', '2026-12-17'), { prev: null, next: null })

// URL の m を収める
assert.equal(clampMonth(undefined, '2026-10-09', '2026-12-17'), '2026-12')
assert.equal(clampMonth('2026-13', '2026-10-09', '2026-12-17'), '2026-12')
assert.equal(clampMonth('2026-09', '2026-10-09', '2026-12-17'), '2026-10')
assert.equal(clampMonth('2027-02', '2026-10-09', '2026-12-17'), '2026-12')
assert.equal(clampMonth('2026-11', '2026-10-09', '2026-12-17'), '2026-11')

assert.ok(isMonth('2026-11') && !isMonth('2026-1') && !isMonth('x'))
assert.ok(isDay('2026-02-28') && !isDay('2026-02-30') && !isDay('2026-11') && !isDay("2026-11-01'"))

// 合計
const t = sumBuckets([
  { key: 'a', bets: 2, wins: 1, losses: 1, ties: 0, pnl: 0.1, rolling: 1.1 },
  { key: 'b', bets: 3, wins: 1, losses: 1, ties: 1, pnl: 0.2, rolling: 2.2 },
])
assert.deepEqual(t, { bets: 5, wins: 2, losses: 2, ties: 1, pnl: 0.3, rolling: 3.3 })
assert.equal(winRate(t), '50.0')
assert.equal(winRate({ wins: 0, losses: 0 }), '-')

console.log('check-bet-history: all ok')
