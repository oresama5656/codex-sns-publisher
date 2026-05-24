export function stripBom(text) {
  return text.replace(/^\uFEFF/, "");
}
