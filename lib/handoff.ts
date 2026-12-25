// Carries a chosen file from the landing page to the studio. It stays in memory and is never uploaded.
let pending: File | null = null;
export const handOff = (f: File) => { pending = f; };
export const takeFile = () => { const f = pending; pending = null; return f; };
