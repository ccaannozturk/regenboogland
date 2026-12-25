/** CSS length of n design units (see --u in tokens.css). Use for inline styles: style={{ left: u(2.5) }} */
export const u = (n: number): string => 'calc(var(--u) * ' + n + ')';
