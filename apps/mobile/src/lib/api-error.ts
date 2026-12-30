/** An API answer that is not 2xx, with its status (demo mode throws it too) and, when the API sends one, a stable `code`. */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    /** Machine-readable reason some routes send (e.g. "card_declined"), for a message in Portuguese. */
    public readonly code?: string,
    /** With "account_banned": what the only screen left shows. */
    public readonly ban?: { reason?: string; supportEmail: string },
  ) {
    super(message);
  }
}
