// GEORECON 2.0 - Configuracion publica de Supabase.
// Estos dos valores son PUBLICOS a proposito (se llaman "anon key" por algo):
// la seguridad real la da RLS en la base de datos, no el secreto de esta key.
// NUNCA pongas aqui la "service_role key" -- esa es privada y nunca debe
// viajar al navegador ni a este repo.

const SUPABASE_URL = "https://ztfaahetkakozmujnsaa.supabase.co";
const SUPABASE_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inp0ZmFhaGV0a2Frb3ptdWpuc2FhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYwODQ4MjQsImV4cCI6MjExMTY2MDgyNH0.Tb242qBpUCZOfwT2CUmGapE1I4mZMucYIzH4Gx63pSU";
