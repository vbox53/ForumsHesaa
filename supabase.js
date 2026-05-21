/* supabase.js — load FIRST on every page */

var SUPABASE_URL = "https://vejjffplyayrayhxjben.supabase.co";
var SUPABASE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZlampmZnBseWF5cmF5aHhqYmVuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzkwMjMwOTYsImV4cCI6MjA5NDU5OTA5Nn0.wJ-OwMSHDnPL37fzG8NPlwakgixW4pDZKstbH6Ajt1A";

window.sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: {
    persistSession:     true,
    autoRefreshToken:   true,
    detectSessionInUrl: true,
    flowType:           'implicit',
    storage:            window.localStorage,
  }
});