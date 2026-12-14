# Mobile API Contract

## Source

Verified against the backend routing and envelope primitives in `D:\hardware\backend`:

- `src\app.ts` mounts all API routes under `/api/v1`.
- `src\utils\apiResponse.ts` emits success and error envelopes.
- `src\middleware\error.middleware.ts` normalizes validation, malformed JSON, duplicate, cast and server errors.
- `src\utils\pagination.ts` emits pagination metadata with `page`, `limit`, `total` and `totalPages`.

## Base URL

The mobile app receives `EXPO_PUBLIC_API_BASE_URL` without a version suffix. The shared API client appends `/api/v1` centrally.

Example:

```text
EXPO_PUBLIC_API_BASE_URL=https://api.example.com
Resolved API base URL=https://api.example.com/api/v1
```

## Success Envelope

```ts
type ApiResponse<T> = {
  success: true;
  message: string;
  data: T;
  meta?: Record<string, unknown> | null;
};
```

Backend examples include empty object data for delete/logout-style responses and optional `meta` for list endpoints.

## Error Envelope

```ts
type ApiErrorResponse = {
  success: false;
  message: string;
  errors: Array<{ path?: string; message: string; code?: string | null }>;
};
```

Zod validation errors use `{ path, message }`. Some backend errors may be plain strings; the mobile parser converts those to `{ message }`.

## Request Policy

- Standard timeout: 15 seconds.
- Upload timeout: 45 seconds.
- JSON requests send `Accept: application/json` and `Content-Type: application/json`.
- Upload requests default to `Content-Type: multipart/form-data`.
- Bearer tokens are injected only through an in-memory getter.
- `AbortSignal` is passed through for cancellation.
- No retries are performed by the client.
- Retry helpers allow future capped retries only for safe GET query requests.
- `400`, `401`, `403`, `404` and `409` are never retryable.
- Mutations, order creation and uploads are not retried automatically.

## Normalized Error Kinds

The client normalizes failures into these frontend-safe categories:

```text
validation, authentication, authorization, not_found, conflict, rate_limit,
upload_too_large, external_service, network, timeout, server, unknown
```

Normalized errors include status, safe message, field errors, retryability and a dev-safe diagnostic cause. They do not include tokens, request bodies or sensitive server details.
