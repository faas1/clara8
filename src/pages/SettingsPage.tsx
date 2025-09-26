import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from 'next-themes';
import { Settings, User, Shield, Plug, Database, Calendar, MessageSquare, Zap, Video } from 'lucide-react';
import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/queryClient';

const SettingsPage = () => {
  const { user, client, updateClient, updateUser } = useAuth();
  const { toast } = useToast();
  const { theme, resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const queryClient = useQueryClient();

  // Avoid hydration mismatch by checking if component is mounted
  useEffect(() => {
    setMounted(true);
  }, []);

  const isDark = mounted && (resolvedTheme ?? theme) === 'dark';
  
  const [profileForm, setProfileForm] = useState({
    name: user?.name || '',
    email: user?.email || ''
  });
  
  const [companyForm, setCompanyForm] = useState({
    name: client?.name || '',
    email: client?.email || ''
  });
  
  const [integrationForms, setIntegrationForms] = useState({
    supabase: { url: '', anon_key: '' },
    google_calendar: { client_id: '', client_secret: '', refresh_token: '' }
  });
  
  const handleSaveProfile = () => {
    // Atualizar o contexto de autenticação com os novos dados do usuário
    updateUser(profileForm);
    localStorage.setItem('user-name', profileForm.name);
    localStorage.setItem('user-email', profileForm.email);
    
    toast({
      title: "Perfil atualizado",
      description: "Suas informações foram salvas com sucesso.",
    });
  };

  const handleSaveCompany = () => {
    // Atualizar o contexto de autenticação com os novos dados da empresa
    updateClient(companyForm);
    localStorage.setItem('client-name', companyForm.name);
    localStorage.setItem('client-email', companyForm.email);
    
    toast({
      title: "Empresa atualizada",
      description: "As informações da empresa foram salvas com sucesso.",
    });
  };

  // Query para buscar status das credenciais com refresh forçado ao montar o componente
  const { data: credentialsStatus, isLoading: isLoadingCredentials, refetch: refetchCredentials } = useQuery({
    queryKey: ['/credentials'],
    staleTime: 0, // Always fetch fresh data
    refetchOnMount: true, // Always refetch when component mounts
    refetchOnWindowFocus: true, // Refetch when window gains focus (user returns to page)
  });

  // Query para buscar credenciais específicas do Supabase
  const { data: supabaseCredentials, isLoading: isLoadingSupabase } = useQuery({
    queryKey: ['/credentials/supabase'],
    staleTime: 0,
    refetchOnMount: true,
    refetchOnWindowFocus: true,
    retry: false, // Não retentar se não encontrar credenciais
  });

  // Query para buscar credenciais específicas do Google Calendar
  const { data: googleCalendarCredentials, isLoading: isLoadingGoogleCalendar } = useQuery({
    queryKey: ['/credentials/google_calendar'],
    staleTime: 0,
    refetchOnMount: true,
    refetchOnWindowFocus: true,
    retry: false, // Não retentar se não encontrar credenciais
  });

  // Forçar refresh das credenciais quando o componente for montado
  useEffect(() => {
    refetchCredentials();
  }, [refetchCredentials]);

  // Popular os formulários com as credenciais carregadas
  useEffect(() => {
    if (supabaseCredentials?.success && supabaseCredentials?.credentials) {
      setIntegrationForms(prev => ({
        ...prev,
        supabase: {
          url: supabaseCredentials.credentials.url || '',
          anon_key: supabaseCredentials.credentials.anon_key || ''
        }
      }));
    }
  }, [supabaseCredentials]);

  useEffect(() => {
    if (googleCalendarCredentials?.success && googleCalendarCredentials?.credentials) {
      setIntegrationForms(prev => ({
        ...prev,
        google_calendar: {
          client_id: googleCalendarCredentials.credentials.client_id || '',
          client_secret: googleCalendarCredentials.credentials.client_secret || '',
          refresh_token: googleCalendarCredentials.credentials.refresh_token || ''
        }
      }));
    }
  }, [googleCalendarCredentials]);

  // Mutation para salvar credenciais de uma integração
  const saveCredentialsMutation = useMutation({
    mutationFn: async ({ integrationType, credentials }: { integrationType: string, credentials: any }) => {
      return apiRequest(`/credentials/${integrationType}`, {
        method: 'PUT',
        body: credentials,
      });
    },
    onSuccess: (data, variables) => {
      // Invalidar cache e forçar refetch imediato para todas as queries de credenciais
      queryClient.invalidateQueries({ queryKey: ['/credentials'] });
      queryClient.invalidateQueries({ queryKey: [`/credentials/${variables.integrationType}`] });
      
      // Forçar refetch após um pequeno delay para garantir que o backend processou
      setTimeout(() => {
        refetchCredentials();
      }, 500);
      
      toast({
        title: "Integração configurada",
        description: "As credenciais foram salvas com sucesso.",
      });
    },
    onError: () => {
      toast({
        title: "Erro",
        description: "Falha ao salvar as credenciais.",
        variant: "destructive",
      });
    },
  });

  // Mutation para testar conexão de uma integração
  const testConnectionMutation = useMutation({
    mutationFn: async (integrationType: string) => {
      return apiRequest(`/credentials/test/${integrationType}`, {
        method: 'POST',
      });
    },
    onSuccess: (data, integrationType) => {
      toast({
        title: "Teste de conexão",
        description: data.message || "Conexão testada com sucesso!",
      });
    },
    onError: (error: any, integrationType) => {
      toast({
        title: "Erro no teste",
        description: error.response?.data?.error || "Falha ao testar conexão.",
        variant: "destructive",
      });
    },
  });

  const handleSaveIntegration = (integrationType: string) => {
    const credentials = integrationForms[integrationType as keyof typeof integrationForms];
    saveCredentialsMutation.mutate({ integrationType, credentials });
  };

  const handleTestConnection = (integrationType: string) => {
    testConnectionMutation.mutate(integrationType);
  };

  return (
    <div className="bg-luxury relative overflow-hidden">{/* Mobile-optimized container */}
      
      <div className="fixed inset-0 bg-gradient-to-br from-background via-background/98 to-muted/3" />
      <div className="fixed top-0 left-1/3 w-96 h-96 bg-primary/4 rounded-full blur-3xl animate-float" />
      <div className="fixed bottom-0 right-1/3 w-80 h-80 bg-secondary/3 rounded-full blur-3xl animate-float" style={{ animationDelay: '3s' }} />

      <main className="relative z-10 container mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6 lg:py-8 space-y-6 lg:space-y-8 animate-fade-in">
        
        <div className="space-y-2">
          <h1 className="text-4xl font-black text-foreground tracking-tight gradient-text">
            Configurações
          </h1>
          <p className="text-xl text-muted-foreground/80">
            Gerencie suas preferências e configurações do sistema
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          
          {/* Perfil do Usuário */}
          <Card className="glass-card border-border/20">
            <CardHeader>
              <CardTitle className="flex items-center space-x-2">
                <User className="w-5 h-5 text-primary" />
                <span>Perfil do Usuário</span>
              </CardTitle>
              <CardDescription>Informações da sua conta</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="name">Nome</Label>
                <Input 
                  id="name" 
                  value={profileForm.name}
                  onChange={(e) => setProfileForm({...profileForm, name: e.target.value})}
                  placeholder="Seu nome" 
                  data-testid="input-name" 
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input 
                  id="email" 
                  type="email" 
                  value={profileForm.email}
                  onChange={(e) => setProfileForm({...profileForm, email: e.target.value})}
                  placeholder="seu@email.com" 
                  data-testid="input-email" 
                />
              </div>
              <div className="flex items-center space-x-4">
                <Label>Função:</Label>
                <Badge variant="secondary" data-testid="badge-role">
                  {user?.role === 'admin' ? 'Administrador' : 'Visualizador'}
                </Badge>
              </div>
              <Button className="w-full" onClick={handleSaveProfile} data-testid="button-save-profile">
                Salvar Alterações
              </Button>
            </CardContent>
          </Card>


          {/* Informações da Empresa */}
          <Card className="glass-card border-border/20">
            <CardHeader>
              <CardTitle className="flex items-center space-x-2">
                <Shield className="w-5 h-5 text-primary" />
                <span>Informações da Empresa</span>
              </CardTitle>
              <CardDescription>Detalhes da sua organização</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>Nome da Empresa</Label>
                <Input 
                  value={companyForm.name}
                  onChange={(e) => setCompanyForm({...companyForm, name: e.target.value})}
                  placeholder="Nome da sua empresa"
                  data-testid="input-company-name" 
                />
              </div>
              <div className="space-y-2">
                <Label>Email da Empresa</Label>
                <Input 
                  value={companyForm.email}
                  onChange={(e) => setCompanyForm({...companyForm, email: e.target.value})}
                  placeholder="email@empresa.com"
                  data-testid="input-company-email" 
                />
              </div>
              <div className="flex items-center space-x-4">
                <Label>Plano:</Label>
                <Badge className="bg-gradient-to-r from-primary to-secondary text-white" data-testid="badge-plan">
                  {client?.plan_type?.toUpperCase()}
                </Badge>
              </div>
              <Button className="w-full" onClick={handleSaveCompany} data-testid="button-save-company">
                Salvar Alterações
              </Button>
            </CardContent>
          </Card>

          {/* Configurações do Sistema */}
          <Card className="glass-card border-border/20">
            <CardHeader>
              <CardTitle className="flex items-center space-x-2">
                <Settings className="w-5 h-5 text-secondary" />
                <span>Configurações do Sistema</span>
              </CardTitle>
              <CardDescription>Configurações gerais da aplicação</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <Label>Modo escuro</Label>
                  <p className="text-sm text-muted-foreground">Ativar tema escuro da interface</p>
                </div>
                <Switch 
                  data-testid="switch-dark-mode" 
                  checked={isDark}
                  onCheckedChange={(checked) => setTheme(checked ? 'dark' : 'light')}
                />
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <Label>Salvamento automático</Label>
                  <p className="text-sm text-muted-foreground">Salvar alterações automaticamente</p>
                </div>
                <Switch defaultChecked data-testid="switch-auto-save" />
              </div>
            </CardContent>
          </Card>

          {/* Seção de Integrações - Nova seção que estava faltando */}
          <div className="lg:col-span-2 space-y-6">
            <Card className="glass-card border-border/20">
              <CardHeader>
                <CardTitle className="flex items-center space-x-2">
                  <Plug className="w-5 h-5 text-primary" />
                  <span>Integrações</span>
                </CardTitle>
                <CardDescription>Configure as integrações com serviços externos</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                
                {/* Supabase */}
                <div className="space-y-4 p-4 border border-border/20 rounded-lg">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      <Database className="w-5 h-5 text-green-500" />
                      <span className="font-semibold">Supabase</span>
                      {credentialsStatus?.credentials?.supabase_configured && 
                        <Badge className="bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300">Configurado</Badge>
                      }
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label>URL do Supabase</Label>
                      <Input 
                        value={integrationForms.supabase.url}
                        onChange={(e) => setIntegrationForms({
                          ...integrationForms,
                          supabase: { ...integrationForms.supabase, url: e.target.value }
                        })}
                        placeholder="https://seu-projeto.supabase.co"
                        data-testid="input-supabase-url"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Anon Key</Label>
                      <Input 
                        type="password"
                        value={integrationForms.supabase.anon_key}
                        onChange={(e) => setIntegrationForms({
                          ...integrationForms,
                          supabase: { ...integrationForms.supabase, anon_key: e.target.value }
                        })}
                        placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
                        data-testid="input-supabase-key"
                      />
                    </div>
                  </div>
                  <div className="flex gap-3">
                    <Button 
                      onClick={() => handleSaveIntegration('supabase')}
                      disabled={saveCredentialsMutation.isPending}
                      data-testid="button-save-supabase"
                      className="flex-1"
                    >
                      {saveCredentialsMutation.isPending ? 'Salvando...' : 'Salvar Supabase'}
                    </Button>
                    <Button 
                      variant="outline"
                      onClick={() => handleTestConnection('supabase')}
                      disabled={testConnectionMutation.isPending || !credentialsStatus?.credentials?.supabase_configured}
                      data-testid="button-test-supabase"
                    >
                      {testConnectionMutation.isPending ? 'Testando...' : 'Testar Conexão'}
                    </Button>
                  </div>
                </div>

                {/* Google Calendar */}
                <div className="space-y-4 p-4 border border-border/20 rounded-lg">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      <Calendar className="w-5 h-5 text-blue-500" />
                      <span className="font-semibold">Google Calendar</span>
                      {credentialsStatus?.credentials?.google_calendar && 
                        <Badge className="bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-300">Configurado</Badge>
                      }
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    <div className="space-y-2">
                      <Label>Client ID</Label>
                      <Input 
                        value={integrationForms.google_calendar.client_id}
                        onChange={(e) => setIntegrationForms({
                          ...integrationForms,
                          google_calendar: { ...integrationForms.google_calendar, client_id: e.target.value }
                        })}
                        placeholder="123456789.apps.googleusercontent.com"
                        data-testid="input-google-client-id"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Client Secret</Label>
                      <Input 
                        type="password"
                        value={integrationForms.google_calendar.client_secret}
                        onChange={(e) => setIntegrationForms({
                          ...integrationForms,
                          google_calendar: { ...integrationForms.google_calendar, client_secret: e.target.value }
                        })}
                        placeholder="GOCSPX-..."
                        data-testid="input-google-client-secret"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Refresh Token</Label>
                      <Input 
                        type="password"
                        value={integrationForms.google_calendar.refresh_token}
                        onChange={(e) => setIntegrationForms({
                          ...integrationForms,
                          google_calendar: { ...integrationForms.google_calendar, refresh_token: e.target.value }
                        })}
                        placeholder="1//04..."
                        data-testid="input-google-refresh-token"
                      />
                    </div>
                  </div>
                  <div className="flex gap-3">
                    <Button 
                      onClick={() => handleSaveIntegration('google_calendar')}
                      disabled={saveCredentialsMutation.isPending}
                      data-testid="button-save-google-calendar"
                      className="flex-1"
                    >
                      {saveCredentialsMutation.isPending ? 'Salvando...' : 'Salvar Google Calendar'}
                    </Button>
                    <Button 
                      variant="outline"
                      onClick={() => handleTestConnection('google_calendar')}
                      disabled={testConnectionMutation.isPending || !credentialsStatus?.credentials?.google_calendar}
                      data-testid="button-test-google-calendar"
                    >
                      {testConnectionMutation.isPending ? 'Testando...' : 'Testar Conexão'}
                    </Button>
                  </div>
                </div>


              </CardContent>
            </Card>
          </div>

        </div>
      </main>
    </div>
  );
};

export default SettingsPage;