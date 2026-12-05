export class HttpError extends Error {
  constructor(
    public status: number,
    /** Frontend tarjima qiladigan kod */
    public code: string,
  ) {
    super(code);
  }
}
