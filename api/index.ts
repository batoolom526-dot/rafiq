// Vercel function: every /api/* request is rewritten here (see vercel.json).
import { handle } from '../server/router.js';

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const DELETE = handle;
export const OPTIONS = handle;
