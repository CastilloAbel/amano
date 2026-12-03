import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { ApiError, apiRequest } from '../services/api'
import type { Customer, CustomerCreate } from '../types/transactions'

function errorMessage(error: unknown): string {
  return error instanceof ApiError ? error.message : 'No se pudo completar la operación.'
}

export function CustomersPage() {
  const queryClient = useQueryClient()
  const [name, setName] = useState('')
  const customersQuery = useQuery({
    queryKey: ['customers'],
    queryFn: () => apiRequest<Customer[]>('/customers'),
  })
  const createCustomer = useMutation({
    mutationFn: (payload: CustomerCreate) =>
      apiRequest<Customer>('/customers', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: async () => {
      setName('')
      await queryClient.invalidateQueries({ queryKey: ['customers'] })
    },
  })

  function submitCustomer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const normalizedName = name.trim()
    if (normalizedName) createCustomer.mutate({ name: normalizedName })
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header className="space-y-2">
        <p className="font-bold text-primary-700 dark:text-primary-300">Personas</p>
        <h1 className="text-3xl font-extrabold tracking-tight text-surface-900 dark:text-white">
          Clientes
        </h1>
        <p className="text-surface-600 dark:text-surface-300">
          Guardá el nombre de clientes frecuentes para asociarlo a sus ventas y fiados.
        </p>
      </header>

      <form
        className="space-y-4 rounded-2xl border border-surface-200 bg-white p-4 shadow-sm dark:border-surface-800 dark:bg-surface-900 sm:p-6"
        onSubmit={submitCustomer}
      >
        <h2 className="text-xl font-bold text-surface-900 dark:text-white">Agregar cliente</h2>
        <label className="block space-y-1 text-sm font-semibold text-surface-700 dark:text-surface-200">
          Nombre
          <input
            className="min-h-12 w-full rounded-xl border border-surface-300 bg-white px-3 text-base dark:border-surface-700 dark:bg-surface-950"
            type="text"
            autoComplete="name"
            maxLength={120}
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <button
          type="submit"
          className="min-h-12 w-full rounded-xl bg-primary-600 px-5 font-bold text-white hover:bg-primary-700 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
          disabled={createCustomer.isPending || !name.trim()}
        >
          {createCustomer.isPending ? 'Guardando…' : 'Agregar cliente'}
        </button>
        {createCustomer.error && (
          <p className="text-sm text-red-700" role="alert">{errorMessage(createCustomer.error)}</p>
        )}
        {createCustomer.isSuccess && (
          <p className="text-sm font-semibold text-green-700" role="status">Cliente agregado correctamente.</p>
        )}
      </form>

      <section className="space-y-3" aria-labelledby="customers-list-title">
        <h2 id="customers-list-title" className="text-2xl font-bold text-surface-900 dark:text-white">
          Clientes frecuentes
        </h2>
        {customersQuery.isPending && <p role="status">Cargando clientes…</p>}
        {customersQuery.error && (
          <p className="text-sm text-red-700" role="alert">{errorMessage(customersQuery.error)}</p>
        )}
        <ul className="divide-y divide-surface-200 overflow-hidden rounded-2xl border border-surface-200 bg-white dark:divide-surface-800 dark:border-surface-800 dark:bg-surface-900">
          {(customersQuery.data ?? []).map((customer) => (
            <li key={customer.id} className="flex min-h-14 items-center px-4 font-medium">
              {customer.name}
            </li>
          ))}
          {!customersQuery.isPending && !customersQuery.error && (customersQuery.data ?? []).length === 0 && (
            <li className="p-4 text-sm text-surface-600 dark:text-surface-300">
              Todavía no hay clientes guardados.
            </li>
          )}
        </ul>
      </section>
    </div>
  )
}
