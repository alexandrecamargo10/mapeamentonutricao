import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession, canAccessStore } from '@/lib/auth';
import {
  calcularDiasRestantes,
  classificarFaixa,
  parseDateInputSafe,
  VALID_LOCALIZACOES,
  type LocalizacaoItem,
} from '@/lib/utils';

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session || session.status !== 'APROVADO') {
    return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
  }

  try {
    const { id } = await params;
    const body = await request.json();
    const { sku, quantidade, dataValidade, localizacao, lote, observacoes } = body;

    const existing = await prisma.validityRecord.findUnique({
      where: { id },
      include: { product: true },
    });

    if (!existing) {
      return NextResponse.json(
        { error: 'Registro de validade não encontrado.' },
        { status: 404 }
      );
    }

    // RLS check para edição
    if (!canAccessStore(session, existing.storeId)) {
      return NextResponse.json(
        { error: 'Acesso negado para editar registros desta loja.' },
        { status: 403 }
      );
    }

    const dataToUpdate: Record<string, any> = {};

    if (sku && String(sku).trim() !== existing.sku) {
      const cleanSku = String(sku).trim();
      const product = await prisma.product.findUnique({ where: { sku: cleanSku } });
      if (!product || !product.ativo) {
        return NextResponse.json(
          { error: `Produto com SKU ${cleanSku} não encontrado ou inativo no catálogo.` },
          { status: 404 }
        );
      }
      dataToUpdate.sku = product.sku;
    }

    if (quantidade !== undefined) {
      const parsedQty = parseFloat(String(quantidade));
      if (isNaN(parsedQty) || parsedQty <= 0 || parsedQty > 100000) {
        return NextResponse.json(
          { error: 'Quantidade inválida. Informe um valor positivo.' },
          { status: 400 }
        );
      }
      dataToUpdate.quantidade = parsedQty;
    }

    if (dataValidade) {
      const parsedDate = parseDateInputSafe(String(dataValidade));
      if (isNaN(parsedDate.getTime())) {
        return NextResponse.json(
          { error: 'Data de validade inválida.' },
          { status: 400 }
        );
      }
      dataToUpdate.dataValidade = parsedDate;
    }

    if (localizacao !== undefined) {
      const cleanLoc = String(localizacao).trim().toUpperCase();
      if (!VALID_LOCALIZACOES.includes(cleanLoc as LocalizacaoItem)) {
        return NextResponse.json(
          { error: 'Localização inválida. Escolha entre: Prateleira, Checkout, Geladeira ou Suplementos.' },
          { status: 400 }
        );
      }
      dataToUpdate.localizacao = cleanLoc;
    }

    if (lote !== undefined) {
      dataToUpdate.lote = lote ? String(lote).trim().slice(0, 80) : null;
    }

    if (observacoes !== undefined) {
      dataToUpdate.observacoes = observacoes ? String(observacoes).trim().slice(0, 255) : null;
    }

    const updated = await prisma.validityRecord.update({
      where: { id },
      data: dataToUpdate,
      include: {
        product: true,
        store: { select: { id: true, nome: true } },
        registradoPor: { select: { id: true, nome: true } },
        baixadoPor: { select: { id: true, nome: true } },
      },
    });

    await prisma.auditLog.create({
      data: {
        acao: 'EDICAO_REGISTRO',
        userId: session.userId,
        storeId: existing.storeId,
        detalhes: JSON.stringify({
          recordId: existing.id,
          antes: {
            sku: existing.sku,
            quantidade: existing.quantidade,
            dataValidade: existing.dataValidade,
            localizacao: existing.localizacao,
            lote: existing.lote,
            observacoes: existing.observacoes,
          },
          depois: {
            sku: updated.sku,
            quantidade: updated.quantidade,
            dataValidade: updated.dataValidade,
            localizacao: updated.localizacao,
            lote: updated.lote,
            observacoes: updated.observacoes,
          },
        }),
      },
    });

    const diasRestantes = calcularDiasRestantes(updated.dataValidade);
    const faixaAlerta = classificarFaixa(diasRestantes, updated.status);

    return NextResponse.json({
      success: true,
      record: {
        ...updated,
        diasRestantes,
        faixaAlerta,
      },
    });
  } catch (error: any) {
    console.error('Erro ao editar registro de validade:', error);
    return NextResponse.json(
      { error: 'Erro interno ao atualizar registro.' },
      { status: 500 }
    );
  }
}
