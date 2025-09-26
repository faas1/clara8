import express from 'express';
import { authenticateToken } from '../middleware/auth.js';
import { credentialsStorage, encrypt, decrypt, saveCredentialsToFile } from '../lib/credentialsManager.js';
import { clearSupabaseClientCache, testDynamicSupabaseConnection } from '../lib/dynamicSupabase.js';
import { google } from 'googleapis';

const router = express.Router();

// Salvar credenciais
router.put('/:integrationType', authenticateToken, async (req, res) => {
  try {
    const { integrationType } = req.params;
    const clientId = req.user!.clientId;
    const credentials = req.body;

    // Validar o tipo de integração
    const validTypes = ['supabase', 'google_calendar', 'google_meet', 'whatsapp', 'evolution_api', 'n8n'];
    if (!validTypes.includes(integrationType)) {
      return res.status(400).json({
        success: false,
        error: 'Tipo de integração inválido'
      });
    }

    // Validar credenciais baseado no tipo
    const validationResult = validateCredentials(integrationType, credentials);
    if (!validationResult.valid) {
      return res.status(400).json({
        success: false,
        error: validationResult.error
      });
    }

    // Criptografar as credenciais
    const encryptedCredentials = encrypt(JSON.stringify(credentials));

    // Salvar no armazenamento
    if (!credentialsStorage.has(clientId)) {
      credentialsStorage.set(clientId, new Map());
    }
    credentialsStorage.get(clientId)!.set(integrationType, encryptedCredentials);

    // Persistir as credenciais no arquivo
    const fileSaved = saveCredentialsToFile();
    if (!fileSaved) {
      return res.status(500).json({
        success: false,
        error: 'Erro ao persistir credenciais no arquivo'
      });
    }

    // Invalidar cache do Supabase se as credenciais foram para Supabase
    if (integrationType === 'supabase') {
      clearSupabaseClientCache(clientId);
    }

    res.json({
      success: true,
      message: 'Credenciais salvas com sucesso'
    });

  } catch (error) {
    console.error('Erro ao salvar credenciais:', error);
    res.status(500).json({
      success: false,
      error: 'Erro interno do servidor'
    });
  }
});

// Recuperar credenciais
router.get('/:integrationType', authenticateToken, async (req, res) => {
  try {
    const { integrationType } = req.params;
    const clientId = req.user!.clientId;

    const clientCredentials = credentialsStorage.get(clientId);
    if (!clientCredentials || !clientCredentials.has(integrationType)) {
      return res.status(404).json({
        success: false,
        error: 'Credenciais não encontradas'
      });
    }

    const encryptedCredentials = clientCredentials.get(integrationType)!;
    const decryptedCredentials = JSON.parse(decrypt(encryptedCredentials));

    res.json({
      success: true,
      credentials: decryptedCredentials
    });

  } catch (error) {
    console.error('Erro ao recuperar credenciais:', error);
    res.status(500).json({
      success: false,
      error: 'Erro interno do servidor'
    });
  }
});

// Listar status de todas as credenciais
router.get('/', authenticateToken, async (req, res) => {
  try {
    const clientId = req.user!.clientId;
    const clientCredentials = credentialsStorage.get(clientId);

    const status = {
      supabase_configured: clientCredentials?.has('supabase') || false,
      google_calendar: clientCredentials?.has('google_calendar') || false,
      google_meet: clientCredentials?.has('google_meet') || false,
      whatsapp: clientCredentials?.has('whatsapp') || false,
      evolution_api: clientCredentials?.has('evolution_api') || false,
      n8n_configured: clientCredentials?.has('n8n') || false
    };

    res.json({
      success: true,
      credentials: status
    });

  } catch (error) {
    console.error('Erro ao listar credenciais:', error);
    res.status(500).json({
      success: false,
      error: 'Erro interno do servidor'
    });
  }
});

// Testar conexão de uma integração específica
router.post('/test/:integrationType', authenticateToken, async (req, res) => {
  try {
    const { integrationType } = req.params;
    const clientId = req.user!.clientId;

    // Validar o tipo de integração
    const validTypes = ['supabase', 'google_calendar', 'google_meet', 'whatsapp', 'evolution_api', 'n8n'];
    if (!validTypes.includes(integrationType)) {
      return res.status(400).json({
        success: false,
        error: 'Tipo de integração inválido'
      });
    }

    // Buscar credenciais do cliente
    const clientCredentials = credentialsStorage.get(clientId);
    if (!clientCredentials || !clientCredentials.has(integrationType)) {
      return res.status(404).json({
        success: false,
        error: 'Credenciais não encontradas. Configure a integração primeiro.'
      });
    }

    const encryptedCredentials = clientCredentials.get(integrationType)!;
    const credentials = JSON.parse(decrypt(encryptedCredentials));

    // Testar conexão baseado no tipo
    const testResult = await testConnection(integrationType, credentials, clientId);
    
    if (testResult.success) {
      res.json({
        success: true,
        message: testResult.message || 'Conexão testada com sucesso',
        data: testResult.data
      });
    } else {
      res.status(400).json({
        success: false,
        error: testResult.error || 'Falha no teste de conexão'
      });
    }

  } catch (error) {
    console.error('Erro ao testar conexão:', error);
    res.status(500).json({
      success: false,
      error: 'Erro interno do servidor'
    });
  }
});

