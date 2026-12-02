/**
 * The hosted project requires 8+ characters with lower, upper, digit and
 * symbol. Keep this in one place so sign-up, reset and settings all agree
 * with the server instead of letting it answer with a wall of text.
 */
export const PASSWORD_HINT =
  "At least 8 characters, with an uppercase letter, a lowercase letter, a number and a symbol.";

const SYMBOL = /[!@#$%^&*()_+\-=[\]{};':"\\|<>?,./`~]/;

/** First problem with a proposed password, or null when it passes. */
export function passwordProblem(value: string): string | null {
  if (value.length < 8) return "Use at least 8 characters.";
  if (!/[a-z]/.test(value)) return "Add a lowercase letter.";
  if (!/[A-Z]/.test(value)) return "Add an uppercase letter.";
  if (!/[0-9]/.test(value)) return "Add a number.";
  if (!SYMBOL.test(value)) return "Add a symbol, like ! or #.";
  return null;
}

/** Turns the server's password rejection into the same short sentence. */
export function friendlyPasswordError(message: string): string | null {
  return /password should contain|weak_password|password.*(short|characters)/i.test(message)
    ? PASSWORD_HINT
    : null;
}
