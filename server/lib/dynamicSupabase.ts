import { createClient } from '@supabase/supabase-js';
import { getSupabaseCredentials } from './credentialsManager.js';
import { DashboardCompleteV5 } from './supabase.js';

// Cache de clientes Supabase por cliente
const supabaseClients = new Map<string, any>();

// Função para obter cliente Supabase dinâmico baseado nas credenciais do cliente
export function getDynamicSupabaseClient(clientId: string) {
  // Primeiro tenta usar credenciais configuradas pelo cliente
  const dynamicCredentials = getSupabaseCredentials(clientId);
  
  if (dynamicCredentials) {
    // Verifica se já temos um cliente em cache para essas credenciais
    const cacheKey = `${clientId}-${dynamicCredentials.url}`;
    if (supabaseClients.has(cacheKey)) {
      return supabaseClients.get(cacheKey);
    }

    try {
      // Cria novo cliente com as credenciais dinâmicas
      const client = createClient(dynamicCredentials.url, dynamicCredentials.anonKey);
      supabaseClients.set(cacheKey, client);
      return client;
    } catch (error) {
      console.error('Erro ao criar cliente Supabase dinâmico:', error);
      return null;
    }
  }

  // Fallback para variáveis de ambiente se não houver credenciais configuradas
  const supabaseUrl = process.env.REACT_APP_SUPABASE_URL;
  const supabaseAnonKey = process.env.REACT_APP_SUPABASE_ANON_KEY;
  
  if (supabaseUrl && supabaseAnonKey) {
    const envCacheKey = `env-${supabaseUrl}`;
    if (supabaseClients.has(envCacheKey)) {
      return supabaseClients.get(envCacheKey);
    }

    try {
      const client = createClient(supabaseUrl, supabaseAnonKey);
      supabaseClients.set(envCacheKey, client);
      return client;
    } catch (error) {
      console.error('Erro ao criar cliente Supabase com variáveis de ambiente:', error);
      return null;
    }
  }

  return null;
}

// Função para testar conexão com Supabase dinâmico
export async function testDynamicSupabaseConnection(clientId: string): Promise<boolean> {
  const client = getDynamicSupabaseClient(clientId);
  
  if (!client) {
    console.warn(`Cliente Supabase não disponível para cliente ${clientId} - usando dados mockados`);
    return false;
  }
  
  try {
    const { error } = await client
      .from('dashboard_completo_v5')
      .select('*', { count: 'exact', head: true });
      
    if (error) {
      console.error(`Teste de conexão Supabase falhou para cliente ${clientId}:`, error);
      return false;
    }
    
    console.log(`Conexão Supabase bem-sucedida para cliente ${clientId}!`);
    return true;
  } catch (error) {
    console.error(`Erro na conexão Supabase para cliente ${clientId}:`, error);
    return false;
  }
}

// Função para buscar dados do dashboard com cliente dinâmico
export async function getDashboardDataFromSupabase(clientId: string, tenantId: string): Promise<DashboardCompleteV5[] | null> {
  const client = getDynamicSupabaseClient(clientId);
  
  if (!client) {
    return null;
  }
  
  try {
    const { data, error } = await client
      .from('dashboard_completo_v5')
      .select('*')
      .eq('tenant_id', tenantId)
      .order('ultimo_contato', { ascending: false });
      
    if (error) {
      console.error(`Erro ao buscar dados do dashboard para cliente ${clientId}:`, error);
      return null;
    }
    
    return data || [];
  } catch (error) {
    console.error(`Erro na busca de dados do dashboard para cliente ${clientId}:`, error);
    return null;
  }
}

// Função para limpar cache de cliente específico (útil quando credenciais são atualizadas)
export function clearSupabaseClientCache(clientId: string) {
  const keysToDelete = Array.from(supabaseClients.keys()).filter(key => key.startsWith(clientId));
  keysToDelete.forEach(key => supabaseClients.delete(key));
}