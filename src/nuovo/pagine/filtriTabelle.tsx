import type { ReactNode } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';

export function ColonnaOrdinabile({ children, attiva, direzione, onClick, align = 'left' }: {
  children: ReactNode; attiva: boolean; direzione: 'asc' | 'desc'; onClick: () => void; align?: 'left' | 'center' | 'right';
}) {
  const Icon = !attiva ? ArrowUpDown : direzione === 'asc' ? ArrowUp : ArrowDown;
  return <th scope="col" aria-sort={attiva ? direzione === 'asc' ? 'ascending' : 'descending' : 'none'} className={'px-3 py-2 text-' + align}>
    <button type="button" className="inline-flex items-center gap-1 whitespace-nowrap hover:text-foreground" onClick={onClick}>{children}<Icon className="h-3 w-3" /></button>
  </th>;
}
export function confronta(a: string | number | null | undefined, b: string | number | null | undefined) {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a ?? '').localeCompare(String(b ?? ''), 'it', { numeric: true, sensitivity: 'base' });
}
const posizioni = new Map<string, number>();
export function salvaPosizioneVendite(percorso: string) {
  posizioni.set(percorso, document.querySelector<HTMLElement>('.softcomfort-workspace')?.scrollTop ?? 0);
}
export function ripristinaPosizioneVendite(percorso: string) {
  const y = posizioni.get(percorso);
  if (y === undefined) return;
  const main = document.querySelector<HTMLElement>('.softcomfort-workspace');
  if (main) main.scrollTop = y;
}
