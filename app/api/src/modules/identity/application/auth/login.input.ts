export interface LoginInput {
  readonly email: string;
  readonly password: string;
  readonly code?: string;
}
