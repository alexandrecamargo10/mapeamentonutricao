import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export type FaixaAlerta = 'VENCIDO' | 'CRITICO' | 'ATENCAO' | 'REGULAR' | 'BAIXADO';

export type LocalizacaoItem = 'PRATELEIRA' | 'CHECKOUT' | 'GELADEIRA' | 'SUPLEMENTOS';

export const LOCALIZACOES_LIST: { value: LocalizacaoItem; label: string }[] = [
  { value: 'PRATELEIRA', label: 'Prateleira' },
  { value: 'CHECKOUT', label: 'Checkout' },
  { value: 'GELADEIRA', label: 'Geladeira' },
  { value: 'SUPLEMENTOS', label: 'Suplementos' },
];

export const VALID_LOCALIZACOES: LocalizacaoItem[] = [
  'PRATELEIRA',
  'CHECKOUT',
  'GELADEIRA',
  'SUPLEMENTOS',
];

export function getLocalizacaoLabel(localizacao?: string | null): string {
  switch (localizacao) {
    case 'CHECKOUT':
      return 'Checkout';
    case 'GELADEIRA':
      return 'Geladeira';
    case 'SUPLEMENTOS':
      return 'Suplementos';
    case 'PRATELEIRA':
    default:
      return 'Prateleira';
  }
}

export function normalizeLocalizacao(localizacao?: string | null): LocalizacaoItem {
  if (localizacao && VALID_LOCALIZACOES.includes(localizacao as LocalizacaoItem)) {
    return localizacao as LocalizacaoItem;
  }
  return 'PRATELEIRA';
}

export type DateFilterPreset = 'TODOS' | 'SEMANA' | 'MES' | 'ANO' | 'PERSONALIZADO';

export function parseDateInputSafe(dateStr: string): Date {
  // Evita deslocamento de -1 dia em fuso America/Sao_Paulo ao interpretar "YYYY-MM-DD"
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr.trim())) {
    const [y, m, d] = dateStr.trim().split('-').map(Number);
    return new Date(y, m - 1, d, 12, 0, 0);
  }
  return new Date(dateStr);
}

export function toDateInputValue(data: Date | string | null | undefined): string {
  if (!data) return '';
  const d = new Date(data);
  if (isNaN(d.getTime())) return '';
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function getDateRangeForPreset(
  preset: DateFilterPreset,
  customStart?: string,
  customEnd?: string
): { startDate: string; endDate: string; label: string } {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const d = now.getDate();

  if (preset === 'SEMANA') {
    // Semana atual: Segunda a Domingo
    const dayOfWeek = now.getDay(); // 0 = Dom, 1 = Seg, ..., 6 = Sab
    const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const monday = new Date(y, m, d + diffToMonday);
    const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);
    const s = toDateInputValue(monday);
    const e = toDateInputValue(sunday);
    return {
      startDate: s,
      endDate: e,
      label: `Esta semana (${formatarDataBr(monday)} a ${formatarDataBr(sunday)})`,
    };
  }

  if (preset === 'MES') {
    const first = new Date(y, m, 1);
    const last = new Date(y, m + 1, 0);
    const s = toDateInputValue(first);
    const e = toDateInputValue(last);
    return {
      startDate: s,
      endDate: e,
      label: `Este mês (${formatarDataBr(first)} a ${formatarDataBr(last)})`,
    };
  }

  if (preset === 'ANO') {
    const first = new Date(y, 0, 1);
    const last = new Date(y, 11, 31);
    const s = toDateInputValue(first);
    const e = toDateInputValue(last);
    return {
      startDate: s,
      endDate: e,
      label: `Este ano (${y})`,
    };
  }

  if (preset === 'PERSONALIZADO') {
    const s = customStart || '';
    const e = customEnd || '';
    if (s && e) {
      return {
        startDate: s,
        endDate: e,
        label: `Período: ${formatarDataBr(parseDateInputSafe(s))} a ${formatarDataBr(parseDateInputSafe(e))}`,
      };
    }
    if (s) {
      return {
        startDate: s,
        endDate: '',
        label: `A partir de ${formatarDataBr(parseDateInputSafe(s))}`,
      };
    }
    if (e) {
      return {
        startDate: '',
        endDate: e,
        label: `Até ${formatarDataBr(parseDateInputSafe(e))}`,
      };
    }
    return { startDate: '', endDate: '', label: 'Período personalizado' };
  }

  return { startDate: '', endDate: '', label: 'Todo o período' };
}

