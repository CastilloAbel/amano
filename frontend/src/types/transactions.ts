export type DecimalValue = string | number
export type PaymentMethod = 'efectivo' | 'transferencia' | 'otro'
export type CreditPaymentMethod = 'efectivo' | 'transferencia'
export type PaymentDestination = 'cash_register' | 'owner_account'

export interface TransactionPerson {
  id: string
  name: string
  is_owner: boolean
  is_seller: boolean
}

export interface TransactionProduct {
  id: string
  name: string
  owner: { id: string; name: string }
  sale_unit: string
  stock_quantity: DecimalValue
  track_stock: boolean
  current_price: DecimalValue | null
}

export interface Customer {
  id: string
  name: string
}

export interface CustomerCreate {
  name: string
}

export interface SaleLine {
  product_id: string
  quantity: DecimalValue
  unit_price: DecimalValue
}

export interface OwnerDestination {
  owner_id: string
  destination_type: PaymentDestination
  delivered_to_owner: boolean
}

export interface SaleAllocation extends OwnerDestination {
  owner_name: string
  amount: DecimalValue
}

export interface SaleItem extends SaleLine {
  id: string
  product_name: string
  owner_id: string
  owner_name: string
  sale_unit: string
  total: DecimalValue
}

export interface Sale {
  id: string
  customer_id: string | null
  customer_name: string
  seller_id: string
  seller_name: string
  operator_id: string
  payment_method: PaymentMethod
  total: DecimalValue
  occurred_at: string
  items: SaleItem[]
  allocations: SaleAllocation[]
}

export interface CreditItem {
  id: string
  product_id: string
  product_name: string
  owner_id: string
  owner_name: string
  sale_unit: string
  quantity: DecimalValue
  outstanding_quantity: DecimalValue
  current_price: DecimalValue | null
  estimated_total: DecimalValue | null
}

export interface CreditSettlementSummary {
  id: string
  total: DecimalValue
  payment_method: PaymentMethod
  settled_at: string
}

export interface CreditWithdrawal {
  id: string
  customer_id: string
  customer_name: string
  seller_id: string
  seller_name: string
  operator_id: string
  occurred_at: string
  note: string | null
  items: CreditItem[]
  estimated_total: DecimalValue | null
  is_settled: boolean
  settlements: CreditSettlementSummary[]
}

export interface CreditSettlementItemConfirmation {
  credit_item_id: string
  expected_unit_price: DecimalValue
}

export interface SaleDraftLine {
  id: string
  product_id: string
  quantity: string
}
