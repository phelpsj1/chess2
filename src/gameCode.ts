/** No vowels, so codes never spell words, and nothing that looks like something else (0/o, 1/l/i). */
export const CODE_LETTERS = "23456789bcdfghjkmnpqrstvwxyz";

/** 28^6 is about 480 million codes, which keeps guessing a live game impractical. */
export const CODE_LENGTH = 6;

const CODE = new RegExp(`^[${CODE_LETTERS}]{${CODE_LENGTH}}$`, "i");

/** Lets a code be typed in capitals. Older games have longer ids where case matters. */
export const readCode = (id: string) => (CODE.test(id) ? id.toLowerCase() : id);
