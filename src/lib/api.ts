import { createClient } from '@supabase/supabase-js'
import { SUPABASE_ANON_KEY, SUPABASE_URL } from './env'

// db.schema points every query and rpc at stash.*, so nothing here can reach the
// workshop app's tables by accident.
export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  db: { schema: 'stash' },
  auth: { persistSession: true, autoRefreshToken: true },
})

export type Goal = {
  id: string
  name: string
  icon: string
  kind: 'target' | 'open'
  target_cents: number | null
  start_date: string
  target_date: string | null
  frequency: 'daily' | 'weekly'
  pay_day: number | null
  min_cents: number
  max_cents: number
  status: 'active' | 'paused' | 'completed' | 'archived'
  reveal_date: string | null
  created_at: string
}

export type HomeRow = {
  goal_id: string
  name: string
  icon: string
  frequency: 'daily' | 'weekly'
  amount_cents: number | null
  due_today: boolean
  period_id: string | null
  period_status: 'due' | 'transferred' | 'missed' | null
  next_due: string | null
  proof_status: 'verified' | 'unverified' | null
  payments_left: number
  reach_at_max: number
  reachable: boolean
  target_cents: number | null
  target_date: string | null
  max_cents: number
  kind: 'target' | 'open'
}

export type Settings = {
  user_id: string
  currency: string
  haptics: boolean
  reminders_enabled: boolean
  reminder_time: string
  timezone: string
  onboarded: boolean
}

export async function loadSettings(): Promise<Settings | null> {
  const { data, error } = await supabase.from('settings').select('*').maybeSingle()
  if (error) throw error
  return (data as Settings) ?? null
}

export async function saveSettings(patch: Partial<Settings>): Promise<void> {
  const { data: userData } = await supabase.auth.getUser()
  const user_id = userData.user?.id
  if (!user_id) throw new Error('not signed in')
  const { error } = await supabase.from('settings').upsert({ user_id, ...patch }, { onConflict: 'user_id' })
  if (error) throw error
}

export async function homeState(): Promise<HomeRow[]> {
  const { data, error } = await supabase.rpc('home_state')
  if (error) throw error
  return (data as HomeRow[]) ?? []
}

export async function confirmPeriods(ids: string[]): Promise<number> {
  const { data, error } = await supabase.rpc('confirm_periods', { p_period_ids: ids })
  if (error) throw error
  return (data as number) ?? 0
}

// Confirming with more on top: the drawn amount is the floor, and what he
// actually transferred is what the reveal counts.
export async function confirmPeriodsRaised(ids: string[], amounts: number[]): Promise<number> {
  const { data, error } = await supabase.rpc('confirm_periods_raised', { p_period_ids: ids, p_amounts: amounts })
  if (error) throw error
  return (data as number) ?? 0
}

// Confirming through the gate: the database rolls the dice on each payment. A
// payment that comes back needs_proof was NOT confirmed and now waits on proof.
export type GatedConfirm = { period_id: string; needs_proof: boolean }

export async function confirmPeriodsGated(ids: string[], amounts: number[]): Promise<GatedConfirm[]> {
  const { data, error } = await supabase.rpc('confirm_periods_gated', { p_period_ids: ids, p_amounts: amounts })
  if (error) throw error
  return (data as GatedConfirm[]) ?? []
}

export async function streakCount(): Promise<number> {
  const { data, error } = await supabase.rpc('streak')
  if (error) throw error
  return (data as number) ?? 0
}

export type SpotCheck = { id: string; period_id: string; status: string }

export async function pendingCheck(periodId: string): Promise<SpotCheck | null> {
  const { data, error } = await supabase
    .from('spot_checks')
    .select('id, period_id, status')
    .eq('period_id', periodId)
    .eq('status', 'pending')
    .maybeSingle()
  if (error) throw error
  return (data as SpotCheck) ?? null
}

// The proof photo goes to his own folder in a private bucket, named after the
// payment so a check can always be traced back to what it was proving.
export async function uploadProof(periodId: string, photo: Blob): Promise<string> {
  const { data: userData } = await supabase.auth.getUser()
  const userId = userData.user?.id
  if (!userId) throw new Error('not signed in')
  const ext = photo.type.includes('png') ? 'png' : 'jpg'
  const path = `${userId}/${periodId}.${ext}`
  const { error } = await supabase.storage.from('stash-proofs').upload(path, photo, { upsert: true, contentType: photo.type })
  if (error) throw error
  return path
}

export async function resolveCheck(
  checkId: string,
  proofPath: string | null,
  readAmount: number | null,
  readDate: string | null,
  matched: boolean,
  verified: boolean,
): Promise<void> {
  const { error } = await supabase.rpc('resolve_spot_check', {
    p_check: checkId,
    p_proof_path: proofPath,
    p_read_amount: readAmount,
    p_read_date: readDate,
    p_matched: matched,
    p_verified: verified,
  })
  if (error) throw error
}

export async function undoConfirm(ids: string[]): Promise<number> {
  const { data, error } = await supabase.rpc('undo_confirm', { p_period_ids: ids })
  if (error) throw error
  return (data as number) ?? 0
}

