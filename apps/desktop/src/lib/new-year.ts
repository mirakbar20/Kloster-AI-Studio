/** The New Year look is on from 20 December to 14 January by the clock of the computer. */
export function isNewYearSeason(date: Date): boolean {
  const month = date.getMonth();
  const day = date.getDate();
  return (month === 11 && day >= 20) || (month === 0 && day <= 14);
}
