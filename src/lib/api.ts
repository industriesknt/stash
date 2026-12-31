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
  target_cents: number
  start_date: string
  target_date: string
  frequency: 'daily' | 'weekly'
  pay_day: number | null
  min_cents: number
  max_cents: number
  status: 'active' | 'paused' | 'completed' | 'archived'
  reveal_date: string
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
    name: string; target_cents: number; saved_cents: number; difference_cents: number
    payments_completed: number; payments_missed: number; duration_days: number; reveal_date: string
  } | undefined
}

export function money(cents: number, currency = 'AUD'): string {
  return new Intl.NumberFormat('en-AU', { style: 'currency', currency, minimumFractionDigits: 2 }).format(cents / 100)
}
