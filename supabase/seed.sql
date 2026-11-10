-- Phase 2 B1 seed: disposable test identities for the local stack only (applied by `supabase start` and
-- `db reset`; never applied to a hosted project). No real person, no usable password: the accounts have no
-- password (an empty encrypted password cannot sign in) and use the reserved example.test domain.
-- B2 will add their member and profile rows when those tables exist.
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token
) values
  ('00000000-0000-0000-0000-000000000000', 'b1000000-0000-4000-8000-000000000001', 'authenticated',
   'authenticated', 'seed-member-a@example.test', '', now(),
   '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', 'b1000000-0000-4000-8000-000000000002', 'authenticated',
   'authenticated', 'seed-member-b@example.test', '', now(),
   '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '')
on conflict (id) do nothing;
