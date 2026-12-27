const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

/**
 * Transfer content printed in the VietQR: LUMA + yymmddHHMMSS (UTC) + 4 random
 * characters. The backend matches bank notices to the invoice by this exact
 * shape (isPosTransferReference), so the two must change together.
 */
export function createTransferReference(date = new Date()) {
  const random = crypto.getRandomValues(new Uint8Array(4));
  const suffix = Array.from(random, (byte) => ALPHABET[byte % ALPHABET.length]).join("");
  return `LUMA${date.toISOString().slice(2, 19).replace(/\D/g, "")}${suffix}`;
}
