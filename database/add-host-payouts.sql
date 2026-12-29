-- Hosts and payouts. Guests pay the InCA Homes payment methods; the admin keeps
-- a percentage of each paid booking and pays the host the rest.

-- Site-wide settings the admin fills in, such as the percentage kept.
-- No RLS policies: only the server (service role) reads or writes it.
create table if not exists public.site_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.site_settings enable row level security;

-- The percentage in force when the payment was confirmed, so a later change
-- of the setting doesn't change what's owed on old bookings.
alter table public.bookings add column if not exists commission_percent numeric(5,2);
-- When the admin paid the host their share of this booking.
alter table public.bookings add column if not exists host_paid_at timestamptz;

-- Set when the admin approves a host's first listing. After that the host's
-- new listings show to guests without waiting.
alter table public.users add column if not exists host_approved_at timestamptz;
