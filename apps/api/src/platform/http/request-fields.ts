export const trim = ({ value }: { value: unknown }) => typeof value === 'string' ? value.trim() : value;
export const trimLowerCase = ({ value }: { value: unknown }) => typeof value === 'string' ? value.trim().toLowerCase() : value;
export const optional = (_object: unknown, value: unknown) => value !== undefined;
export const nullable = (_object: unknown, value: unknown) => value != null;
export const uuid = { message: '$property phải là UUID phiên bản 4 hợp lệ.' };
