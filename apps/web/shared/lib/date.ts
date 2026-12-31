const formatter = (options: Intl.DateTimeFormatOptions) => {
  const format = new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", ...options });
  return (value: string) => format.format(new Date(value));
};

export const formatDateTime = formatter({ dateStyle: "short", timeStyle: "short" });
export const formatDate = formatter({ dateStyle: "short" });
export const formatMonth = formatter({ month: "2-digit", year: "numeric" });
