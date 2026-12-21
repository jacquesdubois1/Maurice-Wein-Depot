#!/usr/bin/env bash
# Legt in der lokalen Umgebung ein Konto an – so wie im Supabase-Dashboard
# unter Authentication → Users → "Add user" (mit bestätigter E-Mail).
#
#   tools/local-supabase/create-user.sh <e-mail> <passwort>
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=tools/local-supabase/config.sh
source "$HERE/config.sh"

email="${1:?E-Mail fehlt}"
password="${2:?Passwort fehlt}"
service_key="$(node "$HERE/keys.mjs" "$JWT_SECRET" service_role)"

curl -fsS -X POST "http://127.0.0.1:$API_PORT/auth/v1/admin/users" \
  -H "apikey: $service_key" \
  -H "Authorization: Bearer $service_key" \
  -H "Content-Type: application/json" \
  --data "$(node -e 'console.log(JSON.stringify({email: process.argv[1], password: process.argv[2], email_confirm: true}))' "$email" "$password")" \
  | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const u=JSON.parse(s);console.log(`Konto angelegt: ${u.email} (${u.id})`)})'
