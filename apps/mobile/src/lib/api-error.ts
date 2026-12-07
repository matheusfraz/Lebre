/** An API answer that is not 2xx, with its status (demo mode throws it too). */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}
