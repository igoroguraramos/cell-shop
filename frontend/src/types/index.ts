export interface Product {
  id: string;
  name: string;
  price: number;
  stock: number;
  createdAt: string;
  updatedAt: string;
}

export interface Order {
  id: string;
  productId: string;
  quantity: number;
  totalPrice: number;
  status: 'PENDING' | 'CONFIRMED' | 'FAILED';
  idempotencyKey: string;
  createdAt: string;
}

export interface CheckoutPayload {
  productId: string;
  quantity: number;
}

export interface ApiError {
  error: string;
  message: string;
  statusCode: number;
  details?: { path: string; message: string }[];
}
