// The Supabase URL and anon key are public by design: every record is protected
// by row level security in the database, not by hiding the key. stash. lives in
// its own schema in the same project as the workshop app, and that schema's
// rules are the only thing standing between the two.
export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL ?? 'https://bbsyabpzkeixddjtplqy.supabase.co'
export const SUPABASE_ANON_KEY =
  import.meta.env.VITE_SUPABASE_ANON_KEY ??
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJic3lhYnB6a2VpeGRkanRwbHF5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTg2ODQ3NjIsImV4cCI6MjExNDI2MDc2Mn0.8TaJyg3BC95aRkBZV5FfzNVgfAs4dvC3yVkWpjj8BvM'