export function isDateWithinRange(
  dataValidade: Date | string,
  startDate?: string | null,
  endDate?: string | null
): boolean {
  if (!startDate && !endDate) return true;
  const dVal = new Date(dataValidade);
  if (isNaN(dVal.getTime())) return false;
  const valDay = new Date(dVal.getFullYear(), dVal.getMonth(), dVal.getDate()).getTime();

  if (startDate && /^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
    const [sy, sm, sd] = startDate.split('-').map(Number);
    const startMs = new Date(sy, sm - 1, sd).getTime();
    if (valDay < startMs) return false;
  }

  if (endDate && /^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
    const [ey, em, ed] = endDate.split('-').map(Number);
    const endMs = new Date(ey, em - 1, ed).getTime();
    if (valDay > endMs) return false;
  }

  return true;
}

export function calcularDiasRestantes(dataValidade: Date | string): number {
  const dVal = new Date(dataValidade);
  const hoje = new Date();

  // Reset hours to midnight for exact day comparison
  const dValZero = new Date(dVal.getFullYear(), dVal.getMonth(), dVal.getDate()).getTime();
  const hojeZero = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate()).getTime();

  const diffMs = dValZero - hojeZero;
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
}

export function classificarFaixa(diasRestantes: number, status: string): FaixaAlerta {
  if (status !== 'EM_MONITORAMENTO') {
    return 'BAIXADO';
  }
  if (diasRestantes < 0) {
    return 'VENCIDO';
  }
  if (diasRestantes <= 7) {
    return 'CRITICO';
  }
  if (diasRestantes <= 30) {
    return 'ATENCAO';
  }
  return 'REGULAR';
}

export function formatarDataBr(data: Date | string | null | undefined): string {
  if (!data) return '-';
  const d = new Date(data);
  if (isNaN(d.getTime())) return '-';
  const dia = String(d.getDate()).padStart(2, '0');
  const mes = String(d.getMonth() + 1).padStart(2, '0');
  const ano = d.getFullYear();
  return `${dia}/${mes}/${ano}`;
}

export function getFaixaBadgeInfo(faixa: FaixaAlerta): {
  label: string;
  bgClass: string;
  textClass: string;
  borderClass: string;
  dotColor: string;
} {
  switch (faixa) {
    case 'VENCIDO':
      return {
        label: 'Vencido',
        bgClass: 'bg-red-100',
        textClass: 'text-red-800',
        borderClass: 'border-red-300',
        dotColor: 'bg-red-600',
      };
    case 'CRITICO':
      return {
        label: 'Crítico (≤ 7 dias)',
        bgClass: 'bg-orange-100',
        textClass: 'text-orange-800',
        borderClass: 'border-orange-300',
        dotColor: 'bg-orange-500',
      };
    case 'ATENCAO':
      return {
        label: 'Atenção (≤ 30 dias)',
        bgClass: 'bg-amber-100',
        textClass: 'text-amber-800',
        borderClass: 'border-amber-300',
        dotColor: 'bg-amber-500',
      };
    case 'REGULAR':
      return {
        label: 'Em dia (> 30 dias)',
        bgClass: 'bg-emerald-100',
        textClass: 'text-emerald-800',
        borderClass: 'border-emerald-300',
        dotColor: 'bg-emerald-600',
      };
    case 'BAIXADO':
      return {
        label: 'Baixado',
        bgClass: 'bg-slate-100',
        textClass: 'text-slate-700',
        borderClass: 'border-slate-300',
        dotColor: 'bg-slate-400',
      };
  }
}
