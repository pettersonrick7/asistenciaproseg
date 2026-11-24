const LOWERCASE = "abcdefghijkmnopqrstuvwxyz";
const UPPERCASE = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const DIGITS = "23456789";
const SYMBOLS = "!@#$%&*+-=?";
const ALL_CHARACTERS = `${LOWERCASE}${UPPERCASE}${DIGITS}${SYMBOLS}`;

function randomInt(maxExclusive: number): number {
  if (!Number.isInteger(maxExclusive) || maxExclusive <= 0) {
    throw new Error("randomInt requiere un entero positivo.");
  }

  const limit = 256 - (256 % maxExclusive);

  while (true) {
    const byte = globalThis.crypto.getRandomValues(new Uint8Array(1))[0];

    if (byte < limit) {
      return byte % maxExclusive;
    }
  }
}

function pick(alphabet: string): string {
  return alphabet[randomInt(alphabet.length)];
}

export function generateTemporaryPassword(length = 20): string {
  if (length < 12) {
    throw new Error("La contraseña temporal debe tener al menos 12 caracteres.");
  }

  const characters = [
    pick(LOWERCASE),
    pick(UPPERCASE),
    pick(DIGITS),
    pick(SYMBOLS),
  ];

  while (characters.length < length) {
    characters.push(pick(ALL_CHARACTERS));
  }

  for (let index = characters.length - 1; index > 0; index -= 1) {
    const swapIndex = randomInt(index + 1);
    [characters[index], characters[swapIndex]] = [
      characters[swapIndex],
      characters[index],
    ];
  }

  return characters.join("");
}
