#!/usr/bin/env bash
# One-time Supabase backend setup for private rooms.
set -euo pipefail
cd "$(dirname "$0")/.."
[ -f .env ] && set -a && . ./.env && set +a
: "${SUPABASE_PROJECT_REF:?Set SUPABASE_PROJECT_REF in .env}"

npx supabase login
npx supabase link --project-ref "$SUPABASE_PROJECT_REF"
npx supabase db push                                   # creates public.ludo_rooms
npx supabase functions deploy rooms --no-verify-jwt    # the room API

cat <<MSG

Backend deployed. Two manual checks remain in the Supabase dashboard:
  1. Authentication -> Sign In / Providers -> enable "Allow anonymous sign-ins"
  2. Project Settings -> API: copy the project URL + publishable key into .env

Then run:  npm run deploy   (or: npm run build and upload dist/)
MSG
