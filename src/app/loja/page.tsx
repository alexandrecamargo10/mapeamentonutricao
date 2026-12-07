'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import Navbar from '@/components/Navbar';
import {
  Plus,
  Search,
  Printer,
  Calendar,
  Clock,
  Package,
  ArrowDownCircle,
  Trash2,
  ShoppingBag,
  Truck,
  Pencil,
  LayoutGrid,
  List,
  MapPin,
  FileText,
} from 'lucide-react';
import {
  formatarDataBr,
  getFaixaBadgeInfo,
  getDateRangeForPreset,
  getLocalizacaoLabel,
  LOCALIZACOES_LIST,
  normalizeLocalizacao,
  toDateInputValue,
  type DateFilterPreset,
  type FaixaAlerta,
  type LocalizacaoItem,
} from '@/lib/utils';
import { getCachedClientUser, fetchClientUser } from '@/lib/client-auth';

export default function LojaPage() {
  const router = useRouter();
  const [user, setUser] = useState<any>(() => getCachedClientUser());
  const [loading, setLoading] = useState<boolean>(() => !getCachedClientUser());

  // Store state
  const [currentStoreId, setCurrentStoreId] = useState<string>('');
  const [currentStoreNome, setCurrentStoreNome] = useState<string>('');
  const [records, setRecords] = useState<any[]>([]);
  const [counts, setCounts] = useState<any>({
    total: 0,
    ativos: 0,
    vencidos: 0,
    criticos: 0,
    atencao: 0,
    regular: 0,
    baixados: 0,
  });

  // View & Filter state
  const [viewMode, setViewMode] = useState<'cards' | 'list'>('cards');
  const [activeFaixa, setActiveFaixa] = useState<string>('TODOS');
  const [activeStatus, setActiveStatus] = useState<string>('EM_MONITORAMENTO');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Date filter state
  const [datePreset, setDatePreset] = useState<DateFilterPreset>('TODOS');
  const [customStartDate, setCustomStartDate] = useState<string>('');
  const [customEndDate, setCustomEndDate] = useState<string>('');

  const dateRange = useMemo(
    () => getDateRangeForPreset(datePreset, customStartDate, customEndDate),
    [datePreset, customStartDate, customEndDate]
  );

  // Modals state
  const [recordModalOpen, setRecordModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<any>(null);
  const [baixaModalOpen, setBaixaModalOpen] = useState(false);
  const [selectedRecord, setSelectedRecord] = useState<any>(null);

  // New / Edit record form state
  const [productSearch, setProductSearch] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<any>(null);
  const [quantidade, setQuantidade] = useState<number>(1);
  const [dataValidade, setDataValidade] = useState<string>('');
  const [localizacao, setLocalizacao] = useState<LocalizacaoItem>('PRATELEIRA');
  const [lote, setLote] = useState<string>('');
  const [observacoes, setObservacoes] = useState<string>('');
  const [savingRecord, setSavingRecord] = useState(false);
  const [formError, setFormError] = useState('');

  // Baixa form state
  const [baixaStatus, setBaixaStatus] = useState<string>('VENDIDO');
  const [baixaMotivo, setBaixaMotivo] = useState<string>('');
  const [numeroChamado, setNumeroChamado] = useState<string>('');
  const [dataChamado, setDataChamado] = useState<string>('');
  const [savingBaixa, setSavingBaixa] = useState(false);
  const [baixaError, setBaixaError] = useState('');

  // 1. Load Session
  useEffect(() => {
    async function loadUser() {
      try {
        const meUser = await fetchClientUser();
        if (!meUser) {
          router.replace('/login');
          return;
        }
        setUser(meUser);

        if (meUser.stores && meUser.stores.length > 0) {
          setCurrentStoreId((prev) => prev || meUser.stores[0].id);
          setCurrentStoreNome((prev) => prev || meUser.stores[0].nome);
        }
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    }
    loadUser();
  }, [router]);

  const fetchRecords = useCallback(async () => {
    if (!currentStoreId) return;
    try {
      const params = new URLSearchParams();
      params.set('storeId', currentStoreId);
      params.set('status', activeStatus);
      params.set('faixa', activeFaixa);
      if (searchQuery) params.set('search', searchQuery);
      if (dateRange.startDate) params.set('startDate', dateRange.startDate);
      if (dateRange.endDate) params.set('endDate', dateRange.endDate);

      const res = await fetch(`/api/validades?${params.toString()}`);
      const data = await res.json();
      if (data.records) {
        setRecords(data.records);
        setCounts(data.counts);
      }
    } catch (err) {
      console.error('Erro ao buscar validades:', err);
    }
  }, [currentStoreId, activeStatus, activeFaixa, searchQuery, dateRange.startDate, dateRange.endDate]);

  // 2. Load Store Records when filters change
  useEffect(() => {
    if (!currentStoreId) return;
    if (user?.stores) {
      const found = user.stores.find((s: any) => s.id === currentStoreId);
      if (found) setCurrentStoreNome(found.nome);
    }
    fetchRecords();
  }, [currentStoreId, user, fetchRecords]);

  // Product Search autocomplete
  useEffect(() => {
    if (!productSearch || productSearch.length < 2 || selectedProduct) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/products/search?q=${encodeURIComponent(productSearch)}`);
        const data = await res.json();
        if (data.products) {
          setSearchResults(data.products);
        }
      } catch (err) {
        console.error(err);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [productSearch, selectedProduct]);

  const handleStoreChange = (newStoreId: string) => {
    setCurrentStoreId(newStoreId);
  };

  // URL de impressão que preserva os filtros ativos e período selecionado
  const printHref = useMemo(() => {
    if (!currentStoreId) return '';
    const params = new URLSearchParams();
    params.set('storeId', currentStoreId);
    params.set('status', activeStatus);
    params.set('faixa', activeFaixa);
    if (dateRange.startDate) params.set('startDate', dateRange.startDate);
    if (dateRange.endDate) params.set('endDate', dateRange.endDate);
    if (dateRange.label) params.set('dateLabel', dateRange.label);
    if (searchQuery) params.set('search', searchQuery);
    return `/loja/imprimir?${params.toString()}`;
  }, [currentStoreId, activeStatus, activeFaixa, dateRange, searchQuery]);

  // Preset Date Helper
  const setPresetDate = (days: number) => {
    const d = new Date();
    d.setDate(d.getDate() + days);
    setDataValidade(toDateInputValue(d));
  };

  const openNewModal = () => {
    setEditingRecord(null);
    setSelectedProduct(null);
    setProductSearch('');
    setSearchResults([]);
    setQuantidade(1);
    setDataValidade('');
    setLocalizacao('PRATELEIRA');
    setLote('');
    setObservacoes('');
    setFormError('');
    setRecordModalOpen(true);
  };

  const openEditModal = (rec: any) => {
    setEditingRecord(rec);
    setSelectedProduct({
      sku: rec.sku,
      item: rec.product.item,
      categoria: rec.product.categoria,
    });
    setProductSearch(`${rec.sku} - ${rec.product.item}`);
    setSearchResults([]);
    setQuantidade(Number(rec.quantidade) || 1);
    setDataValidade(toDateInputValue(rec.dataValidade));
    setLocalizacao(normalizeLocalizacao(rec.localizacao));
    setLote(rec.lote || '');
    setObservacoes(rec.observacoes || '');
    setFormError('');
    setRecordModalOpen(true);
  };

  const openBaixaModal = (rec: any) => {
    setSelectedRecord(rec);
    setBaixaStatus('VENDIDO');
    setBaixaMotivo('');
    setNumeroChamado('');
    setDataChamado('');
    setBaixaError('');
    setBaixaModalOpen(true);
  };

  const handleSaveRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!selectedProduct) {
      setFormError('Selecione um produto do catálogo.');
      return;
    }
    if (!dataValidade) {
      setFormError('Informe a data de validade.');
      return;
    }

    setSavingRecord(true);
    try {
      const isEdit = Boolean(editingRecord);
      const endpoint = isEdit ? `/api/validades/${editingRecord.id}` : '/api/validades';
      const method = isEdit ? 'PATCH' : 'POST';

      const res = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          storeId: currentStoreId,
          sku: selectedProduct.sku,
          quantidade,
          dataValidade,
          localizacao,
          lote,
          observacoes,
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        setFormError(data.error || 'Erro ao salvar registro.');
        return;
      }

      setRecordModalOpen(false);
      setEditingRecord(null);
      await fetchRecords();
    } catch {
      setFormError('Falha ao comunicar com o servidor.');
    } finally {
      setSavingRecord(false);
    }
  };

  const handleSaveBaixa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRecord) return;
    setBaixaError('');

    setSavingBaixa(true);
    try {
      const res = await fetch(`/api/validades/${selectedRecord.id}/baixa`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: baixaStatus,
          motivoBaixa: baixaMotivo,
          numeroChamado,
          dataChamado,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setBaixaError(data.error || 'Erro ao dar baixa no item.');
        return;
      }

      setBaixaModalOpen(false);
      setSelectedRecord(null);
      setBaixaMotivo('');
      setNumeroChamado('');
      setDataChamado('');
      await fetchRecords();
    } catch {
      setBaixaError('Falha ao comunicar com o servidor.');
    } finally {
      setSavingBaixa(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-amber-600"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <Navbar
        user={user}
        currentStoreId={currentStoreId}
        onStoreChange={handleStoreChange}
        printHref={printHref}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Store Title Bar */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center space-x-3.5">
            <div className="w-12 h-12 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-700 font-black text-xl">
              📍
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <span className="text-xs font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200">
                  Loja {currentStoreId}
                </span>
                <span className="text-xs text-slate-500">
                  {user?.role === 'SUPER_ADMIN'
                    ? '(Super Admin)'
                    : user?.role === 'ADMIN'
                    ? '(Admin)'
                    : user?.role === 'ESTAGIARIO_360'
                    ? '(Estagiário 360)'
                    : '(Estagiário Padrão)'}
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                {currentStoreNome || `Loja ${currentStoreId}`}
              </h1>
            </div>
          </div>

          <div className="flex items-center space-x-3">
            <button
              onClick={openNewModal}
              className="flex-1 md:flex-initial py-2.5 px-4 bg-amber-600 hover:bg-amber-700 active:scale-[0.98] text-white font-bold text-sm rounded-xl shadow-sm transition-all flex items-center justify-center space-x-2"
            >
              <Plus className="w-4 h-4 stroke-[3]" />
              <span>Novo Registro de Validade</span>
            </button>

            {currentStoreId && (
              <button
                onClick={() => window.open(printHref, '_blank')}
                className="py-2.5 px-3.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-sm rounded-xl transition-colors flex items-center space-x-1.5 border border-slate-200"
                title="Imprimir lista com os itens exibidos no período selecionado"
              >
                <Printer className="w-4 h-4 text-slate-600" />
                <span className="hidden sm:inline">Imprimir Lista</span>
              </button>
            )}
          </div>
        </div>

        {/* Status / Faixas Filter Chips */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {/* Vencidos */}
          <button
            onClick={() => {
              setActiveStatus('EM_MONITORAMENTO');
              setActiveFaixa('VENCIDO');
            }}
            className={`p-3.5 rounded-xl border text-left transition-all ${
              activeStatus === 'EM_MONITORAMENTO' && activeFaixa === 'VENCIDO'
                ? 'bg-red-500 text-white border-red-600 shadow-md ring-2 ring-red-400'
                : 'bg-white text-slate-700 border-slate-200 hover:border-red-300'
            }`}
          >
            <div className="flex justify-between items-start">
              <span className="text-xs font-bold uppercase tracking-wider">🚨 Vencidos</span>
              <span
                className={`text-lg font-black ${
                  activeStatus === 'EM_MONITORAMENTO' && activeFaixa === 'VENCIDO'
                    ? 'text-white'
                    : 'text-red-600'
                }`}
              >
                {counts.vencidos}
              </span>
            </div>
            <p
              className={`text-[11px] mt-1 ${
                activeStatus === 'EM_MONITORAMENTO' && activeFaixa === 'VENCIDO'
                  ? 'text-red-100'
                  : 'text-slate-500'
              }`}
            >
              Passou da data
            </p>
          </button>

          {/* Críticos */}
          <button
            onClick={() => {
              setActiveStatus('EM_MONITORAMENTO');
              setActiveFaixa('CRITICO');
            }}
            className={`p-3.5 rounded-xl border text-left transition-all ${
              activeStatus === 'EM_MONITORAMENTO' && activeFaixa === 'CRITICO'
                ? 'bg-orange-500 text-white border-orange-600 shadow-md ring-2 ring-orange-400'
                : 'bg-white text-slate-700 border-slate-200 hover:border-orange-300'
            }`}
          >
            <div className="flex justify-between items-start">
              <span className="text-xs font-bold uppercase tracking-wider">🟠 Críticos</span>
              <span
                className={`text-lg font-black ${
                  activeStatus === 'EM_MONITORAMENTO' && activeFaixa === 'CRITICO'
                    ? 'text-white'
                    : 'text-orange-600'
                }`}
              >
                {counts.criticos}
              </span>
            </div>
            <p
              className={`text-[11px] mt-1 ${
                activeStatus === 'EM_MONITORAMENTO' && activeFaixa === 'CRITICO'
                  ? 'text-orange-100'
                  : 'text-slate-500'
              }`}
            >
              Até 7 dias
            </p>
          </button>

          {/* Atenção */}
          <button
            onClick={() => {
              setActiveStatus('EM_MONITORAMENTO');
              setActiveFaixa('ATENCAO');
            }}
            className={`p-3.5 rounded-xl border text-left transition-all ${
              activeStatus === 'EM_MONITORAMENTO' && activeFaixa === 'ATENCAO'
                ? 'bg-amber-500 text-white border-amber-600 shadow-md ring-2 ring-amber-400'
                : 'bg-white text-slate-700 border-slate-200 hover:border-amber-300'
            }`}
          >
            <div className="flex justify-between items-start">
              <span className="text-xs font-bold uppercase tracking-wider">🟡 Atenção</span>
              <span
                className={`text-lg font-black ${
                  activeStatus === 'EM_MONITORAMENTO' && activeFaixa === 'ATENCAO'
                    ? 'text-white'
                    : 'text-amber-600'
                }`}
              >
                {counts.atencao}
              </span>
            </div>
            <p
              className={`text-[11px] mt-1 ${
                activeStatus === 'EM_MONITORAMENTO' && activeFaixa === 'ATENCAO'
                  ? 'text-amber-100'
                  : 'text-slate-500'
              }`}
            >
              8 a 30 dias
            </p>
          </button>

          {/* Regular / Em dia */}
          <button
            onClick={() => {
              setActiveStatus('EM_MONITORAMENTO');
              setActiveFaixa('REGULAR');
            }}
            className={`p-3.5 rounded-xl border text-left transition-all ${
              activeStatus === 'EM_MONITORAMENTO' && activeFaixa === 'REGULAR'
                ? 'bg-emerald-600 text-white border-emerald-700 shadow-md ring-2 ring-emerald-400'
                : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-300'
            }`}
          >
            <div className="flex justify-between items-start">
              <span className="text-xs font-bold uppercase tracking-wider">🟢 Em dia</span>
              <span
                className={`text-lg font-black ${
                  activeStatus === 'EM_MONITORAMENTO' && activeFaixa === 'REGULAR'
                    ? 'text-white'
                    : 'text-emerald-600'
                }`}
              >
                {counts.regular}
              </span>
            </div>
            <p
              className={`text-[11px] mt-1 ${
                activeStatus === 'EM_MONITORAMENTO' && activeFaixa === 'REGULAR'
                  ? 'text-emerald-100'
                  : 'text-slate-500'
              }`}
            >
              &gt; 30 dias
            </p>
          </button>

          {/* Todos Ativos */}
          <button
            onClick={() => {
              setActiveStatus('EM_MONITORAMENTO');
              setActiveFaixa('TODOS');
            }}
            className={`p-3.5 rounded-xl border text-left transition-all ${
              activeStatus === 'EM_MONITORAMENTO' && activeFaixa === 'TODOS'
                ? 'bg-slate-800 text-white border-slate-900 shadow-md'
                : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
            }`}
          >
            <div className="flex justify-between items-start">
              <span className="text-xs font-bold uppercase tracking-wider">📦 Todos</span>
              <span className="text-lg font-black">
                {counts.vencidos + counts.criticos + counts.atencao + counts.regular}
              </span>
            </div>
            <p className="text-[11px] mt-1 opacity-80">Em monitoramento</p>
          </button>

          {/* Baixados */}
          <button
            onClick={() => {
              setActiveStatus('BAIXADO');
              setActiveFaixa('TODOS');
            }}
            className={`p-3.5 rounded-xl border text-left transition-all ${
              activeStatus === 'BAIXADO'
                ? 'bg-slate-700 text-white border-slate-800 shadow-md'
                : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
            }`}
          >
            <div className="flex justify-between items-start">
              <span className="text-xs font-bold uppercase tracking-wider">⚪ Baixados</span>
              <span className="text-lg font-black">{counts.baixados}</span>
            </div>
            <p className="text-[11px] mt-1 opacity-80">Histórico de saída</p>
          </button>
        </div>

        {/* Filters Bar: Status do Item, Filtro de Data, Busca e Visualização Miniatura/Lista */}
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-sm space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
            {/* Status do Item (igual a aba Relatórios) */}
            <div>
              <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                Status do Item:
              </label>
              <select
                value={activeStatus}
                onChange={(e) => {
                  const val = e.target.value;
                  setActiveStatus(val);
                  if (val === 'BAIXADO' || val === 'TODOS') {
                    setActiveFaixa('TODOS');
                  }
                }}
                className="w-full p-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:ring-2 focus:ring-amber-500 text-slate-800 font-medium"
              >
                <option value="TODOS">Todos os Status</option>
                <option value="EM_MONITORAMENTO">Apenas em Monitoramento (Salão)</option>
                <option value="BAIXADO">Apenas Baixados (Saídas)</option>
              </select>
            </div>

            {/* Filtro de Data */}
            <div>
              <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                Período (Data de Validade):
              </label>
              <div className="relative">
                <Calendar className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <select
                  value={datePreset}
                  onChange={(e) => setDatePreset(e.target.value as DateFilterPreset)}
                  className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:ring-2 focus:ring-amber-500 text-slate-800 font-medium"
                >
                  <option value="TODOS">Todo o período</option>
                  <option value="SEMANA">Esta semana</option>
                  <option value="MES">Este mês</option>
                  <option value="ANO">Este ano</option>
                  <option value="PERSONALIZADO">Período definido pelo usuário</option>
                </select>
              </div>
            </div>

            {/* Busca */}
            <div>
              <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                Busca Rápida:
              </label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="SKU, nome, setor, lote ou chamado..."
                  className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:ring-2 focus:ring-amber-500 focus:outline-none text-slate-800 placeholder:text-slate-400"
                />
              </div>
            </div>

            {/* Botão de Visualização Miniatura / Lista */}
            <div className="flex items-center justify-between sm:justify-end gap-2">
              <div className="inline-flex bg-slate-100 p-1 rounded-xl border border-slate-200">
                <button
                  type="button"
                  onClick={() => setViewMode('cards')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center space-x-1.5 transition-all ${
                    viewMode === 'cards'
                      ? 'bg-white text-amber-800 shadow-sm'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  <span>Miniatura</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center space-x-1.5 transition-all ${
                    viewMode === 'list'
                      ? 'bg-white text-amber-800 shadow-sm'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <List className="w-3.5 h-3.5" />
                  <span>Lista</span>
                </button>
              </div>
            </div>
          </div>

          {/* Inputs extras quando Período Personalizado está selecionado */}
          {datePreset === 'PERSONALIZADO' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                  Data Inicial:
                </label>
                <input
                  type="date"
                  value={customStartDate}
                  onChange={(e) => setCustomStartDate(e.target.value)}
                  className="w-full p-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:ring-2 focus:ring-amber-500 text-slate-800"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                  Data Final:
                </label>
                <input
                  type="date"
                  value={customEndDate}
                  onChange={(e) => setCustomEndDate(e.target.value)}
                  className="w-full p-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:ring-2 focus:ring-amber-500 text-slate-800"
                />
              </div>
            </div>
          )}

          <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 font-medium">
            <span>
              Exibindo <strong>{records.length}</strong> registro(s) encontrado(s)
            </span>
            {datePreset !== 'TODOS' && (
              <span className="text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-lg font-semibold">
                📅 {dateRange.label}
              </span>
            )}
          </div>
        </div>

        {/* Product Cards (Miniatura) OR Table (Lista) */}
        {records.length === 0 ? (
          <div className="bg-white rounded-2xl p-12 border border-slate-200/80 text-center space-y-3 shadow-sm">
            <Package className="w-12 h-12 text-slate-300 mx-auto" />
            <h3 className="text-base font-bold text-slate-800">Nenhum registro encontrado</h3>
            <p className="text-sm text-slate-500 max-w-sm mx-auto">
              Não há produtos correspondentes a este filtro na Loja {currentStoreId}. Clique em
              &quot;Novo Registro de Validade&quot; para cadastrar novos lotes.
            </p>
          </div>
        ) : viewMode === 'cards' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {records.map((rec) => {
              const badge = getFaixaBadgeInfo(rec.faixaAlerta as FaixaAlerta);
              return (
                <div
                  key={rec.id}
                  className={`bg-white rounded-2xl p-5 border shadow-sm flex flex-col justify-between transition-all hover:shadow-md ${
                    rec.faixaAlerta === 'VENCIDO'
                      ? 'border-red-300 bg-red-50/20'
                      : rec.faixaAlerta === 'CRITICO'
                      ? 'border-orange-300 bg-orange-50/20'
                      : 'border-slate-200'
                  }`}
                >
                  <div className="space-y-3">
                    {/* Header card: SKU + Localização + Badge */}
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center space-x-1.5">
                        <span className="text-xs font-mono font-bold bg-slate-100 text-slate-700 px-2 py-0.5 rounded-md border border-slate-200">
                          SKU {rec.sku}
                        </span>
                        <span className="text-[11px] font-semibold bg-amber-50 text-amber-800 px-2 py-0.5 rounded-md border border-amber-200 flex items-center space-x-1">
                          <MapPin className="w-3 h-3" />
                          <span>{getLocalizacaoLabel(rec.localizacao)}</span>
                        </span>
                      </div>
                      <span
                        className={`text-xs px-2.5 py-0.5 rounded-full font-bold border flex items-center space-x-1 ${badge.bgClass} ${badge.textClass} ${badge.borderClass}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${badge.dotColor}`}></span>
                        <span>{badge.label}</span>
                      </span>
                    </div>

                    {/* Product Name & Category */}
                    <div>
                      <h4 className="text-base font-bold text-slate-900 leading-snug line-clamp-2">
                        {rec.product.item}
                      </h4>
                      <p className="text-xs font-medium text-slate-500 mt-0.5">
                        {rec.product.categoria}
                      </p>
                    </div>

                    {/* Details Grid */}
                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 text-xs">
                      <div className="bg-slate-50 p-2 rounded-xl">
                        <span className="text-slate-400 block text-[10px] font-semibold uppercase">
                          Validade
                        </span>
                        <span className="font-bold text-slate-800">
                          {formatarDataBr(rec.dataValidade)}
                        </span>
                      </div>

                      <div className="bg-slate-50 p-2 rounded-xl">
                        <span className="text-slate-400 block text-[10px] font-semibold uppercase">
                          Quantidade
                        </span>
                        <span className="font-bold text-slate-800">{rec.quantidade} un.</span>
                      </div>
                    </div>

                    {/* Days indicator & Batch */}
                    <div className="flex items-center justify-between text-xs pt-1">
                      <div className="flex items-center space-x-1.5">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        <span className="font-semibold text-slate-600">
                          {rec.diasRestantes < 0
                            ? `Vencido há ${Math.abs(rec.diasRestantes)} dia(s)`
                            : rec.diasRestantes === 0
                            ? 'Vence hoje!'
                            : `${rec.diasRestantes} dia(s) restante(s)`}
                        </span>
                      </div>

                      {rec.lote && (
                        <span className="text-[11px] text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                          Lote: {rec.lote}
                        </span>
                      )}
                    </div>

                    {rec.observacoes && (
                      <p className="text-[11px] text-slate-500 italic line-clamp-2">
                        Obs: {rec.observacoes}
                      </p>
                    )}
                  </div>

                  {/* Bottom Action */}
                  <div className="mt-4 pt-3 border-t border-slate-100 space-y-2">
                    {rec.status === 'EM_MONITORAMENTO' ? (
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => openEditModal(rec)}
                          className="py-2 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-colors flex items-center justify-center space-x-1 border border-slate-200"
                          title="Editar registro"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Editar</span>
                        </button>
                        <button
                          onClick={() => openBaixaModal(rec)}
                          className="flex-1 py-2 px-3 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl transition-colors flex items-center justify-center space-x-1.5 shadow-sm active:scale-95"
                        >
                          <ArrowDownCircle className="w-3.5 h-3.5" />
                          <span>Dar Baixa no Item</span>
                        </button>
                      </div>
                    ) : (
                      <div className="w-full bg-slate-100 p-2.5 rounded-xl text-xs text-slate-600 font-medium space-y-1">
                        <div className="flex items-center justify-between">
                          <span>
                            Baixado: <strong className="text-slate-900">{rec.status}</strong> em{' '}
                            {formatarDataBr(rec.dataBaixa)}
                          </span>
                          <button
                            onClick={() => openEditModal(rec)}
                            className="p-1 text-slate-500 hover:text-amber-700 rounded"
                            title="Editar informações do registro"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        {(rec.numeroChamado || rec.dataChamado) && (
                          <div className="text-[11px] text-slate-500 flex items-center space-x-1.5">
                            <FileText className="w-3 h-3 text-slate-400 shrink-0" />
                            <span>
                              {rec.numeroChamado ? `Chamado: ${rec.numeroChamado}` : 'Chamado'}
                              {rec.dataChamado ? ` (${formatarDataBr(rec.dataChamado)})` : ''}
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          /* LIST VIEW */
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-500 uppercase font-semibold">
                    <th className="py-3 px-3">SKU</th>
                    <th className="py-3 px-3">Produto</th>
                    <th className="py-3 px-3">Setor</th>
                    <th className="py-3 px-3 text-center">Qtd.</th>
                    <th className="py-3 px-3 text-center">Validade</th>
                    <th className="py-3 px-3 text-center">Dias / Alerta</th>
                    <th className="py-3 px-3">Status / Chamado</th>
                    <th className="py-3 px-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {records.map((rec) => {
                    const badge = getFaixaBadgeInfo(rec.faixaAlerta as FaixaAlerta);
                    return (
                      <tr key={rec.id} className="hover:bg-slate-50 transition-colors">
                        <td className="py-3 px-3 font-mono font-bold text-slate-900">{rec.sku}</td>
                        <td className="py-3 px-3">
                          <div className="font-bold text-slate-900 max-w-xs truncate">
                            {rec.product.item}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {rec.product.categoria}
                            {rec.lote ? ` • Lote: ${rec.lote}` : ''}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <span className="bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-md font-semibold text-[11px]">
                            {getLocalizacaoLabel(rec.localizacao)}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-center font-bold text-slate-800">
                          {rec.quantidade}
                        </td>
                        <td className="py-3 px-3 text-center font-semibold text-slate-700">
                          {formatarDataBr(rec.dataValidade)}
                        </td>
                        <td className="py-3 px-3 text-center">
                          <span
                            className={`inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${badge.bgClass} ${badge.textClass} ${badge.borderClass}`}
                          >
                            <span>
                              {rec.status !== 'EM_MONITORAMENTO'
                                ? 'Baixado'
                                : rec.diasRestantes < 0
                                ? `${rec.diasRestantes}d (Vencido)`
                                : `${rec.diasRestantes}d`}
                            </span>
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          <span className="font-semibold text-slate-700 block">{rec.status}</span>
                          {(rec.numeroChamado || rec.dataChamado) && (
                            <span className="text-[10px] text-slate-500">
                              {rec.numeroChamado ? `Ch: ${rec.numeroChamado}` : ''}
                              {rec.dataChamado ? ` (${formatarDataBr(rec.dataChamado)})` : ''}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right">
                          <div className="inline-flex items-center space-x-1.5">
                            <button
                              onClick={() => openEditModal(rec)}
                              className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg transition-colors"
                              title="Editar registro"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            {rec.status === 'EM_MONITORAMENTO' && (
                              <button
                                onClick={() => openBaixaModal(rec)}
                                className="py-1.5 px-2.5 bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold rounded-lg transition-colors"
                              >
                                Dar Baixa
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>

      {/* MODAL: Novo / Editar Registro de Validade */}
      {recordModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-5 max-h-[92vh] overflow-y-auto animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  {editingRecord ? 'Editar Registro de Validade' : 'Novo Registro de Validade'}
                </h3>
                <p className="text-xs text-slate-500">
                  Loja {currentStoreId} – {currentStoreNome}
                </p>
              </div>
              <button
                onClick={() => setRecordModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                ✕
              </button>
            </div>

            {formError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-xl font-medium">
                {formError}
              </div>
            )}

            <form onSubmit={handleSaveRecord} className="space-y-4">
              {/* Product Search */}
              <div className="space-y-1 relative">
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                  1. Produto (Catálogo de SKUs)
                </label>
                <div className="relative">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={productSearch}
                    onChange={(e) => {
                      setProductSearch(e.target.value);
                      if (selectedProduct) setSelectedProduct(null);
                    }}
                    placeholder="Digite o SKU ou nome do item..."
                    className="w-full pl-9 pr-3 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:ring-2 focus:ring-amber-500 text-slate-900"
                  />
                </div>

                {/* Autocomplete dropdown */}
                {searchResults.length > 0 && !selectedProduct && (
                  <div className="absolute z-20 left-0 right-0 mt-1 max-h-56 overflow-y-auto bg-white border border-slate-200 rounded-xl shadow-xl divide-y divide-slate-100">
                    {searchResults.map((p) => (
                      <button
                        key={p.sku}
                        type="button"
                        onClick={() => {
                          setSelectedProduct(p);
                          setProductSearch(`${p.sku} - ${p.item}`);
                          setSearchResults([]);
                        }}
                        className="w-full text-left p-2.5 hover:bg-amber-50/60 transition-colors flex items-center justify-between text-xs"
                      >
                        <div>
                          <p className="font-bold text-slate-900">{p.item}</p>
                          <p className="text-slate-400 text-[11px]">Categoria: {p.categoria}</p>
                        </div>
                        <span className="font-mono bg-slate-100 text-slate-700 px-2 py-0.5 rounded font-bold">
                          {p.sku}
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                {selectedProduct && (
                  <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-xl flex items-center justify-between">
                    <div>
                      <span className="text-[11px] font-bold text-amber-800 uppercase block">
                        Produto Selecionado
                      </span>
                      <p className="text-xs font-bold text-slate-900">{selectedProduct.item}</p>
                      <p className="text-[11px] text-slate-500">
                        SKU: {selectedProduct.sku} | Categoria: {selectedProduct.categoria}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedProduct(null);
                        setProductSearch('');
                      }}
                      className="text-xs text-rose-600 font-semibold hover:underline"
                    >
                      Trocar
                    </button>
                  </div>
                )}
              </div>

              {/* Setor / Localização */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                  2. Localização na Loja
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {LOCALIZACOES_LIST.map((loc) => (
                    <button
                      key={loc.value}
                      type="button"
                      onClick={() => setLocalizacao(loc.value)}
                      className={`py-2 px-2.5 rounded-xl border text-xs font-bold transition-all text-center ${
                        localizacao === loc.value
                          ? 'border-amber-600 bg-amber-50 text-amber-900 ring-2 ring-amber-400'
                          : 'border-slate-200 bg-slate-50 hover:bg-white text-slate-700'
                      }`}
                    >
                      {loc.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Quantidade */}
              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                  3. Quantidade em Loja
                </label>
                <div className="flex items-center space-x-2">
                  <button
                    type="button"
                    onClick={() => setQuantidade(Math.max(1, quantidade - 1))}
                    className="w-10 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold flex items-center justify-center text-lg"
                  >
                    -
                  </button>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    required
                    value={quantidade}
                    onChange={(e) => setQuantidade(parseFloat(e.target.value) || 1)}
                    className="flex-1 py-2 text-center font-bold text-base bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:ring-2 focus:ring-amber-500"
                  />
                  <button
                    type="button"
                    onClick={() => setQuantidade(quantidade + 1)}
                    className="w-10 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold flex items-center justify-center text-lg"
                  >
                    +
                  </button>
                </div>
              </div>

              {/* Data de Validade & Presets */}
              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                  4. Data de Validade
                </label>
                <input
                  type="date"
                  required
                  value={dataValidade}
                  onChange={(e) => setDataValidade(e.target.value)}
                  className="w-full py-2.5 px-3 bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:ring-2 focus:ring-amber-500 text-slate-900 font-medium"
                />

                {/* Preset shortcuts */}
                <div className="flex items-center space-x-2 pt-1">
                  <span className="text-[11px] text-slate-400 font-semibold">Atalhos:</span>
                  <button
                    type="button"
                    onClick={() => setPresetDate(7)}
                    className="text-xs bg-slate-100 hover:bg-slate-200 text-slate-700 px-2 py-1 rounded-lg font-medium"
                  >
                    +7 dias
                  </button>
                  <button
                    type="button"
                    onClick={() => setPresetDate(15)}
                    className="text-xs bg-slate-100 hover:bg-slate-200 text-slate-700 px-2 py-1 rounded-lg font-medium"
                  >
                    +15 dias
                  </button>
                  <button
                    type="button"
                    onClick={() => setPresetDate(30)}
                    className="text-xs bg-slate-100 hover:bg-slate-200 text-slate-700 px-2 py-1 rounded-lg font-medium"
                  >
                    +30 dias
                  </button>
                  <button
                    type="button"
                    onClick={() => setPresetDate(60)}
                    className="text-xs bg-slate-100 hover:bg-slate-200 text-slate-700 px-2 py-1 rounded-lg font-medium"
                  >
                    +60 dias
                  </button>
                </div>
              </div>

              {/* Lote & Observações (Opcionais) */}
              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Lote (Opcional)
                  </label>
                  <input
                    type="text"
                    value={lote}
                    onChange={(e) => setLote(e.target.value)}
                    placeholder="Ex: L2409"
                    className="w-full py-2 px-3 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Observação
                  </label>
                  <input
                    type="text"
                    value={observacoes}
                    onChange={(e) => setObservacoes(e.target.value)}
                    placeholder="Ex: Gôndola 2"
                    className="w-full py-2 px-3 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:bg-white"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setRecordModalOpen(false)}
                  className="py-2.5 px-4 text-sm font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingRecord}
                  className="py-2.5 px-5 bg-amber-600 hover:bg-amber-700 text-white font-bold text-sm rounded-xl shadow-md transition-all disabled:opacity-60"
                >
                  {savingRecord
                    ? 'Salvando...'
                    : editingRecord
                    ? 'Salvar Alterações'
                    : 'Salvar Validade'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Dar Baixa (sem opção "Doado", com Número e Data do Chamado) */}
      {baixaModalOpen && selectedRecord && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-5 max-h-[92vh] overflow-y-auto animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Dar Baixa no Item</h3>
                <p className="text-xs text-slate-500">
                  {selectedRecord.product.item} ({selectedRecord.quantidade} un.)
                </p>
              </div>
              <button
                onClick={() => setBaixaModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                ✕
              </button>
            </div>

            {baixaError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-xl font-medium">
                {baixaError}
              </div>
            )}

            <form onSubmit={handleSaveBaixa} className="space-y-4">
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                Motivo / Destino da Saída:
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {/* Vendido */}
                <button
                  type="button"
                  onClick={() => setBaixaStatus('VENDIDO')}
                  className={`p-3 rounded-xl border text-left flex items-start space-x-2 transition-all ${
                    baixaStatus === 'VENDIDO'
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-900 ring-2 ring-emerald-400'
                      : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <ShoppingBag className="w-4 h-4 mt-0.5 text-emerald-600 shrink-0" />
                  <div>
                    <strong className="block text-xs">Vendido</strong>
                    <span className="text-[10px] text-slate-500">Promoção / Venda</span>
                  </div>
                </button>

                {/* Descartado */}
                <button
                  type="button"
                  onClick={() => setBaixaStatus('DESCARTADO')}
                  className={`p-3 rounded-xl border text-left flex items-start space-x-2 transition-all ${
                    baixaStatus === 'DESCARTADO'
                      ? 'border-rose-600 bg-rose-50 text-rose-900 ring-2 ring-rose-400'
                      : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <Trash2 className="w-4 h-4 mt-0.5 text-rose-600 shrink-0" />
                  <div>
                    <strong className="block text-xs">Descartado</strong>
                    <span className="text-[10px] text-slate-500">Perda / Vencido</span>
                  </div>
                </button>

                {/* Retirado */}
                <button
                  type="button"
                  onClick={() => setBaixaStatus('RETIRADO')}
                  className={`p-3 rounded-xl border text-left flex items-start space-x-2 transition-all ${
                    baixaStatus === 'RETIRADO'
                      ? 'border-blue-600 bg-blue-50 text-blue-900 ring-2 ring-blue-400'
                      : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <Truck className="w-4 h-4 mt-0.5 text-blue-600 shrink-0" />
                  <div>
                    <strong className="block text-xs">Retirado</strong>
                    <span className="text-[10px] text-slate-500">Devolvido ao CD</span>
                  </div>
                </button>
              </div>

              {/* Número do chamado e Data do chamado */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Número do Chamado
                  </label>
                  <input
                    type="text"
                    value={numeroChamado}
                    onChange={(e) => setNumeroChamado(e.target.value)}
                    placeholder="Ex: CH-2026-0012"
                    className="w-full p-2.5 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:ring-2 focus:ring-amber-500 text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Data do Chamado
                  </label>
                  <input
                    type="date"
                    value={dataChamado}
                    onChange={(e) => setDataChamado(e.target.value)}
                    className="w-full p-2.5 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:ring-2 focus:ring-amber-500 text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Observação / Justificativa
                </label>
                <textarea
                  rows={2}
                  value={baixaMotivo}
                  onChange={(e) => setBaixaMotivo(e.target.value)}
                  placeholder="Informação adicional sobre a baixa..."
                  className="w-full p-2.5 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:ring-2 focus:ring-amber-500 text-slate-900"
                ></textarea>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setBaixaModalOpen(false)}
                  className="py-2 px-3 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingBaixa}
                  className="py-2 px-4 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl shadow-md transition-all disabled:opacity-60"
                >
                  {savingBaixa ? 'Processando...' : 'Confirmar Baixa'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
