'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import Navbar from '@/components/Navbar';
import { getCachedClientUser, fetchClientUser } from '@/lib/client-auth';
import {
  Users,
  Store,
  Package,
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  BarChart2,
  PieChart as PieIcon,
  Layers,
  Search,
  X,
  FileSpreadsheet,
  ExternalLink,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import {
  formatarDataBr,
  getFaixaBadgeInfo,
  getLocalizacaoLabel,
  type FaixaAlerta,
} from '@/lib/utils';
import { exportToExcelFile } from '@/lib/export-utils';

type SkuFaixaFilter = 'TODOS' | 'VENCIDO' | 'CRITICO' | 'ATENCAO' | 'REGULAR';
type KpiModalType = 'MONITORAMENTO' | 'VENCIDOS' | 'CRITICOS' | 'BAIXAS' | null;

export default function AdminDashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<any>(() => getCachedClientUser());
  const [loading, setLoading] = useState<boolean>(() => !getCachedClientUser());
  const [data, setData] = useState<any>(null);
  const [pendingCount, setPendingCount] = useState(0);

  // Filtros dos novos gráficos
  const [showAllStores, setShowAllStores] = useState<boolean>(false);
  const [skuFaixaFilter, setSkuFaixaFilter] = useState<SkuFaixaFilter>('TODOS');
  const [skuTopPreset, setSkuTopPreset] = useState<'5' | '10' | '15' | 'PERSONALIZADO'>('10');
  const [skuCustomTop, setSkuCustomTop] = useState<string>('20');

  // Modal interativo dos cards de KPI
  const [kpiModalType, setKpiModalType] = useState<KpiModalType>(null);
  const [kpiModalSearch, setKpiModalSearch] = useState<string>('');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setKpiModalType(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    async function loadDashboard() {
      try {
        // Dispara verificação de sessão, relatórios e contagem de pendentes EM PARALELO
        const [meUser, repRes, uRes] = await Promise.all([
          fetchClientUser(),
          fetch('/api/admin/reports'),
          fetch('/api/admin/users?status=PENDENTE'),
        ]);

        if (!meUser || (meUser.role !== 'ADMIN' && meUser.role !== 'SUPER_ADMIN')) {
          router.replace('/login');
          return;
        }
        setUser(meUser);

        if (repRes.ok) {
          const repData = await repRes.json();
          setData(repData);
        }

        if (uRes.ok) {
          const uData = await uRes.json();
          if (uData.users) {
            setPendingCount(uData.users.length);
          }
        }
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    }
    loadDashboard();
  }, [router]);

  // Dados para Gráfico: Produtos ativos por loja
  const lojasAtivasChartData = useMemo(() => {
    const list: { id: string; nome: string; ativos: number; unidades: number }[] =
      data?.produtosAtivosPorLoja || [];
    if (showAllStores) return list;
    const onlyWithItems = list.filter((s) => s.ativos > 0);
    return onlyWithItems.length > 0 ? onlyWithItems : list.slice(0, 15);
  }, [data, showAllStores]);

  // Dados para Gráfico: Item/SKU e sua quantidade cadastrada em todas as lojas (com filtro por faixa)
  const skuQuantidadeChartData = useMemo(() => {
    const records: any[] = data?.records || [];
    const map = new Map<
      string,
      { sku: string; item: string; label: string; quantidade: number; lojas: Set<string> }
    >();

    for (const r of records) {
      if (r.status !== 'EM_MONITORAMENTO') continue;
      if (skuFaixaFilter !== 'TODOS' && r.faixaAlerta !== skuFaixaFilter) continue;

      const existing = map.get(r.sku);
      const qty = Number(r.quantidade) || 0;
      if (existing) {
        existing.quantidade += qty;
        existing.lojas.add(r.storeId);
      } else {
        const shortName =
          r.product.item.length > 26
            ? `${r.product.item.slice(0, 26)}...`
            : r.product.item;
        map.set(r.sku, {
          sku: r.sku,
          item: r.product.item,
          label: `${r.sku} - ${shortName}`,
          quantidade: qty,
          lojas: new Set([r.storeId]),
        });
      }
    }

    return Array.from(map.values())
      .map((entry) => ({
        sku: entry.sku,
        item: entry.item,
        label: entry.label,
        quantidade: entry.quantidade,
        lojasCount: entry.lojas.size,
      }))
      .sort((a, b) => b.quantidade - a.quantidade);
  }, [data, skuFaixaFilter]);

  const skuEffectiveTop = useMemo(() => {
    if (skuTopPreset === 'PERSONALIZADO') {
      const parsed = parseInt(skuCustomTop, 10);
      if (isNaN(parsed) || parsed < 1) return 1;
      return Math.min(parsed, 500);
    }
    return parseInt(skuTopPreset, 10);
  }, [skuTopPreset, skuCustomTop]);

  const skuVisibleChartData = useMemo(
    () => skuQuantidadeChartData.slice(0, skuEffectiveTop),
    [skuQuantidadeChartData, skuEffectiveTop]
  );

  const skuBarColor = useMemo(() => {
    switch (skuFaixaFilter) {
      case 'VENCIDO':
        return '#ef4444';
      case 'CRITICO':
        return '#f97316';
      case 'ATENCAO':
        return '#f59e0b';
      case 'REGULAR':
        return '#10b981';
      default:
        return '#2563eb';
    }
  }, [skuFaixaFilter]);

  const kpiModalConfig = useMemo(() => {
    switch (kpiModalType) {
      case 'MONITORAMENTO':
        return {
          title: 'Itens em Monitoramento',
          subtitle: 'Todos os produtos ativos atualmente acompanhados nas lojas da rede',
          badgeClass: 'bg-slate-100 text-slate-800 border-slate-300',
          filePrefix: 'Itens_Em_Monitoramento',
        };
      case 'VENCIDOS':
        return {
          title: '🚨 Vencidos no Salão',
          subtitle: 'Produtos com data de validade expirada que exigem recolhimento imediato',
          badgeClass: 'bg-red-100 text-red-800 border-red-300',
          filePrefix: 'Itens_Vencidos',
        };
      case 'CRITICOS':
        return {
          title: '🟠 Críticos (≤ 7 dias)',
          subtitle: 'Produtos próximos do vencimento para ação prioritária de liquidação ou retirada',
          badgeClass: 'bg-orange-100 text-orange-800 border-orange-300',
          filePrefix: 'Itens_Criticos',
        };
      case 'BAIXAS':
        return {
          title: 'Total de Baixas Realizadas',
          subtitle: 'Histórico completo de saídas (Vendido, Descartado e Retirado) com dados de chamado',
          badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-300',
          filePrefix: 'Historico_Baixas',
        };
      default:
        return null;
    }
  }, [kpiModalType]);

  const kpiModalRecords = useMemo(() => {
    if (!kpiModalType) return [];
    const all: any[] = data?.records || [];

    let list = all.filter((r) => {
      if (kpiModalType === 'MONITORAMENTO') return r.status === 'EM_MONITORAMENTO';
      if (kpiModalType === 'VENCIDOS') {
        return r.status === 'EM_MONITORAMENTO' && r.faixaAlerta === 'VENCIDO';
      }
      if (kpiModalType === 'CRITICOS') {
        return r.status === 'EM_MONITORAMENTO' && r.faixaAlerta === 'CRITICO';
      }
      if (kpiModalType === 'BAIXAS') return r.status !== 'EM_MONITORAMENTO';
      return false;
    });

    if (kpiModalSearch.trim()) {
      const q = kpiModalSearch.trim().toLowerCase();
      list = list.filter(
        (r) =>
          r.sku.toLowerCase().includes(q) ||
          r.product.item.toLowerCase().includes(q) ||
          r.product.categoria.toLowerCase().includes(q) ||
          r.store.nome.toLowerCase().includes(q) ||
          r.store.id.toLowerCase().includes(q) ||
          getLocalizacaoLabel(r.localizacao).toLowerCase().includes(q) ||
          (r.lote && r.lote.toLowerCase().includes(q)) ||
          (r.numeroChamado && r.numeroChamado.toLowerCase().includes(q)) ||
          (r.status && r.status.toLowerCase().includes(q))
      );
    }

    if (kpiModalType === 'BAIXAS') {
      list.sort(
        (a, b) =>
          new Date(b.dataBaixa || b.updatedAt).getTime() -
          new Date(a.dataBaixa || a.updatedAt).getTime()
      );
    } else {
      list.sort((a, b) => a.diasRestantes - b.diasRestantes);
    }

    return list;
  }, [data, kpiModalType, kpiModalSearch]);

  const openKpiModal = (type: KpiModalType) => {
    setKpiModalSearch('');
    setKpiModalType(type);
  };

  const handleExportKpiModalExcel = () => {
    if (!kpiModalConfig) return;
    const rows = kpiModalRecords.map((r) => ({
      'Código Loja': r.store.id,
      'Nome da Loja': r.store.nome,
      SKU: r.sku,
      Produto: r.product.item,
      Categoria: r.product.categoria,
      Setor: getLocalizacaoLabel(r.localizacao),
      Quantidade: r.quantidade,
      'Data de Validade': formatarDataBr(r.dataValidade),
      'Dias Restantes': r.diasRestantes,
      Alerta: r.faixaAlerta,
      Status: r.status,
      ...(kpiModalType === 'BAIXAS'
        ? {
            'Data da Baixa': formatarDataBr(r.dataBaixa),
            'Número do Chamado': r.numeroChamado || '',
            'Data do Chamado': r.dataChamado ? formatarDataBr(r.dataChamado) : '',
            'Motivo da Baixa': r.motivoBaixa || '',
            'Baixado Por': r.baixadoPor?.nome || '',
          }
        : {
            Lote: r.lote || '',
            Observações: r.observacoes || '',
            'Registrado Por': r.registradoPor?.nome || '',
          }),
    }));
    exportToExcelFile(rows, kpiModalConfig.filePrefix, kpiModalConfig.filePrefix);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-amber-600"></div>
      </div>
    );
  }

  const kpis = data?.kpis || {
    totalMonitorados: 0,
    totalVencidos: 0,
    totalCriticos: 0,
    totalAtencao: 0,
    totalRegular: 0,
    totalBaixados: 0,
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <Navbar user={user} pendingUsersCount={pendingCount} />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {/* Pending approvals alert banner */}
        {pendingCount > 0 && (
          <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-sm">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center font-bold">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <h4 className="font-bold text-slate-900 text-sm">
                  {pendingCount} novo(s) estagiário(s) aguardando aprovação
                </h4>
                <p className="text-xs text-slate-600">
                  Defina o perfil (Padrão ou 360) e vincule as lojas para liberar o acesso.
                </p>
              </div>
            </div>

            <button
              onClick={() => router.push('/admin/usuarios')}
              className="py-2 px-4 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl shadow transition-colors flex items-center space-x-1.5"
            >
              <span>Gerenciar Usuários</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Header Title */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
              Dashboard de Validades
            </h1>
            <p className="text-sm text-slate-500 font-medium">
              Rede Casas Pedro • 75 Lojas Monitoradas • Nutrição &amp; Qualidade
            </p>
          </div>

          <div className="flex items-center space-x-3">
            <button
              onClick={() => router.push('/admin/relatorios')}
              className="py-2.5 px-4 bg-white hover:bg-slate-100 text-slate-700 font-semibold text-xs rounded-xl border border-slate-200 shadow-sm transition-colors"
            >
              Relatórios Detalhados &amp; Exportação
            </button>
          </div>
        </div>

        {/* Global KPI Cards (Clicáveis para detalhamento) */}
        <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Total Monitorados */}
          <button
            type="button"
            onClick={() => openKpiModal('MONITORAMENTO')}
            className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm space-y-1 text-left transition-all hover:shadow-md hover:border-slate-400 hover:-translate-y-0.5 cursor-pointer group"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                Itens em Monitoramento
              </span>
              <ExternalLink className="w-3.5 h-3.5 text-slate-300 group-hover:text-slate-600 transition-colors" />
            </div>
            <div className="flex items-baseline justify-between">
              <span className="text-3xl font-black text-slate-900">{kpis.totalMonitorados}</span>
              <span className="text-xs font-semibold text-slate-500 group-hover:text-slate-800">
                Ver lista →
              </span>
            </div>
          </button>

          {/* Vencidos */}
          <button
            type="button"
            onClick={() => openKpiModal('VENCIDOS')}
            className="bg-white p-5 rounded-2xl border border-red-200 shadow-sm space-y-1 bg-red-50/10 text-left transition-all hover:shadow-md hover:border-red-400 hover:-translate-y-0.5 cursor-pointer group"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-red-500 uppercase tracking-wider flex items-center space-x-1">
                <AlertOctagon className="w-3.5 h-3.5" />
                <span>Vencidos no Salão</span>
              </span>
              <ExternalLink className="w-3.5 h-3.5 text-red-300 group-hover:text-red-600 transition-colors" />
            </div>
            <div className="flex items-baseline justify-between">
              <span className="text-3xl font-black text-red-600">{kpis.totalVencidos}</span>
              <span className="text-xs font-semibold text-red-600 group-hover:underline">
                Ver lista →
              </span>
            </div>
          </button>

          {/* Críticos (≤ 7 dias) */}
          <button
            type="button"
            onClick={() => openKpiModal('CRITICOS')}
            className="bg-white p-5 rounded-2xl border border-orange-200 shadow-sm space-y-1 bg-orange-50/10 text-left transition-all hover:shadow-md hover:border-orange-400 hover:-translate-y-0.5 cursor-pointer group"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-orange-500 uppercase tracking-wider flex items-center space-x-1">
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Críticos (≤ 7 dias)</span>
              </span>
              <ExternalLink className="w-3.5 h-3.5 text-orange-300 group-hover:text-orange-600 transition-colors" />
            </div>
            <div className="flex items-baseline justify-between">
              <span className="text-3xl font-black text-orange-600">{kpis.totalCriticos}</span>
              <span className="text-xs font-semibold text-orange-600 group-hover:underline">
                Ver lista →
              </span>
            </div>
          </button>

          {/* Baixados */}
          <button
            type="button"
            onClick={() => openKpiModal('BAIXAS')}
            className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm space-y-1 text-left transition-all hover:shadow-md hover:border-emerald-400 hover:-translate-y-0.5 cursor-pointer group"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                Total de Baixas Realizadas
              </span>
              <ExternalLink className="w-3.5 h-3.5 text-slate-300 group-hover:text-emerald-600 transition-colors" />
            </div>
            <div className="flex items-baseline justify-between">
              <span className="text-3xl font-black text-emerald-600">{kpis.totalBaixados}</span>
              <span className="text-xs font-semibold text-slate-500 group-hover:text-emerald-700">
                Ver lista →
              </span>
            </div>
          </button>
        </div>

        {/* NOVO GRÁFICO 1: Colunas - Produtos Ativos no Mapeamento por Loja */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900 flex items-center space-x-2">
                <Store className="w-4 h-4 text-amber-600" />
                <span>Produtos Ativos no Mapeamento por Loja</span>
              </h3>
              <p className="text-xs text-slate-500">
                Quantidade de registros ativos (em monitoramento) por unidade da rede
              </p>
            </div>

            <div className="inline-flex bg-slate-100 p-1 rounded-xl border border-slate-200 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setShowAllStores(false)}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${!showAllStores
                    ? 'bg-white text-amber-800 shadow-sm'
                    : 'text-slate-500 hover:text-slate-800'
                  }`}
              >
                Com itens ativos
              </button>
              <button
                type="button"
                onClick={() => setShowAllStores(true)}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${showAllStores
                    ? 'bg-white text-amber-800 shadow-sm'
                    : 'text-slate-500 hover:text-slate-800'
                  }`}
              >
                Todas as lojas ({data?.produtosAtivosPorLoja?.length || 0})
              </button>
            </div>
          </div>

          {lojasAtivasChartData.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-xs text-slate-400">
              Nenhuma loja com produtos ativos no mapeamento.
            </div>
          ) : (
            <div className="overflow-x-auto pb-2">
              <div
                style={{
                  minWidth: Math.max(620, lojasAtivasChartData.length * 46),
                  height: 310,
                }}
              >
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={lojasAtivasChartData}
                    margin={{ top: 10, right: 16, left: -15, bottom: 55 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis
                      dataKey="nome"
                      tick={{ fontSize: 10 }}
                      interval={0}
                      angle={-40}
                      textAnchor="end"
                    />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip
                      formatter={(val: any, name: any) => [
                        val,
                        name === 'ativos' ? 'Produtos Ativos (Registros)' : 'Total de Unidades',
                      ]}
                      labelFormatter={(label: any) => `Loja: ${label}`}
                    />
                    <Bar
                      dataKey="ativos"
                      fill="#d97706"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={42}
                      name="ativos"
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </div>

        {/* NOVO GRÁFICO 2: Item/SKU e Quantidade Cadastrada em Todas as Lojas (com Filtro por Faixa e TOP Quantidade) */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-sm space-y-4">
          <div className="flex flex-col gap-3">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center space-x-2">
                  <Layers className="w-4 h-4 text-blue-600" />
                  <span>Quantidade Cadastrada por Item / SKU (Todas as Lojas)</span>
                </h3>
                <p className="text-xs text-slate-500">
                  Exibindo <strong>TOP {skuVisibleChartData.length}</strong> de{' '}
                  <strong>{skuQuantidadeChartData.length}</strong> SKU(s) em monitoramento (ordenados pela maior quantidade)
                </p>
              </div>

              {/* Botões de filtragem por faixa */}
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'TODOS', label: 'Todos', activeClass: 'bg-slate-800 text-white border-slate-900' },
                    { id: 'VENCIDO', label: '🚨 Vencido', activeClass: 'bg-red-500 text-white border-red-600' },
                    { id: 'CRITICO', label: '🟠 Crítico', activeClass: 'bg-orange-500 text-white border-orange-600' },
                    { id: 'ATENCAO', label: '🟡 Atenção', activeClass: 'bg-amber-500 text-white border-amber-600' },
                    { id: 'REGULAR', label: '🟢 Em dia', activeClass: 'bg-emerald-600 text-white border-emerald-700' },
                  ] as const
                ).map((btn) => (
                  <button
                    key={btn.id}
                    type="button"
                    onClick={() => setSkuFaixaFilter(btn.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${skuFaixaFilter === btn.id
                        ? btn.activeClass
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                  >
                    {btn.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Filtro TOP quantidade exibida (TOP 5, TOP 10, TOP 15, TOP personalizado) */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mr-1">
                  Exibir:
                </span>
                {(
                  [
                    { id: '5', label: 'TOP 5' },
                    { id: '10', label: 'TOP 10' },
                    { id: '15', label: 'TOP 15' },
                    { id: 'PERSONALIZADO', label: 'TOP personalizado' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSkuTopPreset(opt.id)}
                    className={`px-3 py-1 rounded-lg text-xs font-bold border transition-all ${skuTopPreset === opt.id
                        ? 'bg-blue-600 text-white border-blue-700 shadow-sm'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                  >
                    {opt.label}
                  </button>
                ))}

                {skuTopPreset === 'PERSONALIZADO' && (
                  <div className="flex items-center space-x-1.5 ml-1">
                    <input
                      type="number"
                      min={1}
                      max={500}
                      value={skuCustomTop}
                      onChange={(e) => setSkuCustomTop(e.target.value)}
                      placeholder="Qtd."
                      className="w-20 px-2.5 py-1 text-xs font-bold text-center bg-white border border-blue-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-slate-900"
                    />
                    <span className="text-xs text-slate-500 font-medium">itens</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {skuVisibleChartData.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-xs text-slate-400">
              Nenhum item/SKU encontrado para a categoria selecionada.
            </div>
          ) : (
            <div className="max-h-[460px] overflow-y-auto pr-2">
              <div
                style={{
                  height: Math.max(220, skuVisibleChartData.length * 40),
                }}
              >
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    layout="vertical"
                    data={skuVisibleChartData}
                    margin={{ top: 5, right: 30, left: 10, bottom: 5 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
                    <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                    <YAxis
                      dataKey="label"
                      type="category"
                      tick={{ fontSize: 10 }}
                      width={210}
                    />
                    <Tooltip
                      formatter={(val: any, _name: any, itemProps: any) => {
                        const payload = itemProps?.payload;
                        return [
                          `${val} un. (${payload?.lojasCount || 1} loja(s))`,
                          'Quantidade Total na Rede',
                        ];
                      }}
                      labelFormatter={(_label: any, payloadList: any) => {
                        const p = payloadList?.[0]?.payload;
                        return p ? `SKU ${p.sku} — ${p.item}` : '';
                      }}
                    />
                    <Bar
                      dataKey="quantidade"
                      fill={skuBarColor}
                      radius={[0, 6, 6, 0]}
                      maxBarSize={26}
                      name="Quantidade"
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </div>

        {/* Charts Row Existente */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Chart 1: Ranking Lojas Críticas */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Ranking de Lojas com Alertas Críticos/Vencidos
                </h3>
                <p className="text-xs text-slate-500">
                  Prioridade para fiscalização da equipe de Nutrição
                </p>
              </div>
              <BarChart2 className="w-5 h-5 text-slate-400" />
            </div>

            {data?.rankingLojas?.length === 0 ? (
              <div className="h-64 flex items-center justify-center text-xs text-slate-400">
                Nenhum alerta crítico registrado no momento.
              </div>
            ) : (
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data?.rankingLojas || []}
                    margin={{ top: 10, right: 10, left: -20, bottom: 25 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis
                      dataKey="nome"
                      tick={{ fontSize: 10 }}
                      interval={0}
                      angle={-35}
                      textAnchor="end"
                    />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip
                      formatter={(val: any, name: any) => [
                        val,
                        name === 'criticos' ? 'Críticos' : 'Vencidos',
                      ]}
                    />
                    <Bar
                      dataKey="criticos"
                      stackId="a"
                      fill="#f97316"
                      radius={[0, 0, 0, 0]}
                      name="Críticos"
                    />
                    <Bar
                      dataKey="vencidos"
                      stackId="a"
                      fill="#ef4444"
                      radius={[4, 4, 0, 0]}
                      name="Vencidos"
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* Chart 2: Categorias com mais alertas */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Alertas de Validade por Categoria
                </h3>
                <p className="text-xs text-slate-500">
                  Concentração de produtos críticos e vencidos
                </p>
              </div>
              <PieIcon className="w-5 h-5 text-slate-400" />
            </div>

            {data?.rankingCategorias?.length === 0 ? (
              <div className="h-64 flex items-center justify-center text-xs text-slate-400">
                Nenhum dado por categoria disponível.
              </div>
            ) : (
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    layout="vertical"
                    data={data?.rankingCategorias?.slice(0, 7) || []}
                    margin={{ top: 10, right: 20, left: 20, bottom: 5 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
                    <XAxis type="number" tick={{ fontSize: 11 }} />
                    <YAxis
                      dataKey="categoria"
                      type="category"
                      tick={{ fontSize: 10 }}
                      width={90}
                    />
                    <Tooltip />
                    <Bar
                      dataKey="urgentes"
                      fill="#f59e0b"
                      radius={[0, 4, 4, 0]}
                      name="Total Críticos/Vencidos"
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>

        {/* Quick Access Panels */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <button
            onClick={() => router.push('/admin/usuarios')}
            className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm hover:border-amber-400 hover:shadow-md transition-all text-left flex items-start space-x-3.5 group"
          >
            <div className="w-10 h-10 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-bold text-slate-900 text-sm group-hover:text-amber-700">
                Gestão de Usuários &amp; Estagiários
              </h4>
              <p className="text-xs text-slate-500 mt-0.5">
                Aprovar novos cadastros, definir perfis Padrão/360 e vincular lojas.
              </p>
            </div>
          </button>

          <button
            onClick={() => router.push('/admin/lojas')}
            className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm hover:border-amber-400 hover:shadow-md transition-all text-left flex items-start space-x-3.5 group"
          >
            <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
              <Store className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-bold text-slate-900 text-sm group-hover:text-amber-700">
                Gestão de Lojas (75 unidades)
              </h4>
              <p className="text-xs text-slate-500 mt-0.5">
                Cadastrar novas lojas, editar nomes e acompanhar inventário de cada filial.
              </p>
            </div>
          </button>

          <button
            onClick={() => router.push('/admin/produtos')}
            className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm hover:border-amber-400 hover:shadow-md transition-all text-left flex items-start space-x-3.5 group"
          >
            <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
              <Package className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-bold text-slate-900 text-sm group-hover:text-amber-700">
                Catálogo de Produtos (1.115 SKUs)
              </h4>
              <p className="text-xs text-slate-500 mt-0.5">
                Cadastrar novos produtos, editar categorias e importar planilhas em lote.
              </p>
            </div>
          </button>
        </div>
      </main>

      {/* MODAL DE DETALHAMENTO DOS CARDS DO DASHBOARD */}
      {kpiModalType && kpiModalConfig && (
        <div
          onClick={() => setKpiModalType(null)}
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-6xl w-full max-h-[88vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150"
          >
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4 bg-slate-50/80">
              <div>
                <div className="flex items-center space-x-2.5">
                  <h3 className="text-lg font-black text-slate-900">{kpiModalConfig.title}</h3>
                  <span
                    className={`text-xs font-bold px-2.5 py-0.5 rounded-full border ${kpiModalConfig.badgeClass}`}
                  >
                    {kpiModalRecords.length} registro(s)
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">{kpiModalConfig.subtitle}</p>
              </div>
              <button
                onClick={() => setKpiModalType(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 rounded-lg transition-colors"
                title="Fechar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Toolbar (Busca + Exportar Excel) */}
            <div className="px-6 py-3 border-b border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3 bg-white">
              <div className="relative w-full sm:w-96">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={kpiModalSearch}
                  onChange={(e) => setKpiModalSearch(e.target.value)}
                  placeholder="Filtrar por loja, SKU, produto, setor, lote ou chamado..."
                  className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-amber-500 focus:outline-none text-slate-800"
                />
              </div>

              <div className="flex items-center space-x-2 self-end sm:self-center">
                {kpiModalRecords.length > 0 && (
                  <button
                    onClick={handleExportKpiModalExcel}
                    className="py-2 px-3.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-sm transition-colors flex items-center space-x-1.5"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    <span>Exportar Excel</span>
                  </button>
                )}
              </div>
            </div>

            {/* Modal Table Body */}
            <div className="flex-1 overflow-auto">
              {kpiModalRecords.length === 0 ? (
                <div className="p-12 text-center space-y-2">
                  <Package className="w-10 h-10 text-slate-300 mx-auto" />
                  <p className="text-sm font-bold text-slate-700">Nenhum item encontrado</p>
                  <p className="text-xs text-slate-500">
                    Não há registros nesta categoria com o filtro atual.
                  </p>
                </div>
              ) : (
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="sticky top-0 bg-slate-100/95 backdrop-blur border-b border-slate-200 text-slate-600 uppercase font-semibold z-10">
                    {kpiModalType === 'BAIXAS' ? (
                      <tr>
                        <th className="py-3 px-3">Loja</th>
                        <th className="py-3 px-3">SKU</th>
                        <th className="py-3 px-3">Produto</th>
                        <th className="py-3 px-3">Setor</th>
                        <th className="py-3 px-3 text-center">Qtd.</th>
                        <th className="py-3 px-3 text-center">Validade</th>
                        <th className="py-3 px-3 text-center">Status Baixa</th>
                        <th className="py-3 px-3 text-center">Data Baixa</th>
                        <th className="py-3 px-3">Chamado</th>
                        <th className="py-3 px-3">Motivo / Responsável</th>
                      </tr>
                    ) : (
                      <tr>
                        <th className="py-3 px-3">Loja</th>
                        <th className="py-3 px-3">SKU</th>
                        <th className="py-3 px-3">Produto</th>
                        <th className="py-3 px-3">Setor</th>
                        <th className="py-3 px-3 text-center">Qtd.</th>
                        <th className="py-3 px-3 text-center">Validade</th>
                        <th className="py-3 px-3 text-center">Dias Restantes</th>
                        <th className="py-3 px-3 text-center">Alerta</th>
                        <th className="py-3 px-3">Lote / Obs / Responsável</th>
                      </tr>
                    )}
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {kpiModalRecords.map((r) => {
                      const badge = getFaixaBadgeInfo(r.faixaAlerta as FaixaAlerta);
                      if (kpiModalType === 'BAIXAS') {
                        return (
                          <tr key={r.id} className="hover:bg-slate-50 transition-colors">
                            <td className="py-2.5 px-3 font-semibold text-slate-800 whitespace-nowrap">
                              {r.store.id} - {r.store.nome}
                            </td>
                            <td className="py-2.5 px-3 font-mono font-bold text-slate-900">
                              {r.sku}
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="font-bold text-slate-900 max-w-xs truncate">
                                {r.product.item}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {r.product.categoria}
                              </div>
                            </td>
                            <td className="py-2.5 px-3">
                              <span className="bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-md font-semibold text-[11px]">
                                {getLocalizacaoLabel(r.localizacao)}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-center font-bold">{r.quantidade}</td>
                            <td className="py-2.5 px-3 text-center font-semibold text-slate-700 whitespace-nowrap">
                              {formatarDataBr(r.dataValidade)}
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                  r.status === 'VENDIDO'
                                    ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                    : r.status === 'DESCARTADO'
                                    ? 'bg-rose-100 text-rose-800 border-rose-300'
                                    : 'bg-blue-100 text-blue-800 border-blue-300'
                                }`}
                              >
                                {r.status}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-center text-slate-700 whitespace-nowrap">
                              {formatarDataBr(r.dataBaixa)}
                            </td>
                            <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                              {r.numeroChamado || r.dataChamado ? (
                                <div>
                                  {r.numeroChamado && (
                                    <span className="font-mono font-bold block">
                                      {r.numeroChamado}
                                    </span>
                                  )}
                                  {r.dataChamado && (
                                    <span className="text-[10px] text-slate-500">
                                      {formatarDataBr(r.dataChamado)}
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <span className="text-slate-400">-</span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-slate-600 max-w-xs">
                              {r.motivoBaixa && <div className="truncate">{r.motivoBaixa}</div>}
                              {r.baixadoPor?.nome && (
                                <div className="text-[10px] text-slate-400">
                                  Por: {r.baixadoPor.nome}
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      }

                      return (
                        <tr key={r.id} className="hover:bg-slate-50 transition-colors">
                          <td className="py-2.5 px-3 font-semibold text-slate-800 whitespace-nowrap">
                            {r.store.id} - {r.store.nome}
                          </td>
                          <td className="py-2.5 px-3 font-mono font-bold text-slate-900">
                            {r.sku}
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="font-bold text-slate-900 max-w-xs truncate">
                              {r.product.item}
                            </div>
                            <div className="text-[11px] text-slate-500">{r.product.categoria}</div>
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-md font-semibold text-[11px]">
                              {getLocalizacaoLabel(r.localizacao)}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-center font-bold">{r.quantidade}</td>
                          <td className="py-2.5 px-3 text-center font-semibold text-slate-700 whitespace-nowrap">
                            {formatarDataBr(r.dataValidade)}
                          </td>
                          <td className="py-2.5 px-3 text-center font-bold whitespace-nowrap">
                            {r.diasRestantes < 0 ? (
                              <span className="text-red-600">
                                {r.diasRestantes}d (Vencido)
                              </span>
                            ) : r.diasRestantes === 0 ? (
                              <span className="text-orange-600">Vence hoje</span>
                            ) : (
                              <span>{r.diasRestantes}d</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-center whitespace-nowrap">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${badge.bgClass} ${badge.textClass} ${badge.borderClass}`}
                            >
                              {badge.label}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-slate-600 max-w-xs">
                            <div className="truncate">
                              {r.lote ? `Lote: ${r.lote}` : ''}
                              {r.lote && r.observacoes ? ' • ' : ''}
                              {r.observacoes || ''}
                            </div>
                            {r.registradoPor?.nome && (
                              <div className="text-[10px] text-slate-400">
                                Por: {r.registradoPor.nome}
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
              <span className="text-xs text-slate-500">
                Total exibido: <strong>{kpiModalRecords.length}</strong> registro(s)
              </span>
              <button
                onClick={() => setKpiModalType(null)}
                className="py-2 px-4 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl transition-colors"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
