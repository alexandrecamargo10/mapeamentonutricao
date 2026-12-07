'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import Navbar from '@/components/Navbar';
import {
  FileSpreadsheet,
  Download,
  Search,
  Calendar,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import {
  formatarDataBr,
  getFaixaBadgeInfo,
  getDateRangeForPreset,
  getLocalizacaoLabel,
  isDateWithinRange,
  type DateFilterPreset,
  type FaixaAlerta,
} from '@/lib/utils';
import { getCachedClientUser, fetchClientUser } from '@/lib/client-auth';

export default function RelatoriosAdminPage() {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<any>(() => getCachedClientUser());
  const [loading, setLoading] = useState<boolean>(() => !getCachedClientUser());

  const [stores, setStores] = useState<any[]>([]);
  const [selectedStoreId, setSelectedStoreId] = useState<string>('TODAS');
  const [selectedStatus, setSelectedStatus] = useState<string>('EM_MONITORAMENTO');
  const [selectedFaixa, setSelectedFaixa] = useState<string>('TODOS');
  const [searchTerm, setSearchTerm] = useState('');

  // Filtro de data
  const [datePreset, setDatePreset] = useState<DateFilterPreset>('TODOS');
  const [customStartDate, setCustomStartDate] = useState<string>('');
  const [customEndDate, setCustomEndDate] = useState<string>('');

  const dateRange = useMemo(
    () => getDateRangeForPreset(datePreset, customStartDate, customEndDate),
    [datePreset, customStartDate, customEndDate]
  );

  const [records, setRecords] = useState<any[]>([]);

  useEffect(() => {
    async function loadInit() {
      try {
        const [meUser, sRes] = await Promise.all([
          fetchClientUser(),
          fetch('/api/admin/stores'),
        ]);

        if (!meUser || (meUser.role !== 'ADMIN' && meUser.role !== 'SUPER_ADMIN')) {
          router.replace('/login');
          return;
        }
        setCurrentUser(meUser);

        if (sRes.ok) {
          const sData = await sRes.json();
          if (sData.stores) setStores(sData.stores);
        }
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    }
    loadInit();
  }, [router]);

  useEffect(() => {
    async function fetchReportData() {
      try {
        const url = `/api/admin/reports?storeId=${selectedStoreId}`;
        const res = await fetch(url);
        const data = await res.json();
        if (data.records) {
          setRecords(data.records);
        }
      } catch (err) {
        console.error(err);
      }
    }
    fetchReportData();
  }, [selectedStoreId]);

  // Base filtrada por período e busca textual (para os contadores dos 6 botões)
  const baseRecords = useMemo(() => {
    return records.filter((r) => {
      if (!isDateWithinRange(r.dataValidade, dateRange.startDate, dateRange.endDate)) {
        return false;
      }
      if (searchTerm) {
        const q = searchTerm.toLowerCase();
        const matchSku = r.sku.toLowerCase().includes(q);
        const matchItem = r.product.item.toLowerCase().includes(q);
        const matchStore = r.store.nome.toLowerCase().includes(q);
        const matchCat = r.product.categoria.toLowerCase().includes(q);
        const matchLoc = getLocalizacaoLabel(r.localizacao).toLowerCase().includes(q);
        const matchChamado = (r.numeroChamado || '').toLowerCase().includes(q);
        if (!matchSku && !matchItem && !matchStore && !matchCat && !matchLoc && !matchChamado) {
          return false;
        }
      }
      return true;
    });
  }, [records, dateRange.startDate, dateRange.endDate, searchTerm]);

  const counts = useMemo(() => {
    return {
      vencidos: baseRecords.filter((r) => r.faixaAlerta === 'VENCIDO').length,
      criticos: baseRecords.filter((r) => r.faixaAlerta === 'CRITICO').length,
      atencao: baseRecords.filter((r) => r.faixaAlerta === 'ATENCAO').length,
      regular: baseRecords.filter((r) => r.faixaAlerta === 'REGULAR').length,
      baixados: baseRecords.filter((r) => r.faixaAlerta === 'BAIXADO').length,
    };
  }, [baseRecords]);

  // Registros finais exibidos após Status e Faixa
  const filteredRecords = useMemo(() => {
    return baseRecords
      .filter((r) => {
        if (selectedStatus === 'EM_MONITORAMENTO' && r.status !== 'EM_MONITORAMENTO') return false;
        if (selectedStatus === 'BAIXADO' && r.status === 'EM_MONITORAMENTO') return false;
        if (selectedFaixa !== 'TODOS' && r.faixaAlerta !== selectedFaixa) return false;
        return true;
      })
      .sort((a, b) => {
        if (a.status === 'EM_MONITORAMENTO' && b.status !== 'EM_MONITORAMENTO') return -1;
        if (a.status !== 'EM_MONITORAMENTO' && b.status === 'EM_MONITORAMENTO') return 1;
        return a.diasRestantes - b.diasRestantes;
      });
  }, [baseRecords, selectedStatus, selectedFaixa]);

  const exportToExcel = () => {
    const rows = filteredRecords.map((r) => ({
      'Código Loja': r.storeId,
      'Nome da Loja': r.store.nome,
      SKU: r.sku,
      'Descrição do Item': r.product.item,
      Categoria: r.product.categoria,
      Localização: getLocalizacaoLabel(r.localizacao),
      Quantidade: r.quantidade,
      'Data de Validade': formatarDataBr(r.dataValidade),
      'Dias Restantes': r.diasRestantes,
      'Faixa de Alerta': r.faixaAlerta,
      Status: r.status,
      'Número do Chamado': r.numeroChamado || '',
      'Data do Chamado': r.dataChamado ? formatarDataBr(r.dataChamado) : '',
      'Motivo da Baixa': r.motivoBaixa || '',
      'Data da Baixa': r.dataBaixa ? formatarDataBr(r.dataBaixa) : '',
      Lote: r.lote || '',
      Observações: r.observacoes || '',
    }));

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Relatorio_Validades');

    const fileName = `Relatorio_Validades_CasasPedro_${new Date().toISOString().slice(0, 10)}.xlsx`;
    XLSX.writeFile(wb, fileName);
  };

  const exportToCSV = () => {
    const rows = filteredRecords.map((r) => ({
      Loja_ID: r.storeId,
      Loja_Nome: r.store.nome,
      SKU: r.sku,
      Item: r.product.item,
      Categoria: r.product.categoria,
      Localizacao: getLocalizacaoLabel(r.localizacao),
      Quantidade: r.quantidade,
      Data_Validade: formatarDataBr(r.dataValidade),
      Dias_Restantes: r.diasRestantes,
      Faixa_Alerta: r.faixaAlerta,
      Status: r.status,
      Numero_Chamado: r.numeroChamado || '',
      Data_Chamado: r.dataChamado ? formatarDataBr(r.dataChamado) : '',
      Motivo_Baixa: r.motivoBaixa || '',
    }));

    const ws = XLSX.utils.json_to_sheet(rows);
    const csvOutput = XLSX.utils.sheet_to_csv(ws);
    const blob = new Blob([csvOutput], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Relatorio_Validades_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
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
      <Navbar user={currentUser} />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">
              Relatórios de Validades
            </h1>
            <p className="text-xs text-slate-500 font-medium">
              Visão consolidada da rede (75 lojas) ou filtro específico por unidade
            </p>
          </div>

          <div className="flex items-center space-x-2">
            <button
              onClick={exportToCSV}
              className="py-2 px-3.5 bg-white hover:bg-slate-100 text-slate-700 font-semibold text-xs rounded-xl border border-slate-200 transition-colors flex items-center space-x-1.5 shadow-sm"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Exportar CSV</span>
            </button>

            <button
              onClick={exportToExcel}
              className="py-2 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow transition-colors flex items-center space-x-1.5"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Exportar Excel (.xlsx)</span>
            </button>
          </div>
        </div>

        {/* Faixa de Alerta Clicável (igual à aba Minha Loja) */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {/* Vencidos */}
          <button
            onClick={() => {
              setSelectedStatus('EM_MONITORAMENTO');
              setSelectedFaixa('VENCIDO');
            }}
            className={`p-3.5 rounded-xl border text-left transition-all ${
              selectedStatus === 'EM_MONITORAMENTO' && selectedFaixa === 'VENCIDO'
                ? 'bg-red-500 text-white border-red-600 shadow-md ring-2 ring-red-400'
                : 'bg-white text-slate-700 border-slate-200 hover:border-red-300'
            }`}
          >
            <div className="flex justify-between items-start">
              <span className="text-xs font-bold uppercase tracking-wider">🚨 Vencidos</span>
              <span
                className={`text-lg font-black ${
                  selectedStatus === 'EM_MONITORAMENTO' && selectedFaixa === 'VENCIDO'
                    ? 'text-white'
                    : 'text-red-600'
                }`}
              >
                {counts.vencidos}
              </span>
            </div>
            <p
              className={`text-[11px] mt-1 ${
                selectedStatus === 'EM_MONITORAMENTO' && selectedFaixa === 'VENCIDO'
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
              setSelectedStatus('EM_MONITORAMENTO');
              setSelectedFaixa('CRITICO');
            }}
            className={`p-3.5 rounded-xl border text-left transition-all ${
              selectedStatus === 'EM_MONITORAMENTO' && selectedFaixa === 'CRITICO'
                ? 'bg-orange-500 text-white border-orange-600 shadow-md ring-2 ring-orange-400'
                : 'bg-white text-slate-700 border-slate-200 hover:border-orange-300'
            }`}
          >
            <div className="flex justify-between items-start">
              <span className="text-xs font-bold uppercase tracking-wider">🟠 Críticos</span>
              <span
                className={`text-lg font-black ${
                  selectedStatus === 'EM_MONITORAMENTO' && selectedFaixa === 'CRITICO'
                    ? 'text-white'
                    : 'text-orange-600'
                }`}
              >
                {counts.criticos}
              </span>
            </div>
            <p
              className={`text-[11px] mt-1 ${
                selectedStatus === 'EM_MONITORAMENTO' && selectedFaixa === 'CRITICO'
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
              setSelectedStatus('EM_MONITORAMENTO');
              setSelectedFaixa('ATENCAO');
            }}
            className={`p-3.5 rounded-xl border text-left transition-all ${
              selectedStatus === 'EM_MONITORAMENTO' && selectedFaixa === 'ATENCAO'
                ? 'bg-amber-500 text-white border-amber-600 shadow-md ring-2 ring-amber-400'
                : 'bg-white text-slate-700 border-slate-200 hover:border-amber-300'
            }`}
          >
            <div className="flex justify-between items-start">
              <span className="text-xs font-bold uppercase tracking-wider">🟡 Atenção</span>
              <span
                className={`text-lg font-black ${
                  selectedStatus === 'EM_MONITORAMENTO' && selectedFaixa === 'ATENCAO'
                    ? 'text-white'
                    : 'text-amber-600'
                }`}
              >
                {counts.atencao}
              </span>
            </div>
            <p
              className={`text-[11px] mt-1 ${
                selectedStatus === 'EM_MONITORAMENTO' && selectedFaixa === 'ATENCAO'
                  ? 'text-amber-100'
                  : 'text-slate-500'
              }`}
            >
              8 a 30 dias
            </p>
          </button>

          {/* Em dia */}
          <button
            onClick={() => {
              setSelectedStatus('EM_MONITORAMENTO');
              setSelectedFaixa('REGULAR');
            }}
            className={`p-3.5 rounded-xl border text-left transition-all ${
              selectedStatus === 'EM_MONITORAMENTO' && selectedFaixa === 'REGULAR'
                ? 'bg-emerald-600 text-white border-emerald-700 shadow-md ring-2 ring-emerald-400'
                : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-300'
            }`}
          >
            <div className="flex justify-between items-start">
              <span className="text-xs font-bold uppercase tracking-wider">🟢 Em dia</span>
              <span
                className={`text-lg font-black ${
                  selectedStatus === 'EM_MONITORAMENTO' && selectedFaixa === 'REGULAR'
                    ? 'text-white'
                    : 'text-emerald-600'
                }`}
              >
                {counts.regular}
              </span>
            </div>
            <p
              className={`text-[11px] mt-1 ${
                selectedStatus === 'EM_MONITORAMENTO' && selectedFaixa === 'REGULAR'
                  ? 'text-emerald-100'
                  : 'text-slate-500'
              }`}
            >
              &gt; 30 dias
            </p>
          </button>

          {/* Todos em monitoramento */}
          <button
            onClick={() => {
              setSelectedStatus('EM_MONITORAMENTO');
              setSelectedFaixa('TODOS');
            }}
            className={`p-3.5 rounded-xl border text-left transition-all ${
              selectedStatus === 'EM_MONITORAMENTO' && selectedFaixa === 'TODOS'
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
              setSelectedStatus('BAIXADO');
              setSelectedFaixa('TODOS');
            }}
            className={`p-3.5 rounded-xl border text-left transition-all ${
              selectedStatus === 'BAIXADO'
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

        {/* Filter Controls Bar */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {/* Store selector */}
            <div>
              <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                Loja:
              </label>
              <select
                value={selectedStoreId}
                onChange={(e) => setSelectedStoreId(e.target.value)}
                className="w-full p-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:ring-2 focus:ring-amber-500 text-slate-800 font-semibold"
              >
                <option value="TODAS">🌐 Todas as Lojas</option>
                {stores.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.id} - {s.nome}
                  </option>
                ))}
              </select>
            </div>

            {/* Status selector */}
            <div>
              <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                Status do Item:
              </label>
              <select
                value={selectedStatus}
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedStatus(val);
                  if (val === 'BAIXADO' || val === 'TODOS') {
                    setSelectedFaixa('TODOS');
                  }
                }}
                className="w-full p-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:ring-2 focus:ring-amber-500 text-slate-800"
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
                  className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:ring-2 focus:ring-amber-500 text-slate-800"
                >
                  <option value="TODOS">Todo o período</option>
                  <option value="SEMANA">Esta semana</option>
                  <option value="MES">Este mês</option>
                  <option value="ANO">Este ano</option>
                  <option value="PERSONALIZADO">Período definido pelo usuário</option>
                </select>
              </div>
            </div>

            {/* Search Input */}
            <div>
              <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                Busca Rápida:
              </label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="SKU, produto, setor, loja ou chamado..."
                  className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:ring-2 focus:ring-amber-500"
                />
              </div>
            </div>
          </div>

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
              Mostrando <strong>{filteredRecords.length}</strong> registro(s) encontrado(s)
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {datePreset !== 'TODOS' && (
                <span className="text-amber-800 font-semibold bg-amber-50 px-2.5 py-0.5 rounded-lg border border-amber-200">
                  📅 {dateRange.label}
                </span>
              )}
              {selectedStoreId !== 'TODAS' && (
                <span className="text-amber-800 font-semibold bg-amber-50 px-2.5 py-0.5 rounded-lg border border-amber-200">
                  Filtro ativo: Loja {selectedStoreId}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Results Table */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-500 uppercase font-semibold">
                  <th className="py-3 px-3">Loja</th>
                  <th className="py-3 px-3">SKU</th>
                  <th className="py-3 px-3">Produto</th>
                  <th className="py-3 px-3">Setor</th>
                  <th className="py-3 px-3 text-center">Qtd.</th>
                  <th className="py-3 px-3 text-center">Validade</th>
                  <th className="py-3 px-3 text-center">Dias Restantes</th>
                  <th className="py-3 px-3 text-center">Alerta</th>
                  <th className="py-3 px-3">Status / Chamado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRecords.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-8 text-center text-slate-400">
                      Nenhum registro encontrado para estes filtros.
                    </td>
                  </tr>
                ) : (
                  filteredRecords.map((r) => {
                    const badge = getFaixaBadgeInfo(r.faixaAlerta as FaixaAlerta);
                    return (
                      <tr key={r.id} className="hover:bg-slate-50 transition-colors">
                        <td className="py-3 px-3 font-semibold text-slate-800">
                          {r.store.id} - {r.store.nome}
                        </td>
                        <td className="py-3 px-3 font-mono font-bold text-slate-900">{r.sku}</td>
                        <td className="py-3 px-3">
                          <div className="font-bold text-slate-800 max-w-xs truncate">
                            {r.product.item}
                          </div>
                          <div className="text-[11px] text-slate-500">{r.product.categoria}</div>
                        </td>
                        <td className="py-3 px-3">
                          <span className="bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-md font-semibold text-[11px]">
                            {getLocalizacaoLabel(r.localizacao)}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-center font-bold">{r.quantidade}</td>
                        <td className="py-3 px-3 text-center font-semibold text-slate-700">
                          {formatarDataBr(r.dataValidade)}
                        </td>
                        <td className="py-3 px-3 text-center font-bold">
                          {r.diasRestantes < 0 ? (
                            <span className="text-red-600">{r.diasRestantes}d (Vencido)</span>
                          ) : (
                            <span>{r.diasRestantes}d</span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-center">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${badge.bgClass} ${badge.textClass} ${badge.borderClass}`}
                          >
                            {badge.label}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          <span className="font-semibold text-slate-700 block">
                            {r.status}
                            {r.motivoBaixa ? ` (${r.motivoBaixa})` : ''}
                          </span>
                          {(r.numeroChamado || r.dataChamado) && (
                            <span className="text-[10px] text-slate-500">
                              {r.numeroChamado ? `Chamado: ${r.numeroChamado}` : 'Chamado'}
                              {r.dataChamado ? ` (${formatarDataBr(r.dataChamado)})` : ''}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  );
}
