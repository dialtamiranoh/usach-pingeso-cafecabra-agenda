// Hora local de Chile como 'YYYY-MM-DDTHH:MM', con horario de verano resuelto automáticamente
// por Intl (America/Santiago). Se usa para comparar contra la fecha+hora de las jornadas, que
// están expresadas en hora local de Chile, evitando un offset fijo que se desfasa con el DST.
export function ahoraChileISO(): string {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Santiago',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date());
  const v = (tipo: string) => partes.find(p => p.type === tipo)?.value ?? '';
  return `${v('year')}-${v('month')}-${v('day')}T${v('hour')}:${v('minute')}`;
}
