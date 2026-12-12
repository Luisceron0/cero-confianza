// Una sola forma de error: { error: { code, message, requestId } } (SRS §6.5).
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export const errors = {
  badRequest: (message = 'Solicitud inválida') => new ApiError(400, 'bad_request', message),
  badSignature: () => new ApiError(401, 'bad_signature', 'Sesión inválida'),
  notFound: () => new ApiError(404, 'not_found', 'No encontrado'),
  sessionUsed: () => new ApiError(409, 'session_unavailable', 'La sesión ya se usó o expiró'),
  tooLarge: () => new ApiError(413, 'payload_too_large', 'Cuerpo demasiado grande'),
};
