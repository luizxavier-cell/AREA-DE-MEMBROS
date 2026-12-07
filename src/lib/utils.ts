import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** shadcn's class combiner: later Tailwind utilities win over earlier ones. */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** "Ana Beatriz Souza" -> "AS" */
export function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  const first = parts[0]?.[0] ?? '';
  const last = parts.length > 1 ? parts[parts.length - 1]![0] : '';
  return (first + last).toUpperCase();
}

/** Lesson length: 754 -> "12:34", 3725 -> "1:02:05". */
export function formatClock(seconds: number) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  const mm = h > 0 ? String(m).padStart(2, '0') : String(m);
  return [h > 0 ? String(h) : null, mm, String(s).padStart(2, '0')]
    .filter((part) => part !== null)
    .join(':');
}

/** Course length: 5400 -> "1h 30min", 900 -> "15min". */
export function formatDuration(seconds: number) {
  const totalMinutes = Math.round(seconds / 60);
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  if (h === 0) return `${m}min`;
  return m === 0 ? `${h}h` : `${h}h ${m}min`;
}

const dateFormat = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  timeZone: 'America/Sao_Paulo',
});

const dayMonthFormat = new Intl.DateTimeFormat('pt-BR', {
  day: 'numeric',
  month: 'short',
  timeZone: 'America/Sao_Paulo',
});

const timeFormat = new Intl.DateTimeFormat('pt-BR', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'America/Sao_Paulo',
});

const dayKeyFormat = new Intl.DateTimeFormat('en-CA', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  timeZone: 'America/Sao_Paulo',
});

/** "2026-11-03" -> "03 de nov. de 2026" */
export function formatDate(iso: string) {
  return dateFormat.format(new Date(iso));
}

/** "2026-12-01" -> "1 de dez." — for tight spots such as a poster. */
export function formatDayMonth(iso: string) {
  return dayMonthFormat.format(new Date(iso));
}

/** "2026-11-12T20:05:00-03:00" -> "20:05" */
export function formatTime(iso: string) {
  return timeFormat.format(new Date(iso));
}

const hourFormat = new Intl.DateTimeFormat('en-US', {
  hour: 'numeric',
  hourCycle: 'h23',
  timeZone: 'America/Sao_Paulo',
});

/**
 * "Bom dia" until noon (from 5h), "Boa tarde" until 18h, then "Boa noite",
 * by the clock in the platform's time zone, so the server's page and the
 * browser's say the same.
 */
export function greeting(now = Date.now()) {
  const hour = Number(hourFormat.format(now));
  if (hour >= 5 && hour < 12) return 'Bom dia';
  return hour >= 12 && hour < 18 ? 'Boa tarde' : 'Boa noite';
}

/** Calendar day in the platform's time zone, e.g. "2026-11-12". */
export function dayKey(date: string | number) {
  return dayKeyFormat.format(new Date(date));
}

/** A day said the short way: "Hoje", "Ontem" or "8 de nov." */
export function formatDay(iso: string, now = Date.now()) {
  const day = dayKey(iso);
  if (day === dayKey(now)) return 'Hoje';
  if (day === dayKey(now - 86_400_000)) return 'Ontem';
  return formatDayMonth(iso);
}

/** How long ago, the short way: "agora", "há 5 min", "há 3 h", then the day ("Ontem", "8 de nov."). */
export function formatAgo(iso: string, now = Date.now()) {
  const minutes = Math.floor((now - Date.parse(iso)) / 60_000);
  if (minutes < 1) return 'agora';
  if (minutes < 60) return `há ${minutes} min`;
  if (minutes < 24 * 60 && dayKey(iso) === dayKey(now)) return `há ${Math.floor(minutes / 60)} h`;
  return formatDay(iso, now);
}

const priceFormat = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

/** A price in cents, in reais: 23880 -> "R$ 238,80". */
export function formatPrice(cents: number) {
  return priceFormat.format(cents / 100);
}

/** Portuguese plural: plural(3, 'aula', 'aulas') -> "3 aulas" */
export function plural(count: number, one: string, many: string) {
  return `${count} ${count === 1 ? one : many}`;
}
