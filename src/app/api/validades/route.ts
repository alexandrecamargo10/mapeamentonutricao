import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession, canAccessStore, buildStoreRLSFilter } from '@/lib/auth';
import {
  calcularDiasRestantes,
  classificarFaixa,
  isDateWithinRange,
  parseDateInputSafe,
  VALID_LOCALIZACOES,
  type LocalizacaoItem,
} from '@/lib/utils';

export async function GET(request: Request) {
  const session = await getSession();
  if (!session || session.status !== 'APROVADO') {
    return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const storeIdParam = searchParams.get('storeId');
  const statusParam = searchParams.get('status') || 'EM_MONITORAMENTO';
  const faixaParam = searchParams.get('faixa') || 'TODOS';
  const search = searchParams.get('search')?.trim().toLowerCase() || '';
  const startDate = searchParams.get('startDate')?.trim() || '';
  const endDate = searchParams.get('endDate')?.trim() || '';

  // Determina a loja alvo respeitando o escopo do usuário
  let targetStoreId = storeIdParam;
  if (!targetStoreId && session.role !== 'ADMIN' && session.role !== 'SUPER_ADMIN') {
    targetStoreId = session.stores[0] || null;
  }

  // Aplicação estrita de Row-Level Security (RLS)
  let rlsFilter: Record<string, any>;
  try {
    rlsFilter = buildStoreRLSFilter(session, targetStoreId);
  } catch {
    return NextResponse.json(
      { error: 'Acesso negado: você não possui permissão para visualizar os dados desta loja.' },
      { status: 403 }
    );
  }

  const records = await prisma.validityRecord.findMany({
    where: { ...rlsFilter },
    include: {
      product: true,
      store: { select: { id: true, nome: true } },
      registradoPor: { select: { id: true, nome: true } },
      baixadoPor: { select: { id: true, nome: true } },
    },
    orderBy: {
      dataValidade: 'asc',
    },
  });

  // Enriquecimento com dias restantes e faixa
  let baseRecords = records.map((rec) => {
    const diasRestantes = calcularDiasRestantes(rec.dataValidade);
    const faixaAlerta = classificarFaixa(diasRestantes, rec.status);
    return {
      ...rec,
      diasRestantes,
      faixaAlerta,
    };
  });

  // Filtro de período (data de validade)
  if (startDate || endDate) {
    baseRecords = baseRecords.filter((r) => isDateWithinRange(r.dataValidade, startDate, endDate));
  }

  // Filtro de busca textual
  if (search) {
    baseRecords = baseRecords.filter(
      (r) =>
        r.sku.toLowerCase().includes(search) ||
        r.product.item.toLowerCase().includes(search) ||
        r.product.categoria.toLowerCase().includes(search) ||
        (r.lote && r.lote.toLowerCase().includes(search)) ||
        (r.localizacao && r.localizacao.toLowerCase().includes(search)) ||
        (r.numeroChamado && r.numeroChamado.toLowerCase().includes(search))
    );
  }

  // Contadores globais da visão (antes dos filtros de status/faixa) para que os botões sempre exibam os totais corretos
  const counts = {
    total: baseRecords.length,
    ativos: baseRecords.filter((r) => r.status === 'EM_MONITORAMENTO').length,
    vencidos: baseRecords.filter((r) => r.faixaAlerta === 'VENCIDO').length,
    criticos: baseRecords.filter((r) => r.faixaAlerta === 'CRITICO').length,
    atencao: baseRecords.filter((r) => r.faixaAlerta === 'ATENCAO').length,
    regular: baseRecords.filter((r) => r.faixaAlerta === 'REGULAR').length,
    baixados: baseRecords.filter((r) => r.faixaAlerta === 'BAIXADO').length,
  };

  // Aplica filtro de Status do Item
  let filtered = baseRecords;
  if (statusParam === 'EM_MONITORAMENTO') {
    filtered = filtered.filter((r) => r.status === 'EM_MONITORAMENTO');
  } else if (statusParam === 'BAIXADO') {
    filtered = filtered.filter((r) => r.status !== 'EM_MONITORAMENTO');
  }

  // Aplica filtro de Faixa de Alerta
  if (faixaParam !== 'TODOS') {
    filtered = filtered.filter((r) => r.faixaAlerta === faixaParam);
  }

  // Ordenação: EM_MONITORAMENTO primeiro por diasRestantes crescente, depois baixados
  filtered.sort((a, b) => {
    if (a.status === 'EM_MONITORAMENTO' && b.status !== 'EM_MONITORAMENTO') return -1;
    if (a.status !== 'EM_MONITORAMENTO' && b.status === 'EM_MONITORAMENTO') return 1;
    return a.diasRestantes - b.diasRestantes;
  });

  return NextResponse.json({
    storeId: targetStoreId,
    counts,
    records: filtered,
  });
}

export async function POST(request: Request) {
  const session = await getSession();
  if (!session || session.status !== 'APROVADO') {
    return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { storeId, sku, quantidade, dataValidade, localizacao, lote, observacoes } = body;

    if (!storeId || !sku || quantidade === undefined || !dataValidade) {
      return NextResponse.json(
        { error: 'Loja, SKU, Quantidade e Data de Validade são obrigatórios.' },
        { status: 400 }
      );
    }

    const cleanStoreId = String(storeId).trim();

    // RLS check para escrita
    if (!canAccessStore(session, cleanStoreId)) {
      return NextResponse.json(
        { error: 'Acesso negado para cadastrar itens nesta loja.' },
        { status: 403 }
      );
    }

    const parsedQty = parseFloat(String(quantidade));
    if (isNaN(parsedQty) || parsedQty <= 0 || parsedQty > 100000) {
      return NextResponse.json(
        { error: 'Quantidade inválida. Informe um valor positivo.' },
        { status: 400 }
      );
    }

    const cleanLocalizacao = String(localizacao || 'PRATELEIRA').trim().toUpperCase();
    if (!VALID_LOCALIZACOES.includes(cleanLocalizacao as LocalizacaoItem)) {
      return NextResponse.json(
        { error: 'Localização inválida. Escolha entre: Prateleira, Checkout, Geladeira ou Suplementos.' },
        { status: 400 }
      );
    }

    // Check product existence
    const product = await prisma.product.findUnique({
      where: { sku: String(sku).trim() },
    });
    if (!product || !product.ativo) {
      return NextResponse.json(
        { error: `Produto com SKU ${sku} não encontrado ou inativo no catálogo.` },
        { status: 404 }
      );
    }

    const parsedDate = parseDateInputSafe(String(dataValidade));
    if (isNaN(parsedDate.getTime())) {
      return NextResponse.json(
        { error: 'Data de validade inválida.' },
        { status: 400 }
      );
    }

    const record = await prisma.validityRecord.create({
      data: {
        storeId: cleanStoreId,
        sku: product.sku,
        quantidade: parsedQty,
        dataValidade: parsedDate,
        localizacao: cleanLocalizacao,
        lote: lote ? String(lote).trim().slice(0, 80) : null,
        observacoes: observacoes ? String(observacoes).trim().slice(0, 255) : null,
        status: 'EM_MONITORAMENTO',
        registradoPorId: session.userId,
      },
      include: {
        product: true,
        store: { select: { id: true, nome: true } },
      },
    });

    // Audit log
    await prisma.auditLog.create({
      data: {
        acao: 'CRIACAO_REGISTRO',
        userId: session.userId,
        storeId: cleanStoreId,
        detalhes: JSON.stringify({
          recordId: record.id,
          sku: record.sku,
          item: record.product.item,
          quantidade: record.quantidade,
          localizacao: record.localizacao,
          dataValidade: record.dataValidade,
        }),
      },
    });

    const dias = calcularDiasRestantes(record.dataValidade);
    const faixa = classificarFaixa(dias, record.status);

    return NextResponse.json({
      success: true,
      record: {
        ...record,
        diasRestantes: dias,
        faixaAlerta: faixa,
      },
    });
  } catch (error: any) {
    console.error('Erro ao cadastrar validade:', error);
    return NextResponse.json(
      { error: 'Erro interno ao salvar registro.' },
      { status: 500 }
    );
  }
}
