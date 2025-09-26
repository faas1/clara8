import { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import { apiRequest } from '@/lib/queryClient';
import { useToast } from '@/hooks/use-toast';
import {
  BarChart3,
  TrendingUp,
  MessageCircle,
  DollarSign,
  Clock,
  ArrowUpRight,
  Users,
  Calendar,
  Settings,
  Shield,
  RefreshCw,
  Wifi,
  WifiOff,
  AlertTriangle,
  CheckCircle
} from 'lucide-react';

const Dashboard = () => {
  const { user, client, credentials } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  
  // Estados para gerenciamento das conexões e dados
  const [isUpdating, setIsUpdating] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState({
    supabase: { status: 'unknown', message: '', hasCredentials: false },
    google_calendar: { status: 'unknown', message: '', hasCredentials: false },
    whatsapp: { status: 'unknown', message: '', hasCredentials: false },
    overall_status: 'unknown',
    last_updated: null as string | null
  });
  const [dashboardData, setDashboardData] = useState(null as any);
  const [dataSource, setDataSource] = useState('mock');

  // Função para testar e atualizar conexões
  const updateConnections = async () => {
    setIsUpdating(true);
    
    // CORREÇÃO: Sempre resetar para dados mock no início
    setDashboardData(null);
    setDataSource('mock');
    
    try {
      const response = await apiRequest('/api/dashboard/test-connections');
      
      if (response.success) {
        const { connections } = response;
        setConnectionStatus({
          supabase: connections.supabase,
          google_calendar: connections.google_calendar,
          whatsapp: connections.whatsapp,
          overall_status: connections.overall_status,
          last_updated: connections.timestamp
        });
        
        // CORREÇÃO: Só manter dados reais se TODAS as condições forem atendidas:
        // 1. Status geral deve ser 'connected'
        // 2. Deve haver dados do dashboard válidos
        // 3. A fonte dos dados deve ser confiável (não mock)
        if (connections.overall_status === 'connected' && 
            connections.dashboard_data && 
            connections.dashboard_data.data &&
            connections.dashboard_data.source !== 'mock') {
          setDashboardData(connections.dashboard_data.data);
          setDataSource(connections.dashboard_data.source);
        }
        // Se não atender as condições, mantém os dados resetados para mock
        
        toast({
          title: "Conexões atualizadas",
          description: `Status geral: ${connections.overall_status}. ${connections.message}`,
          duration: 5000,
        });
      } else {
        // CORREÇÃO: Se response.success for false, resetar para mock
        setDashboardData(null);
        setDataSource('mock');
        throw new Error(response.error || 'Erro ao testar conexões');
      }
    } catch (error: any) {
      console.error('Erro ao atualizar conexões:', error);
      
      // CORREÇÃO: Sempre resetar para mock em caso de erro
      setDashboardData(null);
      setDataSource('mock');
      
      // CORREÇÃO: Resetar status das conexões para error em caso de falha total
      setConnectionStatus({
        supabase: { status: 'error', message: 'Falha na conexão', hasCredentials: false },
        google_calendar: { status: 'error', message: 'Falha na conexão', hasCredentials: false },
        whatsapp: { status: 'error', message: 'Falha na conexão', hasCredentials: false },
        overall_status: 'error',
        last_updated: new Date().toISOString()
      });
      
      toast({
        title: "Erro ao atualizar conexões",
        description: error.message || 'Não foi possível testar as conexões. Dados demonstração exibidos.',
        variant: "destructive",
        duration: 5000,
      });
    } finally {
      setIsUpdating(false);
    }
  };

  // Função para obter ícone de status
  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'connected':
        return <CheckCircle className="w-3 h-3 text-green-500" />;
      case 'partial':
        return <AlertTriangle className="w-3 h-3 text-yellow-500" />;
      case 'error':
        return <WifiOff className="w-3 h-3 text-red-500" />;
      default:
        return <WifiOff className="w-3 h-3 text-gray-400" />;
    }
  };

  // Função para obter cor do badge por status
  const getStatusBadgeVariant = (status: string) => {
    switch (status) {
      case 'connected':
        return 'default'; // Verde
      case 'partial':
        return 'secondary'; // Amarelo
      case 'error':
        return 'destructive'; // Vermelho
      default:
        return 'outline'; // Cinza
    }
  };

  // Função para calcular métricas baseadas em dados reais
  const calculateRealMetrics = (data: any[]) => {
    if (!data || data.length === 0) return null;
    
    const totalClients = data.length;
    const activeClients = data.filter(item => item.ativo).length;
    const totalMessages = data.reduce((sum, item) => sum + (item.total_mensagens_chat || 0), 0);
    const avgResponseTime = data.filter(item => item.ultimo_contato && item.primeiro_contato)
      .reduce((sum, item) => {
        const first = new Date(item.primeiro_contato);
        const last = new Date(item.ultimo_contato);
        return sum + (last.getTime() - first.getTime());
      }, 0) / totalClients;
    
    return [
      {
        title: 'Clientes Ativos',
        value: activeClients.toString(),
        change: `${Math.round((activeClients / totalClients) * 100)}%`,
        description: 'dos clientes totais',
        icon: MessageCircle,
        color: 'text-blue-500'
      },
      {
        title: 'Total de Mensagens',
        value: totalMessages.toString(),
        change: `+${Math.round(totalMessages / totalClients)}`,
        description: 'média por cliente',
        icon: TrendingUp,
        color: 'text-green-500'
      },
      {
        title: 'Clientes Cadastrados',
        value: totalClients.toString(),
        change: '+100%',
        description: 'base de dados',
        icon: DollarSign,
        color: 'text-secondary'
      },
      {
        title: 'Tempo Médio',
        value: `${Math.round(avgResponseTime / (1000 * 60 * 60))}h`,
        change: '-25%',
        description: 'tempo de ciclo',
        icon: Clock,
        color: 'text-primary'
      }
    ];
  };

  // Usar dados reais ou mock dependendo da disponibilidade
  const currentMetrics = (dataSource === 'supabase' && dashboardData) 
    ? calculateRealMetrics(dashboardData) 
    : null;

  // Dados mock para o dashboard
  const metrics = [
    {
      title: 'Conversas Hoje',
      value: '156',
      change: '+23%',
      description: 'vs ontem',
      icon: MessageCircle,
      color: 'text-blue-500'
    },
    {
      title: 'Taxa de Conversão',
      value: '27.4%',
      change: '+12%',
      description: 'vs semana passada',
      icon: TrendingUp,
      color: 'text-green-500'
    },
    {
      title: 'Receita do Mês',
      value: 'R$ 68.400',
      change: '+89%',
      description: 'vs mês anterior',
      icon: DollarSign,
      color: 'text-secondary'
    },
    {
      title: 'Tempo de Resposta',
      value: '2.3s',
      change: '-15%',
      description: 'média atual',
      icon: Clock,
      color: 'text-primary'
    }
  ];


  const recentActivities = [
    {
      title: 'Nova conversa iniciada',
      description: 'Cliente interessado em consultoria',
      time: '5 min atrás',
      type: 'conversation'
    },
    {
      title: 'Reunião agendada',
      description: 'Reunião com Dr. Silva para amanhã',
      time: '15 min atrás',
      type: 'calendar'
    },
    {
      title: 'Pagamento recebido',
      description: 'R$ 2.500 do cliente Premium',
      time: '1 hora atrás',
      type: 'payment'
    },
    {
      title: 'Novo lead qualificado',
      description: 'Lead com alto potencial identificado',
      time: '2 horas atrás',
      type: 'lead'
    }
  ];

  return (
    <div className="bg-luxury relative overflow-hidden">{/* Mobile-optimized container */}
      
      {/* Luxury Background Elements */}
      <div className="fixed inset-0 bg-gradient-to-br from-background via-background/98 to-muted/3" />
      
      {/* Premium Ambient Lights */}
      <div className="fixed top-0 left-1/3 w-96 h-96 bg-primary/4 rounded-full blur-3xl animate-float" />
      <div className="fixed bottom-0 right-1/3 w-80 h-80 bg-secondary/3 rounded-full blur-3xl animate-float" style={{ animationDelay: '3s' }} />

      <main className="relative z-10 container mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6 lg:py-8 space-y-6 lg:space-y-8 animate-fade-in">
        
        {/* Welcome Header */}
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-4xl font-black text-foreground tracking-tight gradient-text">
                Bem-vindo, {user?.name}
              </h1>
              <p className="text-xl text-muted-foreground/80 mt-2">
                Dashboard executivo para {client?.name}
              </p>
            </div>
            
            {/* Botão Atualizar Dados */}
            <Button 
              onClick={updateConnections}
              disabled={isUpdating}
              className="flex items-center space-x-2 min-w-fit"
              data-testid="button-update-data"
            >
              <RefreshCw className={`w-4 h-4 ${isUpdating ? 'animate-spin' : ''}`} />
              <span>{isUpdating ? 'Atualizando...' : 'Atualizar Dados'}</span>
            </Button>
          </div>
          
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="px-3 py-1">
              <Shield className="w-3 h-3 mr-1" />
              Plano {client?.plan_type?.toUpperCase()}
            </Badge>
            <Badge variant="secondary" className="px-3 py-1">
              {user?.role === 'admin' ? 'Administrador' : 'Visualizador'}
            </Badge>
            
            {/* Status das Conexões */}
            <div className="flex items-center space-x-2 ml-2">
              <Badge 
                variant={getStatusBadgeVariant(connectionStatus.supabase.status)} 
                className="px-2 py-1 text-xs"
                data-testid="badge-supabase-status"
              >
                {getStatusIcon(connectionStatus.supabase.status)}
                <span className="ml-1">Supabase</span>
              </Badge>
              
              <Badge 
                variant={getStatusBadgeVariant(connectionStatus.google_calendar.status)} 
                className="px-2 py-1 text-xs"
                data-testid="badge-calendar-status"
              >
                {getStatusIcon(connectionStatus.google_calendar.status)}
                <span className="ml-1">Calendar</span>
              </Badge>
              
              <Badge 
                variant={getStatusBadgeVariant(connectionStatus.whatsapp.status)} 
                className="px-2 py-1 text-xs"
                data-testid="badge-whatsapp-status"
              >
                {getStatusIcon(connectionStatus.whatsapp.status)}
                <span className="ml-1">WhatsApp</span>
              </Badge>
            </div>
          </div>
          
          {/* Indicador de fonte de dados */}
          {dataSource && (
            <div className="flex items-center space-x-2 text-sm text-muted-foreground">
              {dataSource === 'supabase' ? (
                <>
                  <Wifi className="w-4 h-4 text-green-500" />
                  <span>Dados em tempo real conectados</span>
                </>
              ) : (
                <>
                  <WifiOff className="w-4 h-4 text-orange-500" />
                  <span>Exibindo dados de demonstração</span>
                </>
              )}
              {connectionStatus.last_updated && (
                <span className="text-xs">• Última atualização: {new Date(connectionStatus.last_updated).toLocaleTimeString('pt-BR')}</span>
              )}
            </div>
          )}
        </div>

        {/* Métricas Principais */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {(currentMetrics || metrics).map((metric, index) => (
            <Card key={index} className="glass-card border-border/20 hover:shadow-luxury transition-elegant" data-testid={`card-metric-${index}`}>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-semibold text-muted-foreground">
                  {metric.title}
                </CardTitle>
                <metric.icon className={`h-4 w-4 ${metric.color}`} />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-black gradient-text mb-1" data-testid={`text-metric-value-${index}`}>{metric.value}</div>
                <div className="flex items-center space-x-1">
                  <ArrowUpRight className="w-3 h-3 text-green-500" />
                  <span className="text-xs text-green-500 font-medium">{metric.change}</span>
                  <span className="text-xs text-muted-foreground">{metric.description}</span>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Atividades Recentes */}
        <div className="grid grid-cols-1 gap-6">
          
          {/* Atividades Recentes */}
          <Card className="glass-card border-border/20">
            <CardHeader>
              <CardTitle className="flex items-center space-x-2">
                <BarChart3 className="w-5 h-5 text-secondary" />
                <span>Atividades Recentes</span>
              </CardTitle>
              <CardDescription>Últimas ações no seu sistema</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {recentActivities.map((activity, index) => (
                  <div key={index} className="flex items-start space-x-3 p-3 rounded-lg hover:bg-muted/20 transition-colors" data-testid={`activity-${index}`}>
                    <div className="w-8 h-8 bg-primary/10 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5">
                      {activity.type === 'conversation' && <MessageCircle className="w-4 h-4 text-primary" />}
                      {activity.type === 'calendar' && <Calendar className="w-4 h-4 text-primary" />}
                      {activity.type === 'payment' && <DollarSign className="w-4 h-4 text-primary" />}
                      {activity.type === 'lead' && <Users className="w-4 h-4 text-primary" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-foreground">{activity.title}</p>
                      <p className="text-xs text-muted-foreground">{activity.description}</p>
                      <p className="text-xs text-muted-foreground mt-1">{activity.time}</p>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Quick Actions */}
        <Card className="glass-card border-border/20">
          <CardHeader>
            <CardTitle>Ações Rápidas</CardTitle>
            <CardDescription>Acesse as principais funcionalidades do sistema</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <Button className="h-20 flex-col space-y-2" variant="outline" data-testid="button-analysis" onClick={() => navigate('/analise')}>
                <BarChart3 className="w-6 h-6" />
                <span>Ver Análises</span>
              </Button>
              <Button className="h-20 flex-col space-y-2" variant="outline" data-testid="button-clients" onClick={() => navigate('/clients')}>
                <Users className="w-6 h-6" />
                <span>Gerenciar Clientes</span>
              </Button>
              <Button className="h-20 flex-col space-y-2" variant="outline" data-testid="button-calendar" onClick={() => navigate('/calendar')}>
                <Calendar className="w-6 h-6" />
                <span>Calendário</span>
              </Button>
              <Button className="h-20 flex-col space-y-2" variant="outline" data-testid="button-settings" onClick={() => navigate('/settings')}>
                <Settings className="w-6 h-6" />
                <span>Configurações</span>
              </Button>
            </div>
          </CardContent>
        </Card>

      </main>
    </div>
  );
};

export default Dashboard;