export class CartValidationError extends Error {
  readonly code = 'CART_INVALID_INPUT';
  constructor(message = 'Dữ liệu giỏ hàng không hợp lệ') {
    super(message);
    this.name = 'CartValidationError';
  }
}

export class CartItemNotFoundError extends Error {
  readonly code = 'CART_ITEM_NOT_FOUND';
  constructor(message = 'Sản phẩm này không có trong giỏ hàng') {
    super(message);
    this.name = 'CartItemNotFoundError';
  }
}

export class CartItemUnavailableError extends Error {
  readonly code = 'CART_ITEM_UNAVAILABLE';
  constructor(message = 'Sản phẩm này hiện không còn bán') {
    super(message);
    this.name = 'CartItemUnavailableError';
  }
}

export class CartFullError extends Error {
  readonly code = 'CART_FULL';
  constructor(message = 'Giỏ hàng đã đầy; hãy xoá bớt sản phẩm rồi thêm lại') {
    super(message);
    this.name = 'CartFullError';
  }
}
