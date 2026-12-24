function normalizeRut(value: string) {
  return value.toUpperCase().replace(/[.\-\s]/g, "");
}

function calculateVerifier(body: string) {
  let sum = 0;
  let multiplier = 2;

  for (let index = body.length - 1; index >= 0; index -= 1) {
    sum += Number(body[index]) * multiplier;
    multiplier = multiplier === 7 ? 2 : multiplier + 1;
  }

  const result = 11 - (sum % 11);
  if (result === 11) return "0";
  if (result === 10) return "K";
  return String(result);
}

export function isValidRut(value: string) {
  const normalized = normalizeRut(value);
  if (!/^\d{1,8}[0-9K]$/.test(normalized)) return false;

  const body = normalized.slice(0, -1);
  const verifier = normalized.slice(-1);
  return calculateVerifier(body) === verifier;
}

export function formatRut(value: string) {
  const normalized = normalizeRut(value);
  if (!isValidRut(value)) return value.trim();

  const body = normalized.slice(0, -1);
  const verifier = normalized.slice(-1);
  const formattedBody = body.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${formattedBody}-${verifier}`;
}

export function normalizeRutForSearch(value: string) {
  return value.toUpperCase().replace(/[^0-9K]/g, "");
}
