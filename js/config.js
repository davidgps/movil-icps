// ============================================================================
// CONFIGURACIÓN DE SUPABASE - SISTEMA ICPS SpA (RUT 77.274.394-7)
// Desarrollado por: DPS Software - Integrando Soluciones
// ============================================================================

const SUPABASE_URL = 'https://chutydbypxaqillqedbk.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_CLEdiIJNx-du5P6dZtuMnQ_sWunfB-7';

if (window.supabase && typeof window.supabase.createClient === 'function') {
  window.db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
} else {
  window.db = null;
}

const db = window.db;