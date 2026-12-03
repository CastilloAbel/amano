import { FormEvent, useEffect, useState } from 'react'

import { apiRequest } from '../services/api'
import type { Category, Product } from '../types/catalog'

const fieldClasses = 'grid min-w-0 gap-2 text-sm font-semibold text-surface-700 dark:text-surface-200'
const inputClasses = 'min-h-12 w-full rounded-xl border border-surface-300 bg-white px-3 text-base text-surface-900 outline-none focus:border-primary-500 focus:ring-4 focus:ring-primary-100 dark:border-surface-700 dark:bg-surface-800 dark:text-white dark:focus:ring-surface-700'
const primaryButtonClasses = 'min-h-12 rounded-xl bg-primary-600 px-5 font-bold text-white hover:bg-primary-700 disabled:cursor-wait disabled:opacity-60'
const secondaryButtonClasses = 'min-h-11 rounded-xl border border-surface-300 px-3 text-sm font-semibold text-surface-700 hover:bg-surface-100 dark:border-surface-700 dark:text-surface-100 dark:hover:bg-surface-800'
const archiveButtonClasses = 'min-h-11 rounded-xl border border-red-200 px-3 text-sm font-semibold text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950'
const panelClasses = 'rounded-2xl border border-surface-200 bg-white p-4 shadow-sm dark:border-surface-800 dark:bg-surface-900 sm:p-6'

