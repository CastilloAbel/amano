import { FormEvent, useEffect, useMemo, useState } from 'react'

import { apiRequest } from '../services/api'
import type { Category, Person, Product } from '../types/catalog'

const saleUnits = ['unidad', 'kg', 'litro', 'botella', 'lata', 'pack']

export function CatalogPage() {
  const [people, setPeople] = useState<Person[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [ownerId, setOwnerId] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [name, setName] = useState('')
  const [sku, setSku] = useState('')
  const [saleUnit, setSaleUnit] = useState('unidad')
  const [price, setPrice] = useState('')
  const [originalPrice, setOriginalPrice] = useState<string | null>(null)
  const [notes, setNotes] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [filter, setFilter] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  async function load() {
    const [peopleResult, categoriesResult, productsResult] = await Promise.all([
      apiRequest<Person[]>('/catalog/people'),
      apiRequest<Category[]>('/catalog/categories'),
      apiRequest<Product[]>('/catalog/products'),
    ])
    setPeople(peopleResult)
    setCategories(categoriesResult)
    setProducts(productsResult)
    setLoading(false)
  }

  useEffect(() => {
    void load().catch((caughtError: unknown) => {
      setLoading(false)
      setError(caughtError instanceof Error ? caughtError.message : 'No se pudo cargar el catálogo')
    })
  }, [])

  function resetForm() {
    setFormOpen(false)
    setEditingId(null)
    setOwnerId('')
    setCategoryId('')
    setName('')
    setSku('')
    setSaleUnit('unidad')
    setPrice('')
    setOriginalPrice(null)
    setNotes('')
  }

  async function submitProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError(null)
    try {
      const payload = {
        owner_id: ownerId,
        category_id: categoryId,
        name: name.trim(),
        sku: sku.trim() || null,
        sale_unit: saleUnit,
        track_stock: true,
        notes: notes.trim() || null,
      }
      const saved = editingId
        ? await apiRequest<Product>(`/catalog/products/${editingId}`, {
            method: 'PATCH',
            body: JSON.stringify(payload),
          })
        : await apiRequest<Product>('/catalog/products', {
            method: 'POST',
            body: JSON.stringify(payload),
          })

      if (price && price !== originalPrice) {
        try {
          await apiRequest(`/inventory/prices/${saved.id}`, {
            method: 'POST',
            body: JSON.stringify({ amount: price }),
          })
        } catch {
          setEditingId(saved.id)
          setOriginalPrice(saved.current_price)
          throw new Error('El producto se guardó, pero no se pudo guardar el precio. Reintentá.')
        }
      }
      resetForm()
      await load()
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : 'No se pudo guardar el producto')
    } finally {
      setSaving(false)
    }
  }

  function editProduct(product: Product) {
    setEditingId(product.id)
    setOwnerId(product.owner.id)
    setCategoryId(product.category.id)
    setName(product.name)
    setSku(product.sku ?? '')
    setSaleUnit(product.sale_unit)
    setPrice(product.current_price ?? '')
    setOriginalPrice(product.current_price)
    setNotes(product.notes ?? '')
    setFormOpen(true)
  }

  async function archiveProduct(product: Product) {
    if (!window.confirm(`¿Archivar ${product.name}? El historial se conservará.`)) return
    setError(null)
    try {
      await apiRequest(`/catalog/products/${product.id}`, { method: 'DELETE' })
      await load()
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : 'No se pudo archivar el producto')
    }
  }

  const filteredProducts = useMemo(() => {
    const query = filter.trim().toLocaleLowerCase('es-AR')
    if (!query) return products
    return products.filter((product) =>
      [product.name, product.sku ?? '', product.owner.name, product.category.name]
        .some((value) => value.toLocaleLowerCase('es-AR').includes(query)),
    )
  }, [filter, products])

  return (
    <div className="mx-auto grid w-full max-w-6xl gap-5">
      <section className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="font-bold text-primary-700 dark:text-primary-300">Catálogo</p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-surface-900 dark:text-white">
            Productos
          </h1>
          <p className="mt-2 text-surface-600 dark:text-surface-300">
            Administrá datos, precios y estado de tus productos.
          </p>
        </div>
        <button
          type="button"
          className="min-h-12 rounded-xl bg-primary-600 px-5 font-bold text-white hover:bg-primary-700"
          onClick={() => {
            resetForm()
            setFormOpen(true)
          }}
        >
          Agregar producto
        </button>
      </section>

      {formOpen && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-3"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) resetForm()
          }}
        >
          <section
            className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-surface-200 bg-white p-4 shadow-2xl dark:border-surface-800 dark:bg-surface-900 sm:p-6"
            role="dialog"
            aria-modal="true"
            aria-labelledby="product-form-title"
          >
          <form
            className="grid grid-cols-1 gap-4 sm:grid-cols-2"
            onSubmit={submitProduct}
          >
        <h2 id="product-form-title" className="col-span-full text-xl font-bold text-surface-900 dark:text-white">
          {editingId ? 'Modificar producto' : 'Agregar producto'}
        </h2>
        <label className="grid min-w-0 gap-2 text-sm font-semibold text-surface-700 dark:text-surface-200">
          Nombre
          <input
            className="min-h-12 w-full rounded-xl border border-surface-300 bg-white px-3 text-base text-surface-900 outline-none focus:border-primary-500 focus:ring-4 focus:ring-primary-100 dark:border-surface-700 dark:bg-surface-800 dark:text-white dark:focus:ring-surface-700"
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
            maxLength={160}
          />
        </label>
        <label className="grid min-w-0 gap-2 text-sm font-semibold text-surface-700 dark:text-surface-200">
          Código opcional
          <input
            className="min-h-12 w-full rounded-xl border border-surface-300 bg-white px-3 text-base text-surface-900 outline-none focus:border-primary-500 focus:ring-4 focus:ring-primary-100 dark:border-surface-700 dark:bg-surface-800 dark:text-white dark:focus:ring-surface-700"
            value={sku}
            onChange={(event) => setSku(event.target.value)}
            maxLength={80}
          />
        </label>
        <label className="grid min-w-0 gap-2 text-sm font-semibold text-surface-700 dark:text-surface-200">
          Propietario
          <select
            className="min-h-12 w-full rounded-xl border border-surface-300 bg-white px-3 text-base text-surface-900 outline-none focus:border-primary-500 focus:ring-4 focus:ring-primary-100 dark:border-surface-700 dark:bg-surface-800 dark:text-white dark:focus:ring-surface-700"
            value={ownerId}
            onChange={(event) => setOwnerId(event.target.value)}
            required
          >
            <option value="">Seleccionar</option>
            {people.filter((person) => person.is_owner).map((person) => (
              <option key={person.id} value={person.id}>{person.name}</option>
            ))}
          </select>
        </label>
        <label className="grid min-w-0 gap-2 text-sm font-semibold text-surface-700 dark:text-surface-200">
          Categoría
          <select
            className="min-h-12 w-full rounded-xl border border-surface-300 bg-white px-3 text-base text-surface-900 outline-none focus:border-primary-500 focus:ring-4 focus:ring-primary-100 dark:border-surface-700 dark:bg-surface-800 dark:text-white dark:focus:ring-surface-700"
            value={categoryId}
            onChange={(event) => setCategoryId(event.target.value)}
            required
          >
            <option value="">Seleccionar</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>{category.name}</option>
            ))}
          </select>
        </label>
        <label className="grid min-w-0 gap-2 text-sm font-semibold text-surface-700 dark:text-surface-200">
          Unidad
          <select
            className="min-h-12 w-full rounded-xl border border-surface-300 bg-white px-3 text-base text-surface-900 outline-none focus:border-primary-500 focus:ring-4 focus:ring-primary-100 dark:border-surface-700 dark:bg-surface-800 dark:text-white dark:focus:ring-surface-700"
            value={saleUnit}
            onChange={(event) => setSaleUnit(event.target.value)}
          >
            {saleUnits.map((unit) => <option key={unit} value={unit}>{unit}</option>)}
          </select>
        </label>
        <label className="grid min-w-0 gap-2 text-sm font-semibold text-surface-700 dark:text-surface-200">
          Precio actual (ARS)
          <input
            className="min-h-12 w-full rounded-xl border border-surface-300 bg-white px-3 text-base text-surface-900 outline-none focus:border-primary-500 focus:ring-4 focus:ring-primary-100 dark:border-surface-700 dark:bg-surface-800 dark:text-white dark:focus:ring-surface-700"
            type="number"
            min="0"
            step="0.01"
            value={price}
            onChange={(event) => setPrice(event.target.value)}
          />
          {editingId && (
            <small className="font-normal text-surface-500 dark:text-surface-400">
              Los cambios de precio se guardan en el historial.
            </small>
          )}
        </label>
        <label className="grid min-w-0 gap-2 text-sm font-semibold text-surface-700 dark:text-surface-200 sm:col-span-2">
          Notas
          <textarea
            className="min-h-24 w-full resize-y rounded-xl border border-surface-300 bg-white px-3 py-2 text-base text-surface-900 outline-none focus:border-primary-500 focus:ring-4 focus:ring-primary-100 dark:border-surface-700 dark:bg-surface-800 dark:text-white dark:focus:ring-surface-700"
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            rows={2}
          />
        </label>
        {error && <p className="text-sm font-medium text-red-700 dark:text-red-400 sm:col-span-2" role="alert">{error}</p>}
        <div className="flex flex-col gap-2 sm:col-span-2 sm:flex-row">
          <button
            className="min-h-12 rounded-xl bg-primary-600 px-5 font-bold text-white hover:bg-primary-700 disabled:cursor-wait disabled:opacity-60 sm:w-auto"
            type="submit"
            disabled={saving}
          >
            {saving ? 'Guardando…' : editingId ? 'Guardar cambios' : 'Agregar producto'}
          </button>
          {editingId && (
            <button
              type="button"
              className="min-h-12 rounded-xl border border-surface-300 px-5 font-semibold text-surface-700 hover:bg-surface-100 dark:border-surface-700 dark:text-surface-100 dark:hover:bg-surface-800"
              onClick={resetForm}
            >
              Cancelar
            </button>
          )}
          {!editingId && (
            <button
              type="button"
              className="min-h-12 rounded-xl border border-surface-300 px-5 font-semibold text-surface-700 hover:bg-surface-100 dark:border-surface-700 dark:text-surface-100 dark:hover:bg-surface-800"
              onClick={resetForm}
            >
              Cancelar
            </button>
          )}
        </div>
      </form>
          </section>
        </div>
      )}

      <section className="rounded-2xl border border-surface-200 bg-white p-4 shadow-sm dark:border-surface-800 dark:bg-surface-900 sm:p-6">
        <div className="mb-4 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h2 className="text-xl font-bold text-surface-900 dark:text-white">Productos cargados</h2>
            <p className="mt-1 text-sm text-surface-500 dark:text-surface-400">
              {products.length} productos activos
            </p>
          </div>
          <label className="grid w-full gap-2 text-sm font-semibold text-surface-700 dark:text-surface-200 sm:max-w-sm">
            <span>Buscar</span>
            <input
              className="min-h-12 w-full rounded-xl border border-surface-300 bg-white px-3 text-base text-surface-900 outline-none focus:border-primary-500 focus:ring-4 focus:ring-primary-100 dark:border-surface-700 dark:bg-surface-800 dark:text-white dark:focus:ring-surface-700"
              type="search"
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              placeholder="Nombre, código, categoría…"
            />
          </label>
        </div>
        {error && !loading && <p className="mb-3 text-sm text-red-700 dark:text-red-400" role="alert">{error}</p>}
        {loading ? (
          <p className="p-5 text-center text-surface-500 dark:text-surface-400" aria-live="polite">
            Cargando productos…
          </p>
        ) : (
          <section className="grid gap-3" aria-label="Lista de productos">
            {filteredProducts.map((product) => (
              <article
                className="grid min-w-0 gap-4 rounded-xl border border-surface-200 bg-surface-50 p-4 dark:border-surface-800 dark:bg-surface-950 sm:flex sm:items-center sm:justify-between"
                key={product.id}
              >
                <div className="grid min-w-0 gap-1 [overflow-wrap:anywhere]">
                  <strong className="text-surface-900 dark:text-white">{product.name}</strong>
                  <small className="text-surface-500 dark:text-surface-400">
                    {product.category.name} · Propietario: {product.owner.name}
                  </small>
                  {product.sku && (
                    <small className="text-surface-500 dark:text-surface-400">Código: {product.sku}</small>
                  )}
                </div>
                <div className="flex min-w-0 flex-wrap items-center gap-3">
                  <span className="text-sm text-surface-700 dark:text-surface-200">
                    {product.stock_quantity} {product.sale_unit}
                  </span>
                  <strong className="text-surface-900 dark:text-white">
                    {product.current_price !== null ? `$ ${product.current_price}` : 'Sin precio'}
                  </strong>
                  <div className="flex w-full flex-wrap gap-2 sm:w-auto">
                    <button
                      type="button"
                      className="min-h-11 flex-1 rounded-xl border border-surface-300 px-3 text-sm font-semibold text-surface-700 hover:bg-white dark:border-surface-700 dark:text-surface-100 dark:hover:bg-surface-800 sm:flex-none"
                      onClick={() => editProduct(product)}
                    >
                      Modificar
                    </button>
                    <button
                      type="button"
                      className="min-h-11 flex-1 rounded-xl border border-red-200 px-3 text-sm font-semibold text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950 sm:flex-none"
                      onClick={() => void archiveProduct(product)}
                    >
                      Archivar
                    </button>
                  </div>
                </div>
              </article>
            ))}
            {filteredProducts.length === 0 && (
              <p className="p-5 text-center text-surface-500 dark:text-surface-400">
                {products.length === 0 ? 'Todavía no hay productos.' : 'No hay coincidencias.'}
              </p>
            )}
          </section>
        )}
      </section>
    </div>
  )
}
