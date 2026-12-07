import { requireStaff } from '@/lib/member'
import { createAdminClient } from '@/lib/supabase/admin'
import { jstDate } from '@/lib/jst'
import { addMember, updateMember } from '../actions'
import { buildMemberViews, loadLive, type StatusRow } from '@/lib/admin-live'
import { AdminMembersView, type Member } from '@/components/admin-members'

// 会員の管理: 一覧・受け子の状態・肩書きと称号。役割とマスター画面の権限はオーナーだけが変えられる。
// 見た目は components/admin-members.tsx、まとめ方 (今の受け子 / 古い受け子・注意・並び順) は lib/admin-live.ts。
export default async function AdminMembers() {
  const { member: me } = await requireStaff()
  const admin = createAdminClient()
  const { data: members } = await admin.from('rg_members').select('*').order('joined_at')
  const uids = (members || []).map((m) => m.user_id)
  const none = ['00000000-0000-0000-0000-000000000000']
  const [{ data: profiles }, { data: rs }, { data: due }, live] = await Promise.all([
    admin.from('profiles').select('id, email').in('id', uids.length ? uids : none),
    admin.from('receiver_status').select('user_id, executor_id, last_seen_at, engine_running, engine_sha, app_version, product').in('user_id', uids.length ? uids : none),
    admin.from('rg_daily_charges').select('user_id').eq('status', 'due').in('user_id', uids.length ? uids : none),
    loadLive(),
  ])
  const today = jstDate()
  const views = buildMemberViews((members || []) as Member[], (rs || []) as StatusRow[], live, (due || []).map((d) => d.user_id), today)
  const emails = Object.fromEntries((profiles || []).map((p) => [p.id, p.email || '']))
  return (
    <AdminMembersView views={views} emails={emails} master={live.get('__master__')} today={today} owner={me.role === 'owner'} addMember={addMember} updateMember={updateMember} />
  )
}