export function CategoriesPage() {
  const [categories, setCategories] = useState<Category[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [name, setName] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  async function load() {
    const [categoryResult, productResult] = await Promise.all([
      apiRequest<Category[]>('/catalog/categories?include_inactive=true'),
      apiRequest<Product[]>('/catalog/products'),
    ])
    setCategories(categoryResult)
    setProducts(productResult)
    setLoading(false)
  }

  useEffect(() => {
    void load().catch((caughtError: unknown) => {
      setLoading(false)
      setError(caughtError instanceof Error ? caughtError.message : 'No se pudieron cargar las categorías')
    })
  }, [])

  function resetForm() {
    setEditingId(null)
    setName('')
  }

  async function submitCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError(null)
    try {
      const path = editingId ? `/catalog/categories/${editingId}` : '/catalog/categories'
      await apiRequest<Category>(path, {
        method: editingId ? 'PATCH' : 'POST',
        body: JSON.stringify({ name: name.trim() }),
      })
      resetForm()
      await load()
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : 'No se pudo guardar la categoría')
    } finally {
      setSaving(false)
    }
  }

  function editCategory(category: Category) {
    setEditingId(category.id)
    setName(category.name)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function setCategoryActive(category: Category) {
    const nextActive = !category.is_active
    const activeProductCount = products.filter(
      (product) => product.category.id === category.id,
    ).length
    if (nextActive === false && activeProductCount > 0) {
      setError('Archivá o reasigná los productos activos antes de archivar esta categoría.')
      return
    }
    if (category.is_active && !window.confirm(`¿Archivar ${category.name}?`)) return

    setError(null)
    try {
      await apiRequest<Category>(`/catalog/categories/${category.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: nextActive }),
      })
      await load()
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : 'No se pudo actualizar la categoría')
    }
  }

  const activeCategories = categories.filter((category) => category.is_active)
  const archivedCategories = categories.filter((category) => !category.is_active)

  return (
    <div className="mx-auto grid w-full max-w-6xl gap-5">
      <section>
        <div>
          <p className="font-bold text-primary-700 dark:text-primary-300">Catálogo</p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-surface-900 dark:text-white">
            Categorías
          </h1>
          <p className="mt-2 text-surface-600 dark:text-surface-300">
            Organizá los productos y mantené el historial de cada categoría.
          </p>
        </div>
      </section>

      <form className={`grid grid-cols-1 gap-4 ${panelClasses}`} onSubmit={submitCategory}>
        <h2 className="text-xl font-bold text-surface-900 dark:text-white">
          {editingId ? 'Modificar categoría' : 'Agregar categoría'}
        </h2>
        <label className={fieldClasses}>Nombre de categoría
          <input
            className={inputClasses}
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
            maxLength={120}
            autoComplete="off"
          />
        </label>
        {error && <p className="text-sm font-medium text-red-700 dark:text-red-400" role="alert">{error}</p>}
        <div className="flex flex-col gap-2 sm:flex-row">
          <button className={primaryButtonClasses} type="submit" disabled={saving}>
            {saving ? 'Guardando…' : editingId ? 'Guardar cambios' : 'Agregar categoría'}
          </button>
          {editingId && (
            <button
              type="button"
              className={secondaryButtonClasses}
              onClick={resetForm}
            >
              Cancelar
            </button>
          )}
        </div>
      </form>

      <section className={panelClasses}>
        <div className="mb-4">
          <div>
            <h2 className="text-xl font-bold text-surface-900 dark:text-white">Categorías activas</h2>
            <p className="mt-1 text-sm text-surface-500 dark:text-surface-400">
              {activeCategories.length} categorías
            </p>
          </div>
        </div>
        {loading ? (
          <p className="p-5 text-center text-surface-500 dark:text-surface-400" aria-live="polite">
            Cargando categorías…
          </p>
        ) : activeCategories.length === 0 ? (
          <p className="p-5 text-center text-surface-500 dark:text-surface-400">
            Todavía no hay categorías. Agregá la primera arriba.
          </p>
        ) : (
          <div className="grid gap-3">
            {activeCategories.map((category) => {
              const productCount = products.filter(
                (product) => product.category.id === category.id,
              ).length
              return (
                <article
                  className="flex min-w-0 flex-col gap-3 rounded-xl border border-surface-200 bg-surface-50 p-4 dark:border-surface-800 dark:bg-surface-950 sm:flex-row sm:items-center sm:justify-between"
                  key={category.id}
                >
                  <div className="grid min-w-0 gap-1 [overflow-wrap:anywhere]">
                    <strong className="text-surface-900 dark:text-white">{category.name}</strong>
                    <small className="text-surface-500 dark:text-surface-400">
                      {productCount} {productCount === 1 ? 'producto activo' : 'productos activos'}
                    </small>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      className={secondaryButtonClasses}
                      onClick={() => editCategory(category)}
                    >
                      Modificar
                    </button>
                    <button
                      type="button"
                      className={archiveButtonClasses}
                      onClick={() => void setCategoryActive(category)}
                    >
                      Archivar
                    </button>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </section>

      {archivedCategories.length > 0 && (
        <section className={panelClasses}>
          <div className="mb-4">
            <div>
              <h2 className="text-xl font-bold text-surface-900 dark:text-white">
                Categorías archivadas
              </h2>
              <p className="mt-1 text-sm text-surface-500 dark:text-surface-400">
                Se pueden volver a activar sin perder el historial.
              </p>
            </div>
          </div>
          <div className="grid gap-3">
            {archivedCategories.map((category) => (
              <article
                className="flex min-w-0 flex-col gap-3 rounded-xl border border-surface-200 bg-surface-50 p-4 opacity-80 dark:border-surface-800 dark:bg-surface-950 sm:flex-row sm:items-center sm:justify-between"
                key={category.id}
              >
                <div className="flex min-w-0 flex-wrap items-center gap-3 [overflow-wrap:anywhere]">
                  <strong className="text-surface-900 dark:text-white">{category.name}</strong>
                  <span className="rounded-full bg-surface-200 px-3 py-1 text-xs text-surface-700 dark:bg-surface-700 dark:text-surface-100">
                    Archivada
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className={secondaryButtonClasses}
                    onClick={() => editCategory(category)}
                  >
                    Modificar
                  </button>
                  <button
                    type="button"
                    className={secondaryButtonClasses}
                    onClick={() => void setCategoryActive(category)}
                  >
                    Reactivar
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
