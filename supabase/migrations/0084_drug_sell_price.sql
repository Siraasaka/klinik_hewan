alter table public.drugs
  add column if not exists sell_price bigint check (sell_price is null or sell_price >= 0);
