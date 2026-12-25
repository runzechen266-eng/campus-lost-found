/** 业务规则错误：带 HTTP 状态码，由 API 层统一转成响应 */
export class DomainError extends Error {
  status: number;
  fields?: Record<string, string>;

  constructor(status: number, message: string, fields?: Record<string, string>) {
    super(message);
    this.name = 'DomainError';
    this.status = status;
    this.fields = fields;
  }
}
