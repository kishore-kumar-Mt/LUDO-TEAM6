-- TEAM LUDO 6 — Guest-Based Multiplayer PostgreSQL Schema (NO Firebase / NO Passwords)
-- Run once in Supabase Dashboard -> SQL Editor -> New Query.
-- RLS is enabled on EVERY table with NO public access.
-- Only the Node.js backend accesses these tables using SUPABASE_SERVICE_ROLE_KEY.

create extension if not exists pgcrypto;

-- 1. Private rooms
create table if not exists public.rooms (
  code text primary key check (code ~ '^[A-Z0-9]{6}$'),
  status text not null check (status in ('lobby', 'playing', 'finished', 'closed')),
  mode text not null check (mode in ('4p', '6p')),
  host_player_id uuid,
  self_select_teams boolean not null default true,
  state_version int not null default 0,
  open_slots jsonb not null,
  game_state jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours')
);

create index if not exists idx_rooms_status on public.rooms (status);
create index if not exists idx_rooms_expires_at on public.rooms (expires_at);

-- 2. Guest players currently in a room (session token stored ONLY as SHA-256 hash)
create table if not exists public.room_players (
  room_code text not null references public.rooms(code) on delete cascade,
  player_id uuid not null,
  display_name text not null check (char_length(display_name) between 1 and 24),
  avatar text not null default '🎲',
  seat_index int check (seat_index between 0 and 5),
  team_id text check (team_id in ('A', 'B', 'C')),
  color text,
  is_host boolean not null default false,
  is_ready boolean not null default false,
  is_connected boolean not null default true,
  session_token_hash text not null,
  joined_at timestamptz not null default now(),
  disconnected_at timestamptz,
  primary key (room_code, player_id)
);

create unique index if not exists idx_room_players_unique_seat
  on public.room_players (room_code, seat_index)
  where seat_index is not null;

-- 3. Room chat messages (room-wide & team-only)
create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  room_code text not null references public.rooms(code) on delete cascade,
  channel text not null default 'room' check (channel in ('room', 'team')),
  team_id text check (team_id in ('A', 'B', 'C') or team_id is null),
  kind text not null default 'chat' check (kind in ('chat', 'system', 'reaction')),
  sender_id uuid,
  sender_name text not null,
  sender_color text,
  sender_avatar text,
  body text not null check (char_length(body) between 1 and 280),
  created_at timestamptz not null default now()
);

create index if not exists idx_chat_messages_room_created
  on public.chat_messages (room_code, created_at desc);

-- 4. Completed / ended matches
create table if not exists public.matches (
  id uuid primary key default gen_random_uuid(),
  room_code text not null,
  mode text not null check (mode in ('4p', '6p')),
  status text not null check (status in ('finished', 'ended_by_host', 'abandoned')),
  winning_team_id text check (winning_team_id in ('A', 'B', 'C') or winning_team_id is null),
  turn_count int not null default 0,
  duration_seconds int not null default 0,
  started_at timestamptz not null,
  ended_at timestamptz not null default now()
);

create index if not exists idx_matches_room_code on public.matches (room_code);
create index if not exists idx_matches_ended_at on public.matches (ended_at desc);

-- 5. Per-player match results
create table if not exists public.match_results (
  match_id uuid not null references public.matches(id) on delete cascade,
  player_id uuid not null,
  display_name text not null,
  avatar text not null default '🎲',
  seat_index int not null check (seat_index between 0 and 5),
  team_id text not null check (team_id in ('A', 'B', 'C')),
  color text not null,
  won boolean not null default false,
  captures int not null default 0,
  times_captured int not null default 0,
  tokens_finished int not null default 0,
  primary key (match_id, player_id)
);

-- Strict Row Level Security: zero direct browser/public access.
alter table public.rooms enable row level security;
alter table public.room_players enable row level security;
alter table public.chat_messages enable row level security;
alter table public.matches enable row level security;
alter table public.match_results enable row level security;

-- Grant backend service_role full access while revoking public roles.
grant usage on schema public to service_role;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
revoke all on all tables in schema public from anon, authenticated;
