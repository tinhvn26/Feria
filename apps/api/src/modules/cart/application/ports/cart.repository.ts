import type { CartLine } from '../../domain/entities/cart.js';

export const CART_REPOSITORY = Symbol('CART_REPOSITORY');

export interface CartRepository {
  list(userId: string): Promise<CartLine[]>;
  change(userId: string, change: (lines: CartLine[]) => CartLine[]): Promise<CartLine[]>;
}
