import { createContext, useContext } from 'react';

/**
 * The Otto outfit of the signed-in kid (ENH-0040): an outfit id from `src/shared/rewards.ts`,
 * or null for none. `SessionProvider` provides it (null while signed out), so every `<Mascot>`
 * on the home page and in the games wears it without the games passing anything.
 */
export const OttoOutfitContext = createContext<string | null>(null);

export function useOttoOutfit(): string | null {
  return useContext(OttoOutfitContext);
}
