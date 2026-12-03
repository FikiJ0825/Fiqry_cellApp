import { createClient } from '@supabase/supabase-js'
import 'react-native-url-polyfill/auto'
import { penyimpananAman } from './penyimpananAman'

const supabaseUrl = 'https://clbinerltxwxobbtxfad.supabase.co'
const supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNsYmluZXJsdHh3eG9iYnR4ZmFkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE1OTg4MTgsImV4cCI6MjA5NzE3NDgxOH0.0hcq-Q02I488p5rH8PoJteY5iZN8mKWYLr3h_GCQxo0'

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    // Token login disimpan di Keystore/Keychain, bukan AsyncStorage biasa
    storage: penyimpananAman,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
})
