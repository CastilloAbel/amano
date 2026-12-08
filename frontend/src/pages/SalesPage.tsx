import { useRef, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { ApiError, apiRequest } from '../services/api'
import { formatCurrency, formatDateTime, formatQuantity } from '../services/transactionFormatting'
import type {
  Customer,
  CreditWithdrawal,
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
  items: { product_id: string; quantity: string }[]
  owner_destinations: OwnerDestination[]
}

interface SaleMutation {
  payload: SalePayload
  idempotencyKey: string
}

interface CreditPayload {
  customer_id: string
  seller_id: string
  items: { product_id: string; quantity: string }[]
}

interface CreditMutation {
  payload: CreditPayload
  idempotencyKey: string
}

interface SaleDraftLine {
  id: string
  product_id: string
  quantity: string
}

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
  const creditIdempotency = useRef<{ fingerprint: string; key: string } | null>(null)
  const [sellerId, setSellerId] = useState('')
  const [customerId, setCustomerId] = useState('')
  const [isCredit, setIsCredit] = useState(false)
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('efectivo')
  const [draft, setDraft] = useState<SaleDraftLine[]>([])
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
  const creditsQuery = useQuery({
    queryKey: ['credits'],
    queryFn: () => apiRequest<CreditWithdrawal[]>('/credits'),
  })

  const sellers = (peopleQuery.data ?? []).filter((person) => person.is_seller)
  const products = productsQuery.data ?? []
  const selectedLines = draft.filter(
    (line) => line.product_id && Number(line.quantity) > 0,
  )
  const selectedProducts = selectedLines.flatMap((line) => {
    const product = products.find((item) => item.id === line.product_id)
    return product ? [product] : []
  })
  const ownerIds = [...new Set(selectedProducts.map((product) => product.owner.id))]
  const total = selectedLines.reduce((sum, line) => {
    const product = products.find((item) => item.id === line.product_id)
    if (!product) return sum
    const lineTotal = Number(line.quantity) * Number(product.current_price ?? 0)
    return sum + Math.round((lineTotal + Number.EPSILON) * 100) / 100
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
      setDraft([])
      setCustomerId('')
      setIsCredit(false)
      setDestinations({})
      idempotency.current = null
    },
  })
  const creditMutation = useMutation({
    mutationFn: ({ payload, idempotencyKey }: CreditMutation) =>
      apiRequest<CreditWithdrawal>('/credits', {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey },
        body: JSON.stringify(payload),
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['credits'] }),
        queryClient.invalidateQueries({ queryKey: ['products'] }),
      ])
      setDraft([])
      setCustomerId('')
      setIsCredit(false)
      creditIdempotency.current = null
    },
  })

  function updateDraftLine(lineId: string, updates: Partial<SaleDraftLine>) {
    setDraft((current) =>
      current.map((line) => line.id === lineId ? { ...line, ...updates } : line),
    )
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
    if (isCredit) {
      if (!customerId) return
      const payload: CreditPayload = {
        customer_id: customerId,
        seller_id: activeSellerId,
        items: selectedLines.map((line) => ({
          product_id: line.product_id,
          quantity: line.quantity,
        })),
      }
      const fingerprint = JSON.stringify(payload)
      if (creditIdempotency.current?.fingerprint !== fingerprint) {
        creditIdempotency.current = { fingerprint, key: crypto.randomUUID() }
      }
      creditMutation.mutate({ payload, idempotencyKey: creditIdempotency.current.key })
      return
    }
    const payload: SalePayload = {
      seller_id: activeSellerId,
      customer_id: customerId || null,
      payment_method: paymentMethod,
      items: selectedLines.map((line) => ({
        product_id: line.product_id,
        quantity: line.quantity,
      })),
      owner_destinations: ownerIds.map((ownerId) => destinationFor(ownerId, destinations)),
    }
    const fingerprint = JSON.stringify(payload)
    if (idempotency.current?.fingerprint !== fingerprint) {
      idempotency.current = { fingerprint, key: crypto.randomUUID() }
    }
    saleMutation.mutate({ payload, idempotencyKey: idempotency.current.key })
  }

  const historyEntries = [
    ...(historyQuery.data ?? []).map((sale) => ({ type: 'sale' as const, id: sale.id, record: sale, occurredAt: sale.occurred_at })),
    ...(creditsQuery.data ?? []).map((credit) => ({ type: 'credit' as const, id: credit.id, record: credit, occurredAt: credit.occurred_at })),
  ].sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime())

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <p className="font-bold text-primary-700 dark:text-primary-300">Operación diaria</p>
        <h1 className="text-3xl font-extrabold tracking-tight text-surface-900 dark:text-white">
        Ventas
        </h1>
        <p className="text-surface-600 dark:text-surface-300">
          Registrá ventas pagadas o fiadas desde un solo lugar. El precio vigente se toma del catálogo.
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
              onChange={(event) => {
                setCustomerId(event.target.value)
                if (!event.target.value) setIsCredit(false)
              }}
            >
              <option value="">Cliente desconocido</option>
              {(customersQuery.data ?? []).map((customer) => (
                <option key={customer.id} value={customer.id}>{customer.name}</option>
              ))}
            </select>
          </label>
          {!isCredit && <label className="space-y-1 text-sm font-semibold text-surface-700 dark:text-surface-200">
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
          </label>}
        </div>
        <label className="flex min-h-12 items-center gap-3 rounded-xl border border-surface-200 px-4 dark:border-surface-700">
          <input
            type="checkbox"
            className="size-5"
            checked={isCredit}
            disabled={!customerId}
            onChange={(event) => setIsCredit(event.target.checked)}
          />
          <span>
            <span className="block font-bold">Fiado</span>
            <span className="block text-sm text-surface-500 dark:text-surface-400">
              {customerId ? 'El cobro se registra cuando se salde.' : 'Elegí un cliente con nombre para habilitar el fiado.'}
            </span>
          </span>
        </label>

        <section className="space-y-3" aria-labelledby="sale-products-title">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 id="sale-products-title" className="font-bold text-surface-900 dark:text-white">
              Productos y cantidades
            </h3>
            <button
              type="button"
              className="min-h-11 rounded-xl border border-primary-300 px-4 font-bold text-primary-700 hover:bg-primary-50 dark:border-primary-800 dark:text-primary-300 dark:hover:bg-surface-800"
              disabled={products.length === 0 || draft.length >= products.length}
              onClick={() =>
                setDraft((current) => [
                  ...current,
                  { id: crypto.randomUUID(), product_id: '', quantity: '1' },
                ])
              }
            >
              + Agregar producto
            </button>
          </div>
          {productsQuery.isPending && <p role="status">Cargando productos…</p>}
          {productsQuery.error && <p className="text-sm text-red-700" role="alert">{errorMessage(productsQuery.error)}</p>}
          {!productsQuery.isPending && products.length === 0 && (
            <p className="rounded-xl bg-surface-100 p-4 text-sm dark:bg-surface-800">
              No hay productos activos para vender.
            </p>
          )}
          <div className="grid gap-3">
            {draft.map((line) => {
              const product = products.find((item) => item.id === line.product_id)
              const selectableProducts = products.filter((item) =>
                item.id === line.product_id ||
                !draft.some((other) => other.id !== line.id && other.product_id === item.id),
              )
              return (
                <div
                  key={line.id}
                  className="grid gap-3 rounded-xl border border-surface-200 p-3 dark:border-surface-700 sm:grid-cols-[minmax(0,1fr)_8rem_auto] sm:items-end"
                >
                  <label className="space-y-1 text-xs font-semibold text-surface-600 dark:text-surface-300">
                    Producto
                    <select
                      className="min-h-11 w-full rounded-xl border border-surface-300 bg-white px-3 text-base dark:border-surface-700 dark:bg-surface-950"
                      value={line.product_id}
                      required
                      onChange={(event) =>
                        updateDraftLine(line.id, { product_id: event.target.value })
                      }
                    >
                      <option value="">Seleccionar producto</option>
                      {selectableProducts.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name} · {item.owner.name}
                        </option>
                      ))}
                    </select>
                    {product && (
                      <span className="block font-normal text-surface-500 dark:text-surface-400">
                        Stock: {formatQuantity(product.stock_quantity, product.sale_unit)}
                      </span>
                    )}
                  </label>
                  <label className="space-y-1 text-xs font-semibold text-surface-600 dark:text-surface-300">
                    Cantidad{product ? ` (${product.sale_unit})` : ''}
                    <input
                      className="min-h-11 w-full rounded-xl border border-surface-300 bg-white px-3 text-base dark:border-surface-700 dark:bg-surface-950"
                      type="number"
                      min="0"
                      max={product?.track_stock ? Number(product.stock_quantity) : undefined}
                      step="0.001"
                      value={line.quantity}
                      disabled={!product || product.current_price === null}
                      onChange={(event) =>
                        updateDraftLine(line.id, { quantity: event.target.value })
                      }
                      aria-label={`Cantidad ${product?.name ?? ''}`}
                    />
                  </label>
                  <div className="flex items-center justify-between gap-3 sm:flex-col sm:items-end">
                    <span className="text-sm font-bold text-surface-900 dark:text-white">
                      {product ? formatCurrency(product.current_price) : 'Elegí un producto'}
                    </span>
                    <button
                      type="button"
                      className="min-h-11 rounded-xl border border-red-200 px-3 text-sm font-semibold text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950"
                      onClick={() => setDraft((current) => current.filter((item) => item.id !== line.id))}
                    >
                      Quitar
                    </button>
                  </div>
                </div>
              )
            })}
            {draft.length === 0 && (
              <p className="rounded-xl bg-surface-100 p-4 text-sm dark:bg-surface-800">
                Agregá un producto para iniciar la venta.
              </p>
            )}
          </div>
        </section>

        {!isCredit && ownerIds.length > 0 && (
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
              creditMutation.isPending ||
              selectedLines.length === 0 ||
              selectedLines.length !== draft.length ||
              sellers.length === 0 ||
              selectedLines.some((line) =>
                products.find((product) => product.id === line.product_id)?.current_price === null,
              ) ||
              (isCredit && !customerId)
            }
          >
            {saleMutation.isPending || creditMutation.isPending
              ? 'Guardando…'
              : isCredit ? 'Registrar fiado' : 'Registrar venta'}
          </button>
        </div>
        {saleMutation.error && <p className="text-sm text-red-700" role="alert">{errorMessage(saleMutation.error)}</p>}
        {creditMutation.error && <p className="text-sm text-red-700" role="alert">{errorMessage(creditMutation.error)}</p>}
        {saleMutation.isSuccess && (
          <p className="text-sm font-semibold text-green-700" role="status">La venta se registró correctamente.</p>
        )}
        {creditMutation.isSuccess && (
          <p className="text-sm font-semibold text-green-700" role="status">El fiado se registró correctamente.</p>
        )}
      </form>

      <section className="space-y-4" aria-labelledby="sales-history-title">
        <div>
          <h2 id="sales-history-title" className="text-2xl font-bold text-surface-900 dark:text-white">
            Historial de ventas
          </h2>
          <p className="text-sm text-surface-600 dark:text-surface-300">
            Ventas pagadas y fiados quedan registrados en una sola cronología.
          </p>
        </div>
        {(historyQuery.isPending || creditsQuery.isPending) && <p role="status">Cargando historial…</p>}
        {historyQuery.error && <p className="text-sm text-red-700" role="alert">{errorMessage(historyQuery.error)}</p>}
        {creditsQuery.error && <p className="text-sm text-red-700" role="alert">{errorMessage(creditsQuery.error)}</p>}
        <div className="grid gap-3">
          {historyEntries.map((entry) => entry.type === 'sale' ? (
            <article key={`sale-${entry.id}`} className="space-y-3 rounded-2xl border border-surface-200 bg-white p-4 dark:border-surface-800 dark:bg-surface-900 sm:p-5">
              {(() => {
                const sale = entry.record
                return <>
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
                </>
              })()}
            </article>
          ) : (
            <article key={`credit-${entry.id}`} className="space-y-3 rounded-2xl border border-amber-200 bg-white p-4 dark:border-amber-900 dark:bg-surface-900 sm:p-5">
              {(() => {
                const credit = entry.record
                return <>
                  <header className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="font-bold text-surface-900 dark:text-white">{credit.customer_name} · Fiado</h3>
                      <p className="text-sm text-surface-500 dark:text-surface-400">
                        {formatDateTime(credit.occurred_at)} · Vendedor: {credit.seller_name}
                      </p>
                    </div>
                    <p className="text-lg font-extrabold">{formatCurrency(credit.estimated_total)}</p>
                  </header>
                  <ul className="space-y-1 text-sm">
                    {credit.items.map((item) => (
                      <li key={item.id} className="flex flex-wrap justify-between gap-x-4">
                        <span>{formatQuantity(item.quantity, item.sale_unit)} {item.product_name} · {item.owner_name}</span>
                        <span>{formatCurrency(item.estimated_total)}</span>
                      </li>
                    ))}
                  </ul>
                </>
              })()}
            </article>
          ))}
          {!historyQuery.isPending && !creditsQuery.isPending && !historyQuery.error && !creditsQuery.error && historyEntries.length === 0 && (
            <p className="rounded-xl bg-surface-100 p-4 text-sm dark:bg-surface-800">Todavía no hay ventas registradas.</p>
          )}
        </div>
      </section>
    </div>
  )
}
