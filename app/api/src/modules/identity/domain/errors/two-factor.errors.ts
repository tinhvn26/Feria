export class TwoFactorCodeRequiredError extends Error {
  readonly code = 'TWO_FACTOR_REQUIRED';
  constructor() {
    super('Cần mã xác thực hai lớp để đăng nhập');
    this.name = 'TwoFactorCodeRequiredError';
  }
}

export class InvalidTwoFactorCodeError extends Error {
  readonly code = 'INVALID_TWO_FACTOR_CODE';
  constructor() {
    super('Mã xác thực hai lớp không đúng hoặc đã được dùng');
    this.name = 'InvalidTwoFactorCodeError';
  }
}

export class TooManyTwoFactorAttemptsError extends Error {
  readonly code = 'TOO_MANY_TWO_FACTOR_ATTEMPTS';
  constructor(readonly retryAfterSeconds: number) {
    super('Bạn đã nhập sai mã quá nhiều lần. Hãy thử lại sau, hoặc dùng mã dự phòng');
    this.name = 'TooManyTwoFactorAttemptsError';
  }
}

export class TwoFactorNotAvailableError extends Error {
  readonly code = 'TWO_FACTOR_NOT_AVAILABLE';
  constructor() {
    super('Xác thực hai lớp hiện chỉ dành cho quản trị viên');
    this.name = 'TwoFactorNotAvailableError';
  }
}

export class TwoFactorAlreadyEnabledError extends Error {
  readonly code = 'TWO_FACTOR_ALREADY_ENABLED';
  constructor() {
    super('Tài khoản đã bật xác thực hai lớp');
    this.name = 'TwoFactorAlreadyEnabledError';
  }
}

export class TwoFactorNotSetUpError extends Error {
  readonly code = 'TWO_FACTOR_NOT_SET_UP';
  constructor() {
    super('Chưa cài đặt xác thực hai lớp, hoặc mã QR đã được thay. Hãy làm lại từ đầu');
    this.name = 'TwoFactorNotSetUpError';
  }
}
