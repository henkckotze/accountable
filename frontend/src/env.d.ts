// The two Supabase settings the browser is given, fixed when the app is started or built (vite.config.ts).
// They're defined by name, so no other setting, such as DATABASE_URL, can reach the bundle.
declare const __SUPABASE_URL__: string
declare const __SUPABASE_PUBLISHABLE_KEY__: string
