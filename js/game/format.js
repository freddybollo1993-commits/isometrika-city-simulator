/** «1 día», «3 días». */
export const days = (n) => (n === 1 ? '1 día' : `${n} días`);

/** Dinero para mostrar: el signo negativo va delante del símbolo (−$1.200, no $-1.200). */
export const money = (v) => {
  const n = Math.round(v || 0);
  return `${n < 0 ? '−' : ''}$${Math.abs(n).toLocaleString()}`;
};

/** Igual, pero abreviado a partir de 100.000 (−$123k, $1.23M): para la barra superior, donde no sobra sitio. */
export const moneyShort = (v) => {
  const n = Math.round(v || 0);
  const a = Math.abs(n);
  if (a < 100000) return money(n);
  return `${n < 0 ? '−' : ''}$${a < 1000000 ? `${Math.round(a / 1000)}k` : `${(a / 1000000).toFixed(2)}M`}`;
};
