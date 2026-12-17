-- Rengoku 002: BET 履歴の合計を DB の中で数える (2026-12-17)
--
-- なぜ: 履歴の画面は BET を 1 件ずつ読んでから合計していた。Supabase の REST は 1 回に 1,000 件までしか
--   返さない (12/17 に 5,000 件を頼んで 1,000 件だけ返るのを確かめた) ので、1,000 件を超える期間は合計が
--   少なく出る。月ごとの一覧を作るにあたり、合計は DB で数えて、画面は数行だけ受け取る。
--
-- 使い方: rg_bet_summary(会員, 始め, 終わり(含まない), 'month' | 'day')
--   日本時間の月 (YYYY-MM) か日 (YYYY-MM-DD) ごとに、回数・勝ち・負け・引分・損益・ローリングを返す。新しい順。
--   入会日より前を出さない区切りは画面の側 (始めを入会日に寄せる) で行う。
--
-- 権限: 画面はサーバーの service_role で呼ぶ。会員のブラウザ (anon / authenticated) からは呼べないようにする
--   (呼べると他人の user_id で合計を読めてしまう)。
-- 戻し方: drop function if exists public.rg_bet_summary(uuid, timestamptz, timestamptz, text);
--
-- 表は変えない。読むだけの関数を 1 つ足すだけ。

create or replace function public.rg_bet_summary(
  p_user uuid,
  p_from timestamptz,
  p_to timestamptz,
  p_unit text default 'day'
)
returns table (
  bucket text,
  bets bigint,
  wins bigint,
  losses bigint,
  ties bigint,
  pnl numeric,
  rolling numeric
)
language sql
stable
security invoker
set search_path = public
as $$
  select
    to_char(b.occurred_at at time zone 'Asia/Tokyo', case when p_unit = 'month' then 'YYYY-MM' else 'YYYY-MM-DD' end) as bucket,
    count(*) as bets,
    count(*) filter (where b.outcome = 'win') as wins,
    count(*) filter (where b.outcome = 'lose') as losses,
    count(*) filter (where b.outcome is distinct from 'win' and b.outcome is distinct from 'lose') as ties,
    coalesce(sum(b.pnl), 0) as pnl,
    coalesce(sum(b.amount), 0) as rolling
  from public.receiver_bets b
  where b.user_id = p_user
    and b.occurred_at >= p_from
    and b.occurred_at < p_to
  group by 1
  order by 1 desc
$$;

revoke all on function public.rg_bet_summary(uuid, timestamptz, timestamptz, text) from public, anon, authenticated;
grant execute on function public.rg_bet_summary(uuid, timestamptz, timestamptz, text) to service_role;
