export interface Product {
  id: string;
  name: string;
  price: number;
  stock: number;
  imageUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Order {
  id: string;
  productId: string;
  product?: Product;
  quantity: number;
  totalPrice: number;
  status: 'PENDING' | 'CONFIRMED' | 'FAILED';
  idempotencyKey: string;
  createdAt: string;
  updatedAt: string;
}

export interface CartItem {
  product: Product;
  quantity: number;
  idempotencyKey: string;
}

export interface CheckoutPayload {
  productId: string;
  quantity: number;
}

export interface CartCheckoutItem {
  productId: string;
  quantity: number;
  idempotencyKey: string;
}

export interface CartItemResult {
  productId: string;
  order?: Order;
  error?: {
    code: string;
    message: string;
    retryable: boolean;
  };
}

export type CartOrderItemStatus = 'PENDING' | 'PROCESSING' | 'CONFIRMED' | 'FAILED';
export type CartOrderStatus = 'PENDING' | 'PROCESSING' | 'CONFIRMED' | 'PARTIAL' | 'FAILED';

export interface CartOrderItem {
  id: string;
  cartOrderId: string;
  productId: string;
  product?: Product;
  quantity: number;
  unitPrice: number | null;
  status: CartOrderItemStatus;
  errorCode: string | null;
  erpOrderId: string | null;
  idempotencyKey: string;
  createdAt: string;
  updatedAt: string;
}

export interface CartOrder {
  id: string;
  status: CartOrderStatus;
  totalPrice: number | null;
  items: CartOrderItem[];
  createdAt: string;
  updatedAt: string;
}

export interface ApiError {
  error: string;
  message: string;
  statusCode: number;
  details?: { path: string; message: string }[];
}