// Função para testar conexões baseado no tipo
async function testConnection(type: string, credentials: any, clientId: string): Promise<{ success: boolean; message?: string; error?: string; data?: any }> {
  switch (type) {
    case 'supabase':
      try {
        const isConnected = await testDynamicSupabaseConnection(clientId);
        if (isConnected) {
          return { 
            success: true, 
            message: 'Conexão com Supabase estabelecida com sucesso!',
            data: { url: credentials.url }
          };
        } else {
          return { 
            success: false, 
            error: 'Falha ao conectar com Supabase. Verifique as credenciais.' 
          };
        }
      } catch (error) {
        return { 
          success: false, 
          error: `Erro na conexão Supabase: ${error.message}` 
        };
      }

    case 'google_calendar':
      try {
        // Configurar cliente OAuth2
        const oauth2Client = new google.auth.OAuth2(
          credentials.client_id,
          credentials.client_secret,
          'urn:ietf:wg:oauth:2.0:oob'
        );

        if (credentials.refresh_token) {
          oauth2Client.setCredentials({
            refresh_token: credentials.refresh_token
          });
        }

        // Testar acesso ao Google Calendar
        const calendar = google.calendar({ version: 'v3', auth: oauth2Client });
        const calendarList = await calendar.calendarList.list();
        
        return { 
          success: true, 
          message: 'Conexão com Google Calendar estabelecida com sucesso!',
          data: { calendars: calendarList.data.items?.length || 0 }
        };
      } catch (error) {
        return { 
          success: false, 
          error: `Erro na conexão Google Calendar: ${error.message}` 
        };
      }

    case 'google_meet':
      try {
        // Configurar cliente OAuth2 para Google Meet
        const oauth2Client = new google.auth.OAuth2(
          credentials.client_id,
          credentials.client_secret,
          'urn:ietf:wg:oauth:2.0:oob'
        );

        if (credentials.refresh_token) {
          oauth2Client.setCredentials({
            refresh_token: credentials.refresh_token
          });
        }

        // Testar acesso básico - verificar se as credenciais são válidas
        const oauth2 = google.oauth2({ version: 'v2', auth: oauth2Client });
        const userInfo = await oauth2.userinfo.get();
        
        return { 
          success: true, 
          message: 'Conexão com Google Meet estabelecida com sucesso!',
          data: { user: userInfo.data.email }
        };
      } catch (error) {
        return { 
          success: false, 
          error: `Erro na conexão Google Meet: ${error.message}` 
        };
      }

    case 'whatsapp':
      try {
        // Simular teste de conexão WhatsApp
        // Aqui você implementaria a lógica específica da sua API de WhatsApp
        return { 
          success: true, 
          message: 'Configuração WhatsApp salva. Teste real depende da implementação da API.',
          data: { phone: credentials.phone_number }
        };
      } catch (error) {
        return { 
          success: false, 
          error: `Erro na conexão WhatsApp: ${error.message}` 
        };
      }

    case 'evolution_api':
      try {
        // Testar conexão com Evolution API
        const response = await fetch(`${credentials.api_url}/instance/status`, {
          method: 'GET',
          headers: {
            'Authorization': `Bearer ${credentials.api_key}`,
            'Content-Type': 'application/json'
          }
        });

        if (response.ok) {
          const data = await response.json();
          return { 
            success: true, 
            message: 'Conexão com Evolution API estabelecida com sucesso!',
            data: { status: data }
          };
        } else {
          return { 
            success: false, 
            error: `Evolution API retornou status ${response.status}` 
          };
        }
      } catch (error) {
        return { 
          success: false, 
          error: `Erro na conexão Evolution API: ${error.message}` 
        };
      }

    case 'n8n':
      try {
        // Testar conexão com N8N
        const response = await fetch(`${credentials.api_url}/rest/active`, {
          method: 'GET',
          headers: {
            'X-N8N-API-KEY': credentials.api_key,
            'Content-Type': 'application/json'
          }
        });

        if (response.ok) {
          const data = await response.json();
          return { 
            success: true, 
            message: 'Conexão com N8N estabelecida com sucesso!',
            data: { status: 'active', workflows: data?.length || 0 }
          };
        } else {
          return { 
            success: false, 
            error: `N8N API retornou status ${response.status}` 
          };
        }
      } catch (error) {
        return { 
          success: false, 
          error: `Erro na conexão N8N: ${error.message}` 
        };
      }

    default:
      return { 
        success: false, 
        error: 'Tipo de integração não suportado para teste' 
      };
  }
}

// Função para validar credenciais baseado no tipo
function validateCredentials(type: string, credentials: any): { valid: boolean; error?: string } {
  switch (type) {
    case 'supabase':
      if (!credentials.url || !credentials.anon_key) {
        return { valid: false, error: 'URL e chave anônima são obrigatórias para Supabase' };
      }
      if (!credentials.url.startsWith('https://') || !credentials.url.includes('.supabase.co')) {
        return { valid: false, error: 'URL do Supabase deve ser válida' };
      }
      break;

    case 'google_calendar':
    case 'google_meet':
      if (!credentials.client_id || !credentials.client_secret) {
        return { valid: false, error: 'Client ID e Client Secret são obrigatórios para Google' };
      }
      break;

    case 'whatsapp':
      if (!credentials.phone_number || !credentials.api_key) {
        return { valid: false, error: 'Número de telefone e API Key são obrigatórios para WhatsApp' };
      }
      break;

    case 'evolution_api':
      if (!credentials.api_url || !credentials.api_key) {
        return { valid: false, error: 'URL da API e API Key são obrigatórias para Evolution API' };
      }
      break;
  }

  return { valid: true };
}

export { router as credentialsRoutes };