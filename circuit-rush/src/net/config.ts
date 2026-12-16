import { createClient } from '@supabase/supabase-js'

export const client = createClient(
  'https://jootvfcbikpocrvyciec.supabase.co',
  'sb_publishable_-yxFC196Ovvptb7NMEcIrQ_7sf1wCHI',
  { db: { schema: 'circuit_rush' }, auth: { storageKey: 'circuit-rush.auth', detectSessionInUrl: false } }
)
