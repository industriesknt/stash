-- The app calls this with a plain integer day of week; accept both so a caller
-- never has to know the storage width.
create or replace function stash.scheduled_payments(p_start date, p_end date, p_freq text, p_pay_day int)
returns integer language sql immutable as $$
  select case
    when p_end < p_start then 0
    when p_freq = 'daily' then (p_end - p_start + 1)
    else (
      select count(*)::int from generate_series(p_start, p_end, interval '1 day') d
      where extract(dow from d)::int = p_pay_day
    )
  end;
$$;
grant execute on function stash.scheduled_payments(date, date, text, int) to authenticated;

-- keep one signature only, so callers never hit an ambiguous match
drop function if exists stash.scheduled_payments(date, date, text, smallint);
