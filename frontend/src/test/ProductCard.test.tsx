import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, beforeEach } from 'vitest';
import { ProductCard } from '../components/ProductCard';
import { useCartStore } from '../store/useCartStore';
import type { Product } from '../types';

const mockProduct: Product = {
  id: 'prod-1',
  name: 'Capinha iPhone 15',
  price: 34.9,
  stock: 5,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

beforeEach(() => {
  useCartStore.getState().clearCart();
});

describe('ProductCard', () => {
  it('renderiza nome e preço do produto', () => {
    render(<ProductCard product={mockProduct} />);
    expect(screen.getByText('Capinha iPhone 15')).toBeInTheDocument();
    expect(screen.getByText('R$ 34.90')).toBeInTheDocument();
  });

  it('exibe botão de adicionar ao carrinho quando há estoque', () => {
    render(<ProductCard product={mockProduct} />);
    expect(screen.getByText('Adicionar ao carrinho')).toBeInTheDocument();
  });

  it('adiciona produto ao carrinho ao clicar no botão', () => {
    render(<ProductCard product={mockProduct} />);
    fireEvent.click(screen.getByText('Adicionar ao carrinho'));
    const { items } = useCartStore.getState();
    expect(items).toHaveLength(1);
    expect(items[0].product.id).toBe('prod-1');
    expect(items[0].quantity).toBe(1);
  });

  it('não permite adicionar produto esgotado', () => {
    const outOfStock = { ...mockProduct, stock: 0 };
    render(<ProductCard product={outOfStock} />);
    expect(screen.getByText('Esgotado')).toBeInTheDocument();
    const button = screen.getByRole('button');
    expect(button).toBeDisabled();
  });
});
