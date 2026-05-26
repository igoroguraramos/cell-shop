import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Navbar } from '@/components/Navbar';
import { Home } from '@/pages/Home';
import { Cart } from '@/pages/Cart';
import { Orders } from '@/pages/Orders';
import { CartOrderStatus } from '@/pages/CartOrderStatus';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 2, staleTime: 30_000 },
  },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <div className="min-h-screen bg-gray-50">
          <Navbar />
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/cart" element={<Cart />} />
            <Route path="/orders" element={<Orders />} />
            <Route path="/cart-orders/:id" element={<CartOrderStatus />} />
          </Routes>
        </div>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
