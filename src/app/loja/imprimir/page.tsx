'use client';

import React, { useEffect, useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { Printer, ArrowLeft } from 'lucide-react';
import {
  formatarDataBr,
  LOCALIZACOES_LIST,
  normalizeLocalizacao,
  parseDateInputSafe,
} from '@/lib/utils';

function ImprimirContent() {
  const searchParams = useSearchParams();
  const storeId = searchParams.get('storeId') || '';
  const status = searchParams.get('status') || 'EM_MONITORAMENTO';
  const faixa = searchParams.get('faixa') || 'TODOS';
  const startDate = searchParams.get('startDate') || '';
  const endDate = searchParams.get('endDate') || '';
  const dateLabel = searchParams.get('dateLabel') || '';
  const search = searchParams.get('search') || '';

  const [loading, setLoading] = useState(true);
  const [records, setRecords] = useState<any[]>([]);
  const [storeNome, setStoreNome] = useState<string>('');

  useEffect(() => {
    async function loadData() {
      if (!storeId) {
        setLoading(false);
        return;
      }
      try {
        const params = new URLSearchParams();
        params.set('storeId', storeId);
        params.set('status', status);
        params.set('faixa', faixa);
        if (startDate) params.set('startDate', startDate);
        if (endDate) params.set('endDate', endDate);
        if (search) params.set('search', search);

        const res = await fetch(`/api/validades?${params.toString()}`);
        const data = await res.json();
        if (data.records) {
          setRecords(data.records);
          if (data.records.length > 0 && data.records[0].store) {
            setStoreNome(data.records[0].store.nome);
          }
        }
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, [storeId, status, faixa, startDate, endDate, search]);

  if (loading) {
    return (
      <div className="p-8 text-center text-sm text-slate-500">
        Carregando checklist de impressão...
      </div>
    );
  }

  const hojeFormatado = new Date().toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const periodDisplay =
    dateLabel ||
    (startDate && endDate
      ? `${formatarDataBr(parseDateInputSafe(startDate))} a ${formatarDataBr(parseDateInputSafe(endDate))}`
      : startDate
      ? `A partir de ${formatarDataBr(parseDateInputSafe(startDate))}`
      : endDate
      ? `Até ${formatarDataBr(parseDateInputSafe(endDate))}`
      : 'Todo o período');

  const statusDisplay =
    status === 'TODOS'
      ? 'Todos os Status'
      : status === 'BAIXADO'
      ? 'Apenas Baixados'
      : 'Em Monitoramento';

  // Agrupa os registros dentro das 4 categorias obrigatórias: Prateleira, Checkout, Geladeira e Suplementos
  const groupedByLocalizacao = LOCALIZACOES_LIST.map((loc) => ({
    ...loc,
    items: records.filter((r) => normalizeLocalizacao(r.localizacao) === loc.value),
  }));

  return (
    <div className="min-h-screen bg-white text-black p-6 font-sans">
      {/* Action bar for screen only */}
      <div className="no-print flex items-center justify-between bg-slate-100 p-4 rounded-xl mb-6 border border-slate-200">
        <div className="flex items-center space-x-2">
          <button
            onClick={() => window.history.back()}
            className="p-2 hover:bg-slate-200 rounded-lg text-slate-600"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <span className="font-bold text-sm text-slate-800 block">
              Visualização de Impressão (Checklist A4 por Setor)
            </span>
            <span className="text-xs text-slate-500">
              Período: {periodDisplay} • {records.length} item(ns)
            </span>
          </div>
        </div>

        <button
          onClick={() => window.print()}
          className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold text-sm rounded-xl shadow flex items-center space-x-2"
        >
          <Printer className="w-4 h-4" />
          <span>Imprimir Agora (Ctrl + P)</span>
        </button>
      </div>

      {/* Header Document */}
      <div className="border-b-2 border-black pb-4 mb-5">
        <div className="flex justify-between items-start gap-4">
          <div>
            <h1 className="text-2xl font-black tracking-tight">
              CASAS PEDRO – CONTROLE DE QUALIDADE
            </h1>
            <h2 className="text-base font-bold text-slate-700">
              Checklist de Validades – Loja {storeId} {storeNome ? `(${storeNome})` : ''}
            </h2>
            <p className="text-xs text-slate-600 mt-1">
              <strong>Período:</strong> {periodDisplay} &nbsp;|&nbsp;{' '}
              <strong>Status:</strong> {statusDisplay}
              {faixa !== 'TODOS' ? ` | Faixa: ${faixa}` : ''}
              {search ? ` | Busca: "${search}"` : ''}
            </p>
          </div>
          <div className="text-right text-xs shrink-0">
            <p>
              <strong>Emissão:</strong> {hojeFormatado}
            </p>
            <p>
              <strong>Total de Itens:</strong> {records.length}
            </p>
          </div>
        </div>
      </div>

      {/* Sections divided into the 4 categories: Prateleira, Checkout, Geladeira, Suplementos */}
      <div className="space-y-6">
        {groupedByLocalizacao.map((section) => (
          <section key={section.value} className="break-inside-avoid-page">
            <div className="flex items-center justify-between bg-slate-200/80 border-y-2 border-black px-3 py-1.5 mb-2">
              <h3 className="text-sm font-black uppercase tracking-wider text-black">
                {section.label}
              </h3>
              <span className="text-xs font-bold text-slate-800">
                {section.items.length} item(ns)
              </span>
            </div>

            {section.items.length === 0 ? (
              <p className="text-xs text-slate-500 italic px-3 py-2 border-b border-slate-200">
                Nenhum item registrado em {section.label} para o filtro/período selecionado.
              </p>
            ) : (
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-black text-left bg-slate-50">
                    <th className="py-1.5 px-1 w-8 text-center font-bold">Conf.</th>
                    <th className="py-1.5 px-2 w-16 font-bold">SKU</th>
                    <th className="py-1.5 px-2 font-bold">Produto</th>
                    <th className="py-1.5 px-2 w-24 font-bold">Categoria</th>
                    <th className="py-1.5 px-2 w-12 text-center font-bold">Qtd.</th>
                    <th className="py-1.5 px-2 w-20 text-center font-bold">Validade</th>
                    <th className="py-1.5 px-2 w-24 text-center font-bold">Status/Dias</th>
                    <th className="py-1.5 px-2 w-28 font-bold">Obs / Lote / Chamado</th>
                  </tr>
                </thead>
                <tbody>
                  {section.items.map((r, idx) => (
                    <tr
                      key={r.id}
                      className={`border-b border-slate-300 ${idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/60'}`}
                    >
                      <td className="py-2 px-1 text-center">
                        <div className="w-4 h-4 border-2 border-black rounded mx-auto"></div>
                      </td>
                      <td className="py-2 px-2 font-mono font-bold">{r.sku}</td>
                      <td className="py-2 px-2 font-medium">{r.product.item}</td>
                      <td className="py-2 px-2 text-slate-600">{r.product.categoria}</td>
                      <td className="py-2 px-2 text-center font-bold">{r.quantidade}</td>
                      <td className="py-2 px-2 text-center font-bold">
                        {formatarDataBr(r.dataValidade)}
                      </td>
                      <td className="py-2 px-2 text-center">
                        {r.status !== 'EM_MONITORAMENTO' ? (
                          <span className="font-bold px-1.5 py-0.5 rounded text-[10px] bg-slate-200 text-slate-900">
                            {r.status}
                          </span>
                        ) : (
                          <span
                            className={`font-bold px-1.5 py-0.5 rounded text-[10px] ${
                              r.faixaAlerta === 'VENCIDO'
                                ? 'bg-red-200 text-red-900'
                                : r.faixaAlerta === 'CRITICO'
                                ? 'bg-orange-200 text-orange-900'
                                : r.faixaAlerta === 'ATENCAO'
                                ? 'bg-amber-100 text-amber-900'
                                : 'bg-slate-100 text-slate-800'
                            }`}
                          >
                            {r.diasRestantes < 0
                              ? `${r.diasRestantes}d (Vencido)`
                              : `${r.diasRestantes}d restantes`}
                          </span>
                        )}
                      </td>
                      <td className="py-2 px-2 text-[10px] text-slate-600">
                        {r.lote ? `Lote: ${r.lote}` : ''}
                        {r.numeroChamado ? ` Chamado: ${r.numeroChamado}` : ''}
                        {r.dataChamado ? ` (${formatarDataBr(r.dataChamado)})` : ''}
                        {r.observacoes ? ` ${r.observacoes}` : ''}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        ))}
      </div>

      {/* Signature Footer */}
      <div className="mt-10 pt-6 border-t border-slate-400 grid grid-cols-2 gap-8 text-xs">
        <div>
          <div className="border-b border-black w-64 mb-1"></div>
          <p className="font-bold">Responsável pela Verificação (Estagiário)</p>
          <p className="text-slate-500">Nome / Matrícula / Assinatura</p>
        </div>

        <div>
          <div className="border-b border-black w-64 mb-1"></div>
          <p className="font-bold">Visto da Gerência da Loja</p>
          <p className="text-slate-500">Data e Assinatura</p>
        </div>
      </div>
    </div>
  );
}

export default function ImprimirPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm">Carregando...</div>}>
      <ImprimirContent />
    </Suspense>
  );
}
