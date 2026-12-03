import { useRef, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { ApiError, apiRequest } from '../services/api'
import { formatCurrency, formatDateTime, formatQuantity } from '../services/transactionFormatting'
import type {
  Customer,
  OwnerDestination,
  PaymentDestination,
  PaymentMethod,
  Sale,
  TransactionPerson,
  TransactionProduct,
} from '../types/transactions'

interface SalePayload {
  seller_id: string
  customer_id: string | null
  payment_method: PaymentMethod
  items: { product_id: string; quantity: string; unit_price: string }[]
  owner_destinations: OwnerDestination[]
}

interface SaleMutation {
  payload: SalePayload
  idempotencyKey: string
}

type SaleDraft = Record<string, { quantity: string; unitPrice: string }>
type DestinationDraft = Record<string, OwnerDestination>

function errorMessage(error: unknown): string {
  return error instanceof ApiError ? error.message : 'No se pudo completar la operación.'
}

function destinationFor(ownerId: string, destinations: DestinationDraft): OwnerDestination {
  return destinations[ownerId] ?? {
    owner_id: ownerId,
    destination_type: 'cash_register',
    delivered_to_owner: false,
  }
}

export function SalesPage() {
  const queryClient = useQueryClient()
  const idempotency = useRef<{ fingerprint: string; key: string } | null>(null)
  const [sellerId, setSellerId] = useState('')
  const [customerId, setCustomerId] = useState('')
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('efectivo')
  const [draft, setDraft] = useState<SaleDraft>({})
  const [destinations, setDestinations] = useState<DestinationDraft>({})

  const productsQuery = useQuery({
    queryKey: ['products'],
    queryFn: () => apiRequest<TransactionProduct[]>('/catalog/products'),
  })
  const peopleQuery = useQuery({
    queryKey: ['people'],
    queryFn: () => apiRequest<TransactionPerson[]>('/catalog/people'),
  })
  const customersQuery = useQuery({
    queryKey: ['customers'],
    queryFn: () => apiRequest<Customer[]>('/customers'),
  })
  const historyQuery = useQuery({
    queryKey: ['sales'],
    queryFn: () => apiRequest<Sale[]>('/sales'),
  })

  const sellers = (peopleQuery.data ?? []).filter((person) => person.is_seller)
  const products = productsQuery.data ?? []
  const selectedProducts = products.filter(
    (product) => Number(draft[product.id]?.quantity ?? 0) > 0,
  )
  const ownerIds = [...new Set(selectedProducts.map((product) => product.owner.id))]
  const total = selectedProducts.reduce((sum, product) => {
    const line = draft[product.id]
    return sum + Number(line.quantity) * Number(line.unitPrice || 0)
  }, 0)

  const saleMutation = useMutation({
    mutationFn: ({ payload, idempotencyKey }: SaleMutation) =>
      apiRequest<Sale>('/sales', {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey },
        body: JSON.stringify(payload),
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['sales'] }),
        queryClient.invalidateQueries({ queryKey: ['products'] }),
      ])
      setDraft({})
      setCustomerId('')
      setDestinations({})
      idempotency.current = null
    },
  })

  function updateDraft(product: TransactionProduct, field: 'quantity' | 'unitPrice', value: string) {
    setDraft((current) => {
      const previous = current[product.id] ?? {
        quantity: '0',
        unitPrice: product.current_price === null ? '' : String(product.current_price),
      }
      return { ...current, [product.id]: { ...previous, [field]: value } }
    })
  }

  function setDestination(ownerId: string, destinationType: PaymentDestination) {
    setDestinations((current) => ({
      ...current,
      [ownerId]: {
        ...destinationFor(ownerId, current),
        destination_type: destinationType,
        delivered_to_owner:
          destinationType === 'owner_account' &&
          destinationFor(ownerId, current).delivered_to_owner,
      },
    }))
  }

  function submitSale(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const activeSellerId = sellerId || sellers[0]?.id
    if (!activeSellerId || selectedProducts.length === 0) return

    const payload: SalePayload = {
      seller_id: activeSellerId,
      customer_id: customerId || null,
      payment_method: paymentMethod,
      items: selectedProducts.map((product) => ({
        product_id: product.id,
        quantity: draft[product.id].quantity,
        unit_price: draft[product.id].unitPrice,
      })),
      owner_destinations: ownerIds.map((ownerId) => destinationFor(ownerId, destinations)),
    }
    const fingerprint = JSON.stringify(payload)
    if (idempotency.current?.fingerprint !== fingerprint) {
      idempotency.current = { fingerprint, key: crypto.randomUUID() }
    }
    saleMutation.mutate({ payload, idempotencyKey: idempotency.current.key })
  }

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <p className="font-bold text-primary-700 dark:text-primary-300">Operación diaria</p>
        <h1 className="text-3xl font-extrabold tracking-tight text-surface-900 dark:text-white">
          Ventas
        </h1>
        <p className="text-surface-600 dark:text-surface-300">
          Registrá el cobro y consultá el historial. Las ventas guardadas no se pueden modificar.
        </p>
      </header>

      <form
        className="space-y-6 rounded-2xl border border-surface-200 bg-white p-4 shadow-sm dark:border-surface-800 dark:bg-surface-900 sm:p-6"
        onSubmit={submitSale}
      >
        <h2 className="text-xl font-bold text-surface-900 dark:text-white">Nueva venta</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <label className="space-y-1 text-sm font-semibold text-surface-700 dark:text-surface-200">
            Vendedor
            <select
              className="min-h-11 w-full rounded-xl border border-surface-300 bg-white px-3 dark:border-surface-700 dark:bg-surface-950"
              value={sellerId || sellers[0]?.id || ''}
              onChange={(event) => setSellerId(event.target.value)}
              required
            >
              {sellers.map((seller) => (
                <option key={seller.id} value={seller.id}>{seller.name}</option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-sm font-semibold text-surface-700 dark:text-surface-200">
            Cliente
            <select
              className="min-h-11 w-full rounded-xl border border-surface-300 bg-white px-3 dark:border-surface-700 dark:bg-surface-950"
              value={customerId}
              onChange={(event) => setCustomerId(event.target.value)}
            >
              <option value="">Cliente desconocido</option>
              {(customersQuery.data ?? []).map((customer) => (
                <option key={customer.id} value={customer.id}>{customer.name}</option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-sm font-semibold text-surface-700 dark:text-surface-200">
            Medio de pago
            <select
              className="min-h-11 w-full rounded-xl border border-surface-300 bg-white px-3 dark:border-surface-700 dark:bg-surface-950"
              value={paymentMethod}
              onChange={(event) => setPaymentMethod(event.target.value as PaymentMethod)}
            >
              <option value="efectivo">Efectivo</option>
              <option value="transferencia">Transferencia</option>
              <option value="otro">Otro</option>
            </select>
          </label>
        </div>

        <section className="space-y-3" aria-labelledby="sale-products-title">
          <h3 id="sale-products-title" className="font-bold text-surface-900 dark:text-white">
            Productos y cantidades
          </h3>
          {productsQuery.isPending && <p role="status">Cargando productos…</p>}
          {productsQuery.error && <p className="text-sm text-red-700" role="alert">{errorMessage(productsQuery.error)}</p>}
          {!productsQuery.isPending && products.length === 0 && (
            <p className="rounded-xl bg-surface-100 p-4 text-sm dark:bg-surface-800">
              No hay productos activos para vender.
            </p>
          )}
          <div className="grid gap-3">
            {products.map((product) => {
              const line = draft[product.id] ?? {
                quantity: '0',
                unitPrice: product.current_price === null ? '' : String(product.current_price),
              }
              const canSell = product.current_price !== null
              return (
                <div
                  key={product.id}
                  className="grid gap-3 rounded-xl border border-surface-200 p-3 dark:border-surface-700 sm:grid-cols-[minmax(0,1fr)_8rem_9rem] sm:items-end"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-surface-900 dark:text-white">{product.name}</p>
                    <p className="text-sm text-surface-500 dark:text-surface-400">
                      {product.owner.name} · Stock: {formatQuantity(product.stock_quantity, product.sale_unit)}
                    </p>
                  </div>
                  <label className="space-y-1 text-xs font-semibold text-surface-600 dark:text-surface-300">
                    Cantidad ({product.sale_unit})
                    <input
                      className="min-h-11 w-full rounded-xl border border-surface-300 bg-white px-3 text-base dark:border-surface-700 dark:bg-surface-950"
                      type="number"
                      min="0"
                      max={product.track_stock ? Number(product.stock_quantity) : undefined}
                      step="0.001"
                      value={line.quantity}
                      disabled={!canSell}
                      onChange={(event) => updateDraft(product, 'quantity', event.target.value)}
                      aria-label={`Cantidad de ${product.name}`}
                    />
                  </label>
                  <label className="space-y-1 text-xs font-semibold text-surface-600 dark:text-surface-300">
                    Precio de venta
                    <input
                      className="min-h-11 w-full rounded-xl border border-surface-300 bg-white px-3 text-base dark:border-surface-700 dark:bg-surface-950"
                      type="number"
                      min="0"
                      step="0.01"
                      value={line.unitPrice}
                      disabled={!canSell}
                      onChange={(event) => updateDraft(product, 'unitPrice', event.target.value)}
                      aria-label={`Precio de venta de ${product.name}`}
                    />
                    {!canSell && <span className="block text-amber-700">Definí el precio del producto primero.</span>}
                  </label>
                </div>
              )
            })}
          </div>
        </section>

        {ownerIds.length > 0 && (
          <section className="space-y-3" aria-labelledby="sale-allocation-title">
            <h3 id="sale-allocation-title" className="font-bold text-surface-900 dark:text-white">
              Destino del cobro por propietario
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              {ownerIds.map((ownerId) => {
                const owner = selectedProducts.find((product) => product.owner.id === ownerId)?.owner
                const destination = destinationFor(ownerId, destinations)
                return (
                  <div key={ownerId} className="space-y-2 rounded-xl bg-surface-50 p-3 dark:bg-surface-800">
                    <p className="font-semibold">{owner?.name}</p>
                    <label className="flex min-h-11 items-center gap-2 text-sm">
                      <input
                        type="radio"
                        name={`destination-${ownerId}`}
                        checked={destination.destination_type === 'cash_register'}
                        onChange={() => setDestination(ownerId, 'cash_register')}
                      />
                      Queda en caja
                    </label>
                    <label className="flex min-h-11 items-center gap-2 text-sm">
                      <input
                        type="radio"
                        name={`destination-${ownerId}`}
                        checked={destination.destination_type === 'owner_account'}
                        onChange={() => setDestination(ownerId, 'owner_account')}
                      />
                      Cuenta del propietario
                    </label>
                    {destination.destination_type === 'owner_account' && (
                      <label className="flex min-h-11 items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={destination.delivered_to_owner}
                          onChange={(event) =>
                            setDestinations((current) => ({
                              ...current,
                              [ownerId]: { ...destination, delivered_to_owner: event.target.checked },
                            }))
                          }
                        />
                        Entrega confirmada al propietario
                      </label>
                    )}
                  </div>
                )
              })}
            </div>
          </section>
        )}

        <div className="flex flex-col gap-3 border-t border-surface-200 pt-4 dark:border-surface-800 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xl font-extrabold text-surface-900 dark:text-white">
            Total: {formatCurrency(total)}
          </p>
          <button
            type="submit"
            className="min-h-12 rounded-xl bg-primary-600 px-6 font-bold text-white hover:bg-primary-700 disabled:cursor-not-allowed disabled:opacity-50"
            disabled={
              saleMutation.isPending ||
              selectedProducts.length === 0 ||
              sellers.length === 0 ||
              selectedProducts.some((product) => !draft[product.id]?.unitPrice)
            }
          >
            {saleMutation.isPending ? 'Guardando…' : 'Registrar venta'}
          </button>
        </div>
        {saleMutation.error && <p className="text-sm text-red-700" role="alert">{errorMessage(saleMutation.error)}</p>}
        {saleMutation.isSuccess && (
          <p className="text-sm font-semibold text-green-700" role="status">La venta se registró correctamente.</p>
        )}
      </form>

      <section className="space-y-4" aria-labelledby="sales-history-title">
        <div>
          <h2 id="sales-history-title" className="text-2xl font-bold text-surface-900 dark:text-white">
            Historial de ventas
          </h2>
          <p className="text-sm text-surface-600 dark:text-surface-300">
            Los registros son históricos y no se pueden editar ni eliminar.
          </p>
        </div>
        {historyQuery.isPending && <p role="status">Cargando historial…</p>}
        {historyQuery.error && <p className="text-sm text-red-700" role="alert">{errorMessage(historyQuery.error)}</p>}
        <div className="grid gap-3">
          {(historyQuery.data ?? []).map((sale) => (
            <article key={sale.id} className="space-y-3 rounded-2xl border border-surface-200 bg-white p-4 dark:border-surface-800 dark:bg-surface-900 sm:p-5">
              <header className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="font-bold text-surface-900 dark:text-white">{sale.customer_name}</h3>
                  <p className="text-sm text-surface-500 dark:text-surface-400">
                    {formatDateTime(sale.occurred_at)} · Vendedor: {sale.seller_name} · {sale.payment_method}
                  </p>
                </div>
                <p className="text-lg font-extrabold">{formatCurrency(sale.total)}</p>
              </header>
              <ul className="space-y-1 text-sm">
                {sale.items.map((item) => (
                  <li key={item.id} className="flex flex-wrap justify-between gap-x-4">
                    <span>{formatQuantity(item.quantity, item.sale_unit)} {item.product_name} · {item.owner_name}</span>
                    <span>{formatCurrency(item.total)}</span>
                  </li>
                ))}
              </ul>
              <p className="text-xs text-surface-500 dark:text-surface-400">
                {sale.allocations.map((allocation) =>
                  `${allocation.owner_name}: ${formatCurrency(allocation.amount)} (${allocation.destination_type === 'cash_register' ? 'caja' : 'cuenta del propietario'})`,
                ).join(' · ')}
              </p>
            </article>
          ))}
          {!historyQuery.isPending && !historyQuery.error && (historyQuery.data ?? []).length === 0 && (
            <p className="rounded-xl bg-surface-100 p-4 text-sm dark:bg-surface-800">Todavía no hay ventas registradas.</p>
          )}
        </div>
      </section>
    </div>
  )
}
