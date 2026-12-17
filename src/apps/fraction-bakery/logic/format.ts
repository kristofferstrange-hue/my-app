/**
 * ENH-0049: percents and decimals for the screen, from whole hundredths, with `Intl.NumberFormat`
 * in the game's locale: en "75%" and "0.75"; nb and fr "75 %" (a no-break space, so the % never
 * wraps alone) and "0,75". Only for display: the game and the server count in whole hundredths.
 */

export function formatPercent(h: number, locale: string): string {
  return new Intl.NumberFormat(locale, { style: 'unit', unit: 'percent' }).format(h);
}

/** 0.4 (not 0.40), 0.75, 0.07. */
export function formatDecimal(h: number, locale: string): string {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(h / 100);
}

/** The percent sign around a number in this locale, with the number as "?" ("?%", "? %"). */
export function percentBlank(locale: string): string {
  return formatPercent(50, locale).replace('50', '?');
}
