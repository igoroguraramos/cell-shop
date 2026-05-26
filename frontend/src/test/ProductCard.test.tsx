import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { ProductCard } from '../components/ProductCard';
import type { Product } from '../types';

const mockProduct: Product = {
  id: 'prod-1',
  name: 'Capinha iPhone 15',
  price: 34.9,
  stock: 5,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

describe('ProductCard', () => {
  it('renderiza nome e preço do produto', () => {
    render(<ProductCard product={mockProduct} isSelected={false} onSelect={vi.fn()} />);
    expect(screen.getByText('Capinha iPhone 15')).toBeInTheDocument();
    expect(screen.getByText('R$ 34.90')).toBeInTheDocument();
  });

  it('chama onSelect ao clicar no card', () => {
    const onSelect = vi.fn();
    render(<ProductCard product={mockProduct} isSelected={false} onSelect={onSelect} />);
    fireEvent.click(screen.getByTestId('product-card'));
    expect(onSelect).toHaveBeenCalledWith(mockProduct);
  });

  it('não chama onSelect quando produto está esgotado', () => {
    const onSelect = vi.fn();
    const outOfStock = { ...mockProduct, stock: 0 };
    render(<ProductCard product={outOfStock} isSelected={false} onSelect={onSelect} />);
    fireEvent.click(screen.getByTestId('product-card'));
    expect(onSelect).not.toHaveBeenCalled();
    expect(screen.getByText('Esgotado')).toBeInTheDocument();
  });

  it('aplica classe de seleção quando isSelected é true', () => {
    render(<ProductCard product={mockProduct} isSelected={true} onSelect={vi.fn()} />);
    const card = screen.getByTestId('product-card');
    expect(card.className).toContain('border-blue-500');
  });
});
