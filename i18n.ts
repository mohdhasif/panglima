import ms from "./ms";
// English text is the key, so a missing translation still reads correctly.
let current = "en";
export const setLang = (value: string) => {
  current = value;
};
export const language = () => current;
export const t = (text: string, values: Record<string, any> = {}): string =>
  ((current === "ms" && ms[text]) || text || "").replace(
    /\{(\w+)\}/g,
    (whole, k) => (k in values ? String(values[k]) : whole),
  );
