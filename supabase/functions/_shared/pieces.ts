// Pièces jointes des courriels envoyés par l'admin (nouveau courriel et réponses).
// Le navigateur envoie chaque fichier en base64 ; on vérifie tout ici, côté serveur,
// avant de le confier à Brevo. Les fichiers ne sont PAS gardés : seuls leurs noms le sont.

export const MAX_FILES = 3;
export const MAX_FILE_BYTES = 4 * 1024 * 1024;   // 4 Mo par fichier
export const MAX_TOTAL_BYTES = 5 * 1024 * 1024;  // 5 Mo pour l'ensemble
// Documents et images courants seulement (aucun programme, script ni archive)
export const ALLOWED_EXT = ["pdf", "jpg", "jpeg", "png", "gif", "webp", "heic", "txt",
  "doc", "docx", "odt", "rtf", "xls", "xlsx", "ods", "csv", "ppt", "pptx", "odp"];

export type Piece = { name: string; content: string };

// Un nom de fichier sans chemin, sans caractère de contrôle, 120 caractères au plus
export function cleanName(raw: string): string {
  const base = String(raw ?? "").split(/[\\/]/).pop() ?? "";
  return base.replace(/[\u0000-\u001f\u007f<>:"|?*]/g, "").replace(/\s+/g, " ").trim().slice(-120);
}

// Taille réelle (en octets) d'un texte base64
function decodedSize(b64: string): number {
  const pad = b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0;
  return Math.floor(b64.length / 4) * 3 - pad;
}

// Vérifie la liste reçue. Rend { pieces } si tout va bien, sinon { error } (message en français).
export function checkPieces(input: unknown): { pieces: Piece[]; error?: undefined } | { error: string; pieces?: undefined } {
  if (input == null) return { pieces: [] };
  if (!Array.isArray(input)) return { error: "pièces jointes illisibles" };
  if (input.length > MAX_FILES) return { error: `${MAX_FILES} pièces jointes au plus` };
  const pieces: Piece[] = [];
  let total = 0;
  for (const raw of input) {
    const name = cleanName((raw as Piece)?.name);
    const content = String((raw as Piece)?.content ?? "").replace(/\s+/g, "");
    const ext = name.includes(".") ? name.split(".").pop()!.toLowerCase() : "";
    if (!name || !ext) return { error: "une pièce jointe n'a pas de nom valide" };
    if (!ALLOWED_EXT.includes(ext)) return { error: `type de fichier refusé : .${ext}` };
    if (!content || content.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(content)) return { error: `fichier illisible : ${name}` };
    const size = decodedSize(content);
    if (size > MAX_FILE_BYTES) return { error: `fichier trop lourd (4 Mo au plus) : ${name}` };
    total += size;
    if (total > MAX_TOTAL_BYTES) return { error: "pièces jointes trop lourdes (5 Mo au plus en tout)" };
    pieces.push({ name, content });
  }
  return { pieces };
}
