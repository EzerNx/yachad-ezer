// Niveau d'assurance du jeton de connexion : « aal1 » (mot de passe seul)
// ou « aal2 » (mot de passe + code à 6 chiffres).
//
// À appeler SEULEMENT après svc.auth.getUser(token) : c'est getUser qui vérifie
// que le jeton est authentique (signature, expiration). Ici, on lit simplement
// son contenu, qui est alors digne de confiance.
export function niveauAal(token: string): string | null {
  try {
    const partie = token.split(".")[1] ?? "";
    const json = atob(partie.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(partie.length / 4) * 4, "="));
    const aal = JSON.parse(json).aal;
    return typeof aal === "string" ? aal : null;
  } catch {
    return null;
  }
}
