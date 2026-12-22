const formatter = new Intl.DateTimeFormat('en-US', {
  year: 'numeric',
  month: 'numeric',
  timeZone: 'America/Bogota',
});
function monthIndex(date: Date) {
  const [month, year] = formatter.format(date).split('/').map(Number);
  return year * 12 + month;
}
/** Count calendar months from the first month of the term in Colombia. */
export function currentCycle(
  {
    months,
    startDate,
    endDate,
  }: { months: number | null; startDate: Date; endDate: Date },
  now = new Date(),
) {
  if (months === null) return 1;
  if (now < startDate || now > endDate) return null;
  return Math.floor((monthIndex(now) - monthIndex(startDate)) / months) + 1;
}