export async function listGoals(): Promise<Goal[]> {
  const { data, error } = await supabase.from('goals').select('*').order('created_at', { ascending: true })
  if (error) throw error
  return (data as Goal[]) ?? []
}

export async function revealGoal(goalId: string) {
  const { data, error } = await supabase.rpc('reveal', { p_goal_id: goalId })
  if (error) throw error
  return (data as unknown[])[0] as {
    name: string; target_cents: number | null; saved_cents: number; difference_cents: number | null
    payments_completed: number; payments_missed: number; duration_days: number; reveal_date: string | null
  } | undefined
}

export function money(cents: number, currency = 'AUD'): string {
  return new Intl.NumberFormat('en-AU', { style: 'currency', currency, minimumFractionDigits: 2 }).format(cents / 100)
}

// ---------- goal maths ----------

export const ICONS = ['target', 'beach', 'car', 'gift', 'shield', 'wallet'] as const

// Opportunities between two dates on the goal's real schedule - never 52 a year.
export function scheduledPayments(start: string, end: string, freq: 'daily' | 'weekly', payDay: number | null): number {
  const s = new Date(start + 'T00:00:00')
  const e = new Date(end + 'T00:00:00')
  if (e < s) return 0
  const days = Math.round((e.getTime() - s.getTime()) / 86400000) + 1
  if (freq === 'daily') return days
  let n = 0
  for (let i = 0; i < days; i++) {
    const d = new Date(s.getTime() + i * 86400000)
    if (d.getDay() === payDay) n++
  }
  return n
}

export function expectedAverage(targetCents: number, opportunities: number): number {
  if (opportunities <= 0) return 0
  return Math.round(targetCents / opportunities)
}

// A uniform range whose midpoint is the expected average: min = avg/2, max = avg*1.5
// is the brief's own example ($13.70 average -> $1.00 to $26.40 is roughly 0.07x to 1.93x).
export function recommendedRange(targetCents: number, opportunities: number): { min: number; max: number } {
  const avg = expectedAverage(targetCents, opportunities)
  const min = Math.max(100, Math.round((avg * 0.073) / 100) * 100)
  const max = Math.max(min + 100, Math.round((avg * 1.927) / 100) * 100)
  return { min, max }
}

export type GoalInput = {
  name: string
  icon: string
  kind: 'target' | 'open'
  target_cents: number | null
  start_date: string
  target_date: string | null
  frequency: 'daily' | 'weekly'
  pay_day: number | null
  min_cents: number
  max_cents: number
}

export async function createGoal(input: GoalInput): Promise<string> {
  const { data: userData } = await supabase.auth.getUser()
  const user_id = userData.user?.id
  if (!user_id) throw new Error('not signed in')
  const { data, error } = await supabase
    .from('goals')
    .insert({ ...input, user_id, reveal_date: input.kind === 'open' ? null : input.target_date })
    .select('id')
    .single()
  if (error) throw error
  return (data as { id: string }).id
}

export async function updateGoal(id: string, patch: Partial<GoalInput> & { status?: Goal['status'] }): Promise<void> {
  const { error } = await supabase.from('goals').update(patch).eq('id', id)
  if (error) throw error
}

export async function deleteGoal(id: string): Promise<void> {
  const { error } = await supabase.from('goals').delete().eq('id', id)
  if (error) throw error
}

// Activity never asks for amounts. The database would refuse anyway - the amount
// column is not readable by the app - but asking for named columns keeps it honest.
export type ActivityRow = {
  id: string
  goal_id: string
  period_start: string
  period_end: string
  status: 'due' | 'transferred' | 'missed'
  confirmed_at: string | null
}

export async function listActivity(limit = 200): Promise<ActivityRow[]> {
  const { data, error } = await supabase
    .from('periods')
    .select('id, goal_id, period_start, period_end, status, confirmed_at')
    .order('period_start', { ascending: false })
    .limit(limit)
  if (error) throw error
  return (data as ActivityRow[]) ?? []
}

// A streak counts consecutive scheduled payments that were confirmed. A period
// that was never scheduled (a paused goal, a day before the start) cannot break it,
// because it is not in the list at all.
export function streaks(rows: ActivityRow[]): { current: number; longest: number } {
  const ordered = [...rows].sort((a, b) => (a.period_start < b.period_start ? 1 : -1))
  let longest = 0
  let run = 0
  for (const r of ordered) {
    if (r.status === 'transferred') {
      run++
      longest = Math.max(longest, run)
    } else {
      run = 0
    }
  }
  let current = 0
  for (const r of ordered) {
    if (r.status === 'transferred') current++
    else break
  }
  return { current, longest }
}

export async function archiveGoal(id: string): Promise<void> {
  const { error } = await supabase.from('goals').update({ status: 'archived' }).eq('id', id)
  if (error) throw error
}

// Deleting goals cascades to their payments in the database, so this is the one
// honest way to wipe everything without leaving orphan rows.
export async function deleteAllData(): Promise<void> {
  const { data: userData } = await supabase.auth.getUser()
  const user_id = userData.user?.id
  if (!user_id) throw new Error('not signed in')
  const { error } = await supabase.from('goals').delete().eq('user_id', user_id)
  if (error) throw error
}
