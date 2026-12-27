/** Where the API runs, without a trailing slash. */
export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8008").replace(/\/$/, "");
