import { Link, useLocation } from 'react-router-dom';
import { useCartStore } from '@/store/useCartStore';

function CartIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth={1.5}
      stroke="currentColor"
      className="w-5 h-5"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M2.25 3h1.386c.51 0 .955.343 1.087.835l.383 1.437M7.5 14.25a3 3 0 00-3 3h15.75m-12.75-3h11.218c1.121-2.3 2.1-4.684 2.924-7.138a60.114 60.114 0 00-16.536-1.84M7.5 14.25L5.106 5.272M6 20.25a.75.75 0 11-1.5 0 .75.75 0 011.5 0zm12.75 0a.75.75 0 11-1.5 0 .75.75 0 011.5 0z"
      />
    </svg>
  );
}

export function Navbar() {
  const totalItems = useCartStore((s) => s.getTotalItems());
  const location = useLocation();

  const linkClass = (path: string) =>
    [
      'text-sm font-medium px-3 py-1.5 rounded transition-colors',
      location.pathname === path
        ? 'bg-blue-100 text-blue-700'
        : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100',
    ].join(' ');

  return (
    <nav className="border-b border-gray-200 bg-white sticky top-0 z-10 shadow-sm">
      <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between">
        <Link to="/" className="font-bold text-gray-900 text-lg tracking-tight">
          📱 Cell Shop
        </Link>

        <div className="flex items-center gap-1">
          <Link to="/" className={linkClass('/')}>
            Produtos
          </Link>

          <Link to="/orders" className={linkClass('/orders')}>
            Pedidos
          </Link>

          <Link
            to="/cart"
            className={[
              'relative flex items-center gap-1.5 px-3 py-1.5 rounded text-sm font-medium transition-colors',
              location.pathname === '/cart'
                ? 'bg-blue-100 text-blue-700'
                : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100',
            ].join(' ')}
          >
            <CartIcon />
            <span>Carrinho</span>
            {totalItems > 0 && (
              <span className="absolute -top-1 -right-1 bg-blue-600 text-white text-xs font-bold rounded-full min-w-[18px] h-[18px] flex items-center justify-center px-1">
                {totalItems > 99 ? '99+' : totalItems}
              </span>
            )}
          </Link>
        </div>
      </div>
    </nav>
  );
}
