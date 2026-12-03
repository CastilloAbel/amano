export interface Person {
  id: string
  name: string
  is_owner: boolean
  is_seller: boolean
  is_active: boolean
}

export interface Category {
  id: string
  name: string
  is_active: boolean
}

export interface Product {
  id: string
  name: string
  sku: string | null
  sale_unit: string
  stock_quantity: string
  track_stock: boolean
  is_active: boolean
  notes: string | null
  owner: Person
  category: Category
  current_price: string | null
}

export interface InventoryMovement {
  id: string
  product_id: string
  quantity: string
  balance_after: string
  reason: string
  source_type: string
  source_id: string | null
  occurred_at: string
  note: string | null
}
