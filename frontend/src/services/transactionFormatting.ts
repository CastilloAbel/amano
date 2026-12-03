export function formatCurrency(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return 'Sin precio'
  return new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    maximumFractionDigits: 2,
  }).format(Number(value))
}

export function formatQuantity(value: string | number, unit: string): string {
  const quantity = new Intl.NumberFormat('es-AR', {
    maximumFractionDigits: 3,
  }).format(Number(value))
  return `${quantity} ${unit}`
}

export function formatDateTime(value: string): string {
  return new Intl.DateTimeFormat('es-AR', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date(value))
}
