// M2c (Maaz): Edge Function `create-caller`
// Creates a caller's login (<username>@recovery.local) and their profiles row.
// Only an active admin may call it. The secret key never leaves the server.
//
// Deploy (with the CLI linked to the right project):
//   npx supabase functions deploy create-caller --no-verify-jwt
// "--no-verify-jwt" is needed because the platform's built-in check only understands
// the legacy keys; this function checks the caller's login itself (step 1 below).
//
// Called from the browser with:
//   supabase.functions.invoke('create-caller', { body: { username, full_name, password } })

import { createClient } from 'npm:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function reply(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

/** Reads a key from the new JSON key lists, falling back to the legacy variable. */
function readKey(listVar: string, legacyVar: string): string | undefined {
  try {
    const list = JSON.parse(Deno.env.get(listVar) ?? '{}') as Record<string, string>
    const key = list['default'] ?? Object.values(list)[0]
    if (key) return key
  } catch {
    // ignore and fall back
  }
  return Deno.env.get(legacyVar) ?? undefined
}

const USERNAME_RULE = /^[a-z0-9][a-z0-9_.]{2,29}$/ // 3–30 chars: lowercase letters, digits, _ and .

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return reply(405, { error: 'Use POST.' })

  const url = Deno.env.get('SUPABASE_URL')
  const publishableKey = readKey('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY')
  const secretKey = readKey('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !publishableKey || !secretKey) {
    return reply(500, { error: 'Server is missing its Supabase settings.' })
  }

  // 1. Who is calling? Use their own login token, so the database's is_admin() decides.
  const authHeader = req.headers.get('Authorization')
  if (!authHeader) return reply(401, { error: 'Please log in again.' })

  const asCaller = createClient(url, publishableKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data: isAdmin, error: adminError } = await asCaller.rpc('is_admin')
  if (adminError) return reply(401, { error: 'Please log in again.' })
  if (isAdmin !== true) return reply(403, { error: 'Only an admin can add callers.' })

  // 2. Check the form.
  let body: { username?: unknown; full_name?: unknown; password?: unknown }
  try {
    body = await req.json()
  } catch {
    return reply(400, { error: 'Bad request.' })
  }
  const username = String(body.username ?? '').trim().toLowerCase()
  const fullName = String(body.full_name ?? '').trim().slice(0, 80) || null
  const password = String(body.password ?? '')

  if (!USERNAME_RULE.test(username)) {
    return reply(400, {
      error: 'Username must be 3–30 characters: lowercase letters, numbers, "_" or ".", starting with a letter or number.',
    })
  }
  if (password.length < 8) return reply(400, { error: 'Password must be at least 8 characters.' })

  // 3. Create the login and the profile with the secret key (server only).
  const asServer = createClient(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const { data: taken } = await asServer.from('profiles').select('id').eq('username', username).maybeSingle()
  if (taken) return reply(409, { error: `The username "${username}" is already taken.` })

  const { data: created, error: createError } = await asServer.auth.admin.createUser({
    email: `${username}@recovery.local`,
    password,
    email_confirm: true,
  })
  if (createError || !created?.user) {
    const msg = createError?.message ?? 'Could not create the login.'
    const exists = /already|registered|exists/i.test(msg)
    return reply(exists ? 409 : 400, { error: exists ? `The username "${username}" is already taken.` : msg })
  }

  const { error: profileError } = await asServer.from('profiles').insert({
    id: created.user.id,
    username,
    full_name: fullName,
    role: 'caller',
  })
  if (profileError) {
    // Undo the login so we don't leave a user without a profile.
    await asServer.auth.admin.deleteUser(created.user.id)
    return reply(500, { error: `Could not save the caller: ${profileError.message}` })
  }

  return reply(201, { id: created.user.id, username, full_name: fullName })
})