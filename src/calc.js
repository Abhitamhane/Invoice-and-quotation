const r2 = n => Math.round((n + Number.EPSILON) * 100) / 100;
const num = v => Math.max(0, Number(v) || 0);

export function totals(d) {
  const lines = d.items.map(i => {
    const gross = num(i.qty) * num(i.rate);
    const taxable = r2(gross * (1 - Math.min(num(i.disc), 100) / 100));
    return { ...i, taxable, tax: d.gstEnabled === false ? 0 : r2(taxable * num(i.gst) / 100) };
  });
  const sum = k => r2(lines.reduce((a, l) => a + l[k], 0));
  const taxable = sum('taxable'), tax = sum('tax'), shipping = num(d.shipping);
  const raw = r2(taxable + tax + shipping);
  const total = Math.round(raw);
  return { lines, taxable, tax, shipping, round: r2(total - raw), total, balance: r2(total - num(d.paid)) };
}

const ones = ' One Two Three Four Five Six Seven Eight Nine Ten Eleven Twelve Thirteen Fourteen Fifteen Sixteen Seventeen Eighteen Nineteen'.split(' ');
const tens = '  Twenty Thirty Forty Fifty Sixty Seventy Eighty Ninety'.split(' ');
const join = (...p) => p.filter(Boolean).join(' ');
function say(n) {
  if (n < 20) return ones[n];
  if (n < 100) return join(tens[Math.floor(n / 10)], ones[n % 10]);
  for (const [v, name] of [[1e7, 'Crore'], [1e5, 'Lakh'], [1e3, 'Thousand'], [100, 'Hundred']])
    if (n >= v) return join(say(Math.floor(n / v)), name, say(n % v));
}
export const words = n => `Rupees ${say(n) || 'Zero'} Only`;
