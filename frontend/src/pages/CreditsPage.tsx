import { useRef, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { ApiError, apiRequest } from '../services/api'
import { formatCurrency, formatDateTime, formatQuantity } from '../services/transactionFormatting'
import type {
  CreditSettlementItemConfirmation,
  CreditWithdrawal,
  Customer,
  OwnerDestination,
  PaymentDestination,
  PaymentMethod,
  TransactionPerson,
  TransactionProduct,
} from '../types/transactions'

interface WithdrawalPayload {
  customer_id: string
  seller_id: string
  items: { product_id: string; quantity: string }[]
}

interface WithdrawalMutation {
  payload: WithdrawalPayload
  idempotencyKey: string
}

interface SettlementPayload {
  payment_method: PaymentMethod
  items: CreditSettlementItemConfirmation[]
  owner_destinations: OwnerDestination[]
}

interface SettlementMutation {
  withdrawalId: string
  payload: SettlementPayload
  idempotencyKey: string
}

type QuantityDraft = Record<string, string>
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

interface WithdrawalCardProps {
  withdrawal: CreditWithdrawal
  isSettling: boolean
  onSettle: (withdrawal: CreditWithdrawal, payload: SettlementPayload) => Promise<void>
}

function WithdrawalCard({ withdrawal, isSettling, onSettle }: WithdrawalCardProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('efectivo')
  const [destinations, setDestinations] = useState<DestinationDraft>({})
  const [error, setError] = useState('')
  const openItems = withdrawal.items.filter((item) => Number(item.outstanding_quantity) > 0)
  const selectedItems = openItems.filter((item) => selectedIds.includes(item.id))
  const ownerIds = [...new Set(selectedItems.map((item) => item.owner_id))]
  const estimate = selectedItems.reduce(
    (sum, item) => sum + Number(item.estimated_total ?? 0),
    0,
  )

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

  async function submitSettlement() {
    setError('')
    if (selectedItems.length === 0) return
    if (selectedItems.some((item) => item.current_price === null)) {
      setError('Hay productos sin precio vigente. Actualizá sus precios antes de cobrar.')
      return
    }
    const confirmedTotal = selectedItems.reduce(
      (sum, item) => sum + Number(item.outstanding_quantity) * Number(item.current_price),
      0,
    )
    const formattedTotal = formatCurrency(confirmedTotal)
    if (!window.confirm(`Vas a cobrar ${formattedTotal} al precio actual. ¿Confirmás el cobro?`)) {
      return
    }
    const payload: SettlementPayload = {
      payment_method: paymentMethod,
      items: selectedItems.map((item) => ({
        credit_item_id: item.id,
        expected_unit_price: String(item.current_price),
      })),
      owner_destinations: ownerIds.map((ownerId) => destinationFor(ownerId, destinations)),
    }
    try {
      await onSettle(withdrawal, payload)
      setSelectedIds([])
      setDestinations({})
    } catch (settlementError) {
      setError(errorMessage(settlementError))
    }
  }

  return (
    <article className="space-y-4 rounded-2xl border border-surface-200 bg-white p-4 shadow-sm dark:border-surface-800 dark:bg-surface-900 sm:p-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-bold text-surface-900 dark:text-white">{withdrawal.customer_name}</h3>
          <p className="text-sm text-surface-500 dark:text-surface-400">
            {formatDateTime(withdrawal.occurred_at)} · Vendedor: {withdrawal.seller_name}
          </p>
        </div>
        <div className="text-right">
          <p className="text-xs text-surface-500 dark:text-surface-400">Valor estimado al precio actual</p>
          <p className="font-extrabold">{formatCurrency(withdrawal.estimated_total)}</p>
        </div>
      </header>

      <ul className="divide-y divide-surface-100 dark:divide-surface-800">
        {withdrawal.items.map((item) => {
          const outstanding = Number(item.outstanding_quantity)
          return (
            <li key={item.id} className="flex min-h-14 items-center gap-3 py-2">
              <input
                type="checkbox"
                className="size-5 shrink-0"
                checked={selectedIds.includes(item.id)}
                disabled={outstanding <= 0}
                onChange={(event) =>
                  setSelectedIds((current) =>
                    event.target.checked
                      ? [...current, item.id]
                      : current.filter((id) => id !== item.id),
                  )
                }
                aria-label={`Seleccionar ${item.product_name} para cobrar`}
              />
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{item.product_name} · {item.owner_name}</span>
                <span className="block text-sm text-surface-500 dark:text-surface-400">
                  Llevó: {formatQuantity(item.quantity, item.sale_unit)}
                  {outstanding > 0
                    ? ` · Pendiente: ${formatQuantity(item.outstanding_quantity, item.sale_unit)} · Precio actual: ${formatCurrency(item.current_price)}`
                    : ' · Saldado'}
                </span>
              </span>
              <span className="shrink-0 text-sm font-semibold">
                {formatCurrency(item.estimated_total)}
              </span>
            </li>
          )
        })}
      </ul>

      {selectedItems.length > 0 && (
        <section className="space-y-3 rounded-xl bg-surface-50 p-3 dark:bg-surface-800" aria-label="Confirmación del cobro">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-sm font-semibold">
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
            <p className="self-end text-lg font-extrabold">Total a confirmar: {formatCurrency(estimate)}</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {ownerIds.map((ownerId) => {
              const owner = selectedItems.find((item) => item.owner_id === ownerId)
              const destination = destinationFor(ownerId, destinations)
              return (
                <div key={ownerId} className="space-y-2 rounded-xl border border-surface-200 p-3 dark:border-surface-700">
                  <p className="font-semibold">{owner?.owner_name}</p>
                  <label className="flex min-h-11 items-center gap-2 text-sm">
                    <input
                      type="radio"
                      name={`credit-destination-${withdrawal.id}-${ownerId}`}
                      checked={destination.destination_type === 'cash_register'}
                      onChange={() => setDestination(ownerId, 'cash_register')}
                    />
                    Queda en caja
                  </label>
                  <label className="flex min-h-11 items-center gap-2 text-sm">
                    <input
                      type="radio"
                      name={`credit-destination-${withdrawal.id}-${ownerId}`}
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
          {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
          <button
            type="button"
            className="min-h-12 w-full rounded-xl bg-primary-600 px-5 font-bold text-white hover:bg-primary-700 disabled:opacity-50 sm:w-auto"
            disabled={isSettling || selectedItems.some((item) => item.current_price === null)}
            onClick={() => void submitSettlement()}
          >
            {isSettling ? 'Guardando…' : `Confirmar cobro · ${formatCurrency(estimate)}`}
          </button>
        </section>
      )}

      {withdrawal.settlements.length > 0 && (
        <details className="rounded-xl border border-surface-200 p-3 dark:border-surface-700">
          <summary className="min-h-11 cursor-pointer content-center font-semibold">
            Cobros registrados ({withdrawal.settlements.length})
          </summary>
          <ul className="space-y-2 pt-2 text-sm">
            {withdrawal.settlements.map((settlement) => (
              <li key={settlement.id} className="flex flex-wrap justify-between gap-2">
                <span>{formatDateTime(settlement.settled_at)} · {settlement.payment_method}</span>
                <span className="font-semibold">{formatCurrency(settlement.total)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
      {withdrawal.is_settled && (
        <p className="rounded-xl bg-green-50 p-3 text-sm font-semibold text-green-800 dark:bg-green-950 dark:text-green-200">
          Este fiado ya está saldado.
        </p>
      )}
    </article>
  )
}

export function CreditsPage() {
  const queryClient = useQueryClient()
  const idempotency = useRef<{ fingerprint: string; key: string } | null>(null)
  const settlementIdempotency = useRef<{ fingerprint: string; key: string } | null>(null)
  const [customerId, setCustomerId] = useState('')
  const [sellerId, setSellerId] = useState('')
  const [expandedCustomerId, setExpandedCustomerId] = useState<string | null>(null)
  const [quantities, setQuantities] = useState<QuantityDraft>({})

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
  const creditsQuery = useQuery({
    queryKey: ['credits'],
    queryFn: () => apiRequest<CreditWithdrawal[]>('/credits'),
  })
  const sellers = (peopleQuery.data ?? []).filter((person) => person.is_seller)
  const products = productsQuery.data ?? []
  const selectedProducts = products.filter((product) => Number(quantities[product.id] ?? 0) > 0)
  const customerCredits = Object.values(
    (creditsQuery.data ?? []).reduce<
      Record<
        string,
        { customerId: string; customerName: string; withdrawals: CreditWithdrawal[] }
      >
    >((groups, withdrawal) => {
      const group = groups[withdrawal.customer_id] ?? {
        customerId: withdrawal.customer_id,
        customerName: withdrawal.customer_name,
        withdrawals: [],
      }
      group.withdrawals.push(withdrawal)
      groups[withdrawal.customer_id] = group
      return groups
    }, {}),
  )

  const withdrawalMutation = useMutation({
    mutationFn: ({ payload, idempotencyKey }: WithdrawalMutation) =>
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
      setQuantities({})
      setCustomerId('')
      idempotency.current = null
    },
  })

  const settlementMutation = useMutation({
    mutationFn: ({ withdrawalId, payload, idempotencyKey }: SettlementMutation) =>
      apiRequest(`/credits/${withdrawalId}/settlements`, {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey },
        body: JSON.stringify(payload),
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['credits'] }),
        queryClient.invalidateQueries({ queryKey: ['sales'] }),
      ])
      settlementIdempotency.current = null
    },
    onError: async () => {
      await queryClient.invalidateQueries({ queryKey: ['credits'] })
    },
  })

  function submitWithdrawal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const activeSellerId = sellerId || sellers[0]?.id
    if (!customerId || !activeSellerId || selectedProducts.length === 0) return
    const payload: WithdrawalPayload = {
      customer_id: customerId,
      seller_id: activeSellerId,
      items: selectedProducts.map((product) => ({
        product_id: product.id,
        quantity: quantities[product.id],
      })),
    }
    const fingerprint = JSON.stringify(payload)
    if (idempotency.current?.fingerprint !== fingerprint) {
      idempotency.current = { fingerprint, key: crypto.randomUUID() }
    }
    withdrawalMutation.mutate({ payload, idempotencyKey: idempotency.current.key })
  }

  async function submitSettlement(withdrawal: CreditWithdrawal, payload: SettlementPayload) {
    const fingerprint = JSON.stringify({ withdrawalId: withdrawal.id, payload })
    if (settlementIdempotency.current?.fingerprint !== fingerprint) {
      settlementIdempotency.current = { fingerprint, key: crypto.randomUUID() }
    }
    await settlementMutation.mutateAsync({
      withdrawalId: withdrawal.id,
      payload,
      idempotencyKey: settlementIdempotency.current.key,
    })
  }

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <p className="font-bold text-primary-700 dark:text-primary-300">Cuenta corriente</p>
        <h1 className="text-3xl font-extrabold tracking-tight text-surface-900 dark:text-white">Fiados</h1>
        <p className="text-surface-600 dark:text-surface-300">
          El fiado guarda cantidades, no una deuda fija. El cobro usa el precio vigente y no vuelve a descontar stock.
        </p>
      </header>

      <form
        className="space-y-5 rounded-2xl border border-surface-200 bg-white p-4 shadow-sm dark:border-surface-800 dark:bg-surface-900 sm:p-6"
        onSubmit={submitWithdrawal}
      >
        <h2 className="text-xl font-bold text-surface-900 dark:text-white">Registrar retiro</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="space-y-1 text-sm font-semibold">
            Cliente identificado
            <select
              className="min-h-11 w-full rounded-xl border border-surface-300 bg-white px-3 dark:border-surface-700 dark:bg-surface-950"
              required
              value={customerId}
              onChange={(event) => setCustomerId(event.target.value)}
            >
              <option value="">Seleccioná un cliente</option>
              {(customersQuery.data ?? []).map((customer) => (
                <option key={customer.id} value={customer.id}>{customer.name}</option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-sm font-semibold">
            Vendedor
            <select
              className="min-h-11 w-full rounded-xl border border-surface-300 bg-white px-3 dark:border-surface-700 dark:bg-surface-950"
              required
              value={sellerId || sellers[0]?.id || ''}
              onChange={(event) => setSellerId(event.target.value)}
            >
              {sellers.map((seller) => (
                <option key={seller.id} value={seller.id}>{seller.name}</option>
              ))}
            </select>
          </label>
        </div>
        <p className="text-sm font-semibold text-surface-700 dark:text-surface-200">
          Elegí productos y cantidades. No se registra un precio al retirar.
        </p>
        {productsQuery.error && <p className="text-sm text-red-700" role="alert">{errorMessage(productsQuery.error)}</p>}
        <div className="grid gap-3">
          {products.map((product) => (
            <label
              key={product.id}
              className="grid min-h-14 grid-cols-[minmax(0,1fr)_8rem] items-center gap-3 rounded-xl border border-surface-200 p-3 dark:border-surface-700"
            >
              <span className="min-w-0">
                <span className="block truncate font-semibold">{product.name}</span>
                <span className="block text-sm text-surface-500 dark:text-surface-400">
                  {product.owner.name} · Stock: {formatQuantity(product.stock_quantity, product.sale_unit)}
                </span>
              </span>
              <input
                className="min-h-11 w-full rounded-xl border border-surface-300 bg-white px-3 dark:border-surface-700 dark:bg-surface-950"
                type="number"
                min="0"
                max={product.track_stock ? Number(product.stock_quantity) : undefined}
                step="0.001"
                value={quantities[product.id] ?? '0'}
                onChange={(event) =>
                  setQuantities((current) => ({ ...current, [product.id]: event.target.value }))
                }
                aria-label={`Cantidad fiada de ${product.name}`}
              />
            </label>
          ))}
        </div>
        <button
          type="submit"
          className="min-h-12 w-full rounded-xl bg-primary-600 px-5 font-bold text-white hover:bg-primary-700 disabled:opacity-50 sm:w-auto"
          disabled={
            withdrawalMutation.isPending ||
            !customerId ||
            sellers.length === 0 ||
            selectedProducts.length === 0
          }
        >
          {withdrawalMutation.isPending ? 'Guardando…' : 'Registrar retiro fiado'}
        </button>
        {withdrawalMutation.error && (
          <p className="text-sm text-red-700" role="alert">{errorMessage(withdrawalMutation.error)}</p>
        )}
        {withdrawalMutation.isSuccess && (
          <p className="text-sm font-semibold text-green-700" role="status">Retiro registrado correctamente.</p>
        )}
      </form>

      <section className="space-y-4" aria-labelledby="credits-list-title">
        <h2 id="credits-list-title" className="text-2xl font-bold text-surface-900 dark:text-white">
          Deuda por cliente
        </h2>
        {creditsQuery.isPending && <p role="status">Cargando fiados…</p>}
        {creditsQuery.error && <p className="text-sm text-red-700" role="alert">{errorMessage(creditsQuery.error)}</p>}
        {settlementMutation.error && (
          <p className="text-sm text-red-700" role="alert">{errorMessage(settlementMutation.error)}</p>
        )}
        <div className="grid gap-4">
          {customerCredits.map((group) => {
            const hasUnpricedOpenItems = group.withdrawals.some((withdrawal) =>
              !withdrawal.is_settled && withdrawal.estimated_total === null,
            )
            const debt = group.withdrawals.reduce(
              (sum, withdrawal) => sum + Number(withdrawal.estimated_total ?? 0),
              0,
            )
            const isExpanded = expandedCustomerId === group.customerId
            return (
              <article
                key={group.customerId}
                className="overflow-hidden rounded-2xl border border-surface-200 bg-white dark:border-surface-800 dark:bg-surface-900"
              >
                <button
                  type="button"
                  className="flex min-h-16 w-full flex-wrap items-center justify-between gap-3 p-4 text-left hover:bg-surface-50 dark:hover:bg-surface-800 sm:p-5"
                  aria-expanded={isExpanded}
                  onClick={() =>
                    setExpandedCustomerId(isExpanded ? null : group.customerId)
                  }
                >
                  <span>
                    <span className="block font-bold text-surface-900 dark:text-white">
                      {group.customerName}
                    </span>
                    <span className="block text-sm text-surface-500 dark:text-surface-400">
                      {group.withdrawals.filter((withdrawal) => !withdrawal.is_settled).length} fiados pendientes · Ver detalle
                    </span>
                  </span>
                  <span className="text-right">
                    <span className="block text-xs text-surface-500 dark:text-surface-400">
                      Valor estimado al precio actual
                    </span>
                    <span className="text-lg font-extrabold">
                      {hasUnpricedOpenItems ? 'Precio pendiente' : formatCurrency(debt)}
                    </span>
                  </span>
                </button>
                {isExpanded && (
                  <div className="grid gap-4 border-t border-surface-200 p-3 dark:border-surface-800 sm:p-4">
                    {group.withdrawals.map((withdrawal) => (
                      <WithdrawalCard
                        key={withdrawal.id}
                        withdrawal={withdrawal}
                        isSettling={settlementMutation.isPending}
                        onSettle={submitSettlement}
                      />
                    ))}
                  </div>
                )}
              </article>
            )
          })}
          {!creditsQuery.isPending && !creditsQuery.error && (creditsQuery.data ?? []).length === 0 && (
            <p className="rounded-xl bg-surface-100 p-4 text-sm dark:bg-surface-800">
              Todavía no hay retiros fiados registrados.
            </p>
          )}
        </div>
      </section>
    </div>
  )
}
