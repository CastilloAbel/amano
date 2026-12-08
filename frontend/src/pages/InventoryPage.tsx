import { FormEvent, useEffect, useMemo, useState } from 'react'

import { apiRequest } from '../services/api'
import type { InventoryMovement, Product } from '../types/catalog'

const movementDate = new Intl.DateTimeFormat('es-AR', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'America/Argentina/Cordoba',
})
const panelClasses = 'rounded-2xl border border-surface-200 bg-white p-4 shadow-sm dark:border-surface-800 dark:bg-surface-900 sm:p-6'
const fieldClasses = 'grid min-w-0 gap-2 text-sm font-semibold text-surface-700 dark:text-surface-200'
const inputClasses = 'min-h-12 w-full rounded-xl border border-surface-300 bg-white px-3 text-base text-surface-900 outline-none focus:border-primary-500 focus:ring-4 focus:ring-primary-100 dark:border-surface-700 dark:bg-surface-800 dark:text-white dark:focus:ring-surface-700'
const buttonClasses = 'min-h-12 rounded-xl bg-primary-600 px-5 font-bold text-white hover:bg-primary-700 disabled:cursor-not-allowed disabled:opacity-60'

export function InventoryPage() {
  const [products, setProducts] = useState<Product[]>([])
  const [movements, setMovements] = useState<InventoryMovement[]>([])
  const [purchaseProductId, setPurchaseProductId] = useState('')
  const [purchaseQuantity, setPurchaseQuantity] = useState('1')
  const [supplier, setSupplier] = useState('')
  const [cost, setCost] = useState('')
  const [adjustProductId, setAdjustProductId] = useState('')
  const [adjustQuantity, setAdjustQuantity] = useState('1')
  const [adjustDirection, setAdjustDirection] = useState<'increase' | 'decrease'>('increase')
  const [adjustNote, setAdjustNote] = useState('')
  const [modal, setModal] = useState<'purchase' | 'adjustment' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  async function load() {
    const [productResult, movementResult] = await Promise.all([
      apiRequest<Product[]>('/catalog/products'),
      apiRequest<InventoryMovement[]>('/inventory/movements'),
    ])
    setProducts(productResult)
    setMovements(movementResult)
    setPurchaseProductId((current) =>
      current || productResult.find((product) => product.track_stock)?.id || '',
    )
    setAdjustProductId((current) =>
      current || productResult.find((product) => product.track_stock)?.id || '',
    )
    setLoading(false)
  }

  useEffect(() => {
    void load().catch((caughtError: unknown) => {
      setLoading(false)
      setError(caughtError instanceof Error ? caughtError.message : 'No se pudo cargar el stock')
    })
  }, [])

  const stockProducts = useMemo(
    () => products.filter((product) => product.track_stock),
    [products],
  )

  async function submitPurchase(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError(null)
    setNotice(null)
    try {
      await apiRequest('/inventory/purchases', {
        method: 'POST',
        body: JSON.stringify({
          supplier: supplier.trim() || null,
          items: [{
            product_id: purchaseProductId,
            quantity: purchaseQuantity,
            acquisition_cost: cost || null,
          }],
        }),
      })
      setPurchaseQuantity('1')
      setSupplier('')
      setCost('')
      setModal(null)
      setNotice('Compra registrada y stock actualizado.')
      await load()
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : 'No se pudo registrar la compra')
    } finally {
      setSaving(false)
    }
  }

  async function submitAdjustment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError(null)
    setNotice(null)
    const signedQuantity = adjustDirection === 'decrease' ? `-${adjustQuantity}` : adjustQuantity
    try {
      await apiRequest('/inventory/movements', {
        method: 'POST',
        body: JSON.stringify({
          product_id: adjustProductId,
          quantity: signedQuantity,
          reason: 'Ajuste manual',
          note: adjustNote.trim() || null,
        }),
      })
      setAdjustQuantity('1')
      setAdjustNote('')
      setModal(null)
      setNotice('Ajuste registrado en el historial.')
      await load()
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : 'No se pudo ajustar el stock')
    } finally {
      setSaving(false)
    }
  }

  const productById = new Map(products.map((product) => [product.id, product]))
  const selectedProduct = stockProducts.find((product) => product.id === adjustProductId)

  return (
    <div className="mx-auto grid w-full max-w-6xl gap-5">
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-bold text-primary-700 dark:text-primary-300">Inventario</p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-surface-900 dark:text-white">
            Stock
          </h1>
          <p className="mt-2 text-surface-600 dark:text-surface-300">
            Consultá todos los productos y registrá reposiciones o correcciones auditables.
          </p>
        </div>
        <button
          type="button"
          className={buttonClasses}
          disabled={stockProducts.length === 0}
          onClick={() => {
            setPurchaseProductId(stockProducts[0]?.id ?? '')
            setModal('purchase')
          }}
        >
          Agregar stock
        </button>
      </section>

      {error && (
        <p
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200"
          role="alert"
        >
          {error}
        </p>
      )}
      {notice && (
        <p
          className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800 dark:border-green-900 dark:bg-green-950 dark:text-green-200"
          role="status"
        >
          {notice}
        </p>
      )}

      <section className={`${panelClasses} grid gap-3`} aria-label="Todos los productos y existencias">
        {products.map((product) => (
          <article
            className="grid min-w-0 gap-3 rounded-xl border border-surface-200 bg-surface-50 p-4 dark:border-surface-800 dark:bg-surface-950 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-center"
            key={product.id}
          >
            <div className="min-w-0">
              <strong className="block break-words text-surface-900 dark:text-white">{product.name}</strong>
              <small className="text-surface-500 dark:text-surface-400">
                {product.category.name} · {product.owner.name}
              </small>
            </div>
            <p className="m-0 text-xl font-extrabold text-primary-700 dark:text-primary-300">
              {product.track_stock
                ? `${product.stock_quantity} ${product.sale_unit}`
                : 'Sin control de stock'}
            </p>
            {product.track_stock && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="min-h-11 rounded-xl border border-surface-300 px-3 text-sm font-semibold text-surface-700 hover:bg-white dark:border-surface-700 dark:text-surface-100 dark:hover:bg-surface-800"
                  onClick={() => {
                    setPurchaseProductId(product.id)
                    setModal('purchase')
                  }}
                >
                  Agregar
                </button>
                <button
                  type="button"
                  className="min-h-11 rounded-xl border border-surface-300 px-3 text-sm font-semibold text-surface-700 hover:bg-white dark:border-surface-700 dark:text-surface-100 dark:hover:bg-surface-800"
                  onClick={() => {
                    setAdjustProductId(product.id)
                    setModal('adjustment')
                  }}
                >
                  Modificar
                </button>
              </div>
            )}
          </article>
        ))}
        {!loading && products.length === 0 && (
          <p className="p-5 text-center text-surface-500 dark:text-surface-400">
            No hay productos activos. Agregá uno desde Productos.
          </p>
        )}
      </section>

      {modal && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-3"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !saving) setModal(null)
          }}
        >
          <section
            className="max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-2xl border border-surface-200 bg-white p-4 shadow-2xl dark:border-surface-800 dark:bg-surface-900 sm:p-6"
            role="dialog"
            aria-modal="true"
            aria-labelledby="stock-modal-title"
          >
      {modal === 'purchase' && (
        <form className={`grid grid-cols-1 gap-4 ${panelClasses}`} onSubmit={submitPurchase}>
          <div>
            <p className="font-bold text-primary-700 dark:text-primary-300">Reposición</p>
            <h2 id="stock-modal-title" className="mt-1 text-xl font-bold text-surface-900 dark:text-white">
              Registrar compra
            </h2>
            <p className="mt-1 text-sm text-surface-500 dark:text-surface-400">
              La compra aumenta el stock y queda vinculada al producto.
            </p>
          </div>
          <label className={`${fieldClasses} lg:col-span-2`}>Producto
            <select
              className={inputClasses}
              value={purchaseProductId}
              onChange={(event) => setPurchaseProductId(event.target.value)}
              required
              disabled={stockProducts.length === 0}
            >
              <option value="">Seleccionar producto</option>
              {stockProducts.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name} · {product.stock_quantity} {product.sale_unit}
                </option>
              ))}
            </select>
          </label>
          <label className={fieldClasses}>Cantidad ingresada
            <input
              className={inputClasses}
              type="number"
              min="0.001"
              step="0.001"
              value={purchaseQuantity}
              onChange={(event) => setPurchaseQuantity(event.target.value)}
              required
            />
          </label>
          <label className={fieldClasses}>Proveedor opcional
            <input
              className={inputClasses}
              value={supplier}
              onChange={(event) => setSupplier(event.target.value)}
            />
          </label>
          <label className={`${fieldClasses} lg:col-span-2`}>Costo unitario opcional (ARS)
            <input
              className={inputClasses}
              type="number"
              min="0"
              step="0.01"
              value={cost}
              onChange={(event) => setCost(event.target.value)}
            />
          </label>
          <button className={`${buttonClasses} lg:col-span-2`} type="submit" disabled={saving || stockProducts.length === 0}>
            {saving ? 'Guardando…' : 'Registrar compra'}
          </button>
        </form>
      )}
      {modal === 'adjustment' && (
        <form className={`grid grid-cols-1 gap-4 ${panelClasses}`} onSubmit={submitAdjustment}>
          <div>
            <p className="font-bold text-primary-700 dark:text-primary-300">Corrección</p>
            <h2 id="stock-modal-title" className="mt-1 text-xl font-bold text-surface-900 dark:text-white">
              Ajustar stock
            </h2>
            <p className="mt-1 text-sm text-surface-500 dark:text-surface-400">
              Registrá entradas o salidas por correcciones, pérdidas o retiros.
            </p>
          </div>
          <label className={`${fieldClasses} lg:col-span-2`}>Producto
            <select
              className={inputClasses}
              value={adjustProductId}
              onChange={(event) => setAdjustProductId(event.target.value)}
              required
              disabled={stockProducts.length === 0}
            >
              <option value="">Seleccionar producto</option>
              {stockProducts.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name} · {product.stock_quantity} {product.sale_unit}
                </option>
              ))}
            </select>
          </label>
          <label className={fieldClasses}>Tipo de ajuste
            <select
              className={inputClasses}
              value={adjustDirection}
              onChange={(event) => setAdjustDirection(event.target.value as 'increase' | 'decrease')}
            >
              <option value="increase">Entrada (+)</option>
              <option value="decrease">Salida (−)</option>
            </select>
          </label>
          <label className={fieldClasses}>Cantidad
            <input
              className={inputClasses}
              type="number"
              min="0.001"
              step="0.001"
              value={adjustQuantity}
              onChange={(event) => setAdjustQuantity(event.target.value)}
              required
            />
          </label>
          <label className={`${fieldClasses} lg:col-span-2`}>Motivo o nota
            <input
              className={inputClasses}
              value={adjustNote}
              onChange={(event) => setAdjustNote(event.target.value)}
              maxLength={500}
              placeholder="Ej.: corrección de inventario"
            />
          </label>
          {adjustDirection === 'decrease' && selectedProduct && (
            <p className="text-sm text-surface-500 dark:text-surface-400 lg:col-span-2">
              Saldo actual: {selectedProduct.stock_quantity} {selectedProduct.sale_unit}.
              No se permite dejar el stock negativo.
            </p>
          )}
          <button className={`${buttonClasses} lg:col-span-2`} type="submit" disabled={saving || stockProducts.length === 0}>
            {saving ? 'Guardando…' : 'Guardar ajuste'}
          </button>
        </form>
      )}
            <button
              type="button"
              className="mt-3 min-h-11 rounded-xl border border-surface-300 px-4 font-semibold text-surface-700 hover:bg-surface-100 dark:border-surface-700 dark:text-surface-100 dark:hover:bg-surface-800"
              disabled={saving}
              onClick={() => setModal(null)}
            >
              Cancelar
            </button>
          </section>
        </div>
      )}

      <section className={panelClasses}>
        <div className="mb-4">
          <h2 className="text-xl font-bold text-surface-900 dark:text-white">
            Historial de movimientos
          </h2>
          <p className="mt-1 text-sm text-surface-500 dark:text-surface-400">
            Los movimientos no se borran; cualquier corrección se registra como un nuevo ajuste.
          </p>
        </div>
        {loading ? (
          <p className="p-5 text-center text-surface-500 dark:text-surface-400" aria-live="polite">
            Cargando movimientos…
          </p>
        ) : movements.length === 0 ? (
          <p className="p-5 text-center text-surface-500 dark:text-surface-400">
            Todavía no hay movimientos de stock.
          </p>
        ) : (
          <div className="grid gap-3">
            {movements.map((movement) => {
              const product = productById.get(movement.product_id)
              const isOutgoing = movement.quantity.startsWith('-')
              return (
                <article
                  className="flex min-w-0 flex-col gap-3 rounded-xl border border-surface-200 bg-surface-50 p-4 dark:border-surface-800 dark:bg-surface-950 sm:flex-row sm:items-center sm:justify-between"
                  key={movement.id}
                >
                  <div className="grid min-w-0 gap-1 [overflow-wrap:anywhere]">
                    <strong className="text-surface-900 dark:text-white">
                      {product?.name ?? 'Producto archivado'}
                    </strong>
                    <small className="text-surface-500 dark:text-surface-400">
                      {movement.reason} · {movementDate.format(new Date(movement.occurred_at))}
                    </small>
                    {movement.note && (
                      <small className="text-surface-500 dark:text-surface-400">{movement.note}</small>
                    )}
                  </div>
                  <div className="grid justify-items-start gap-1 sm:justify-items-end">
                    <strong className={isOutgoing ? 'text-red-700 dark:text-red-300' : 'text-green-700 dark:text-green-300'}>
                      {movement.quantity} {product?.sale_unit ?? ''}
                    </strong>
                    <small className="text-surface-500 dark:text-surface-400">
                      Saldo: {movement.balance_after}
                    </small>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}
