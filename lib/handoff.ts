// Carries a chosen file from one page to the studio. It stays in memory and is never uploaded.
type Job = "clips" | "remake"; // remake: the whole video as one clip, ready for a new voice and look
let pending: { file: File; job: Job } | null = null;
export const handOff = (file: File, job: Job = "clips") => { pending = { file, job }; };
export const takeFile = () => { const f = pending; pending = null; return f; };
