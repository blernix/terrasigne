/**
 * Accès à l'application KIKDEV depuis le site.
 *
 * Une seule fonction pour tous les appels : elle porte le token, le délai, et les erreurs que les
 * routes savent traduire. Le site est un **consommateur** du back, il n'a aucune base à lui.
 */

const API = (process.env.KIKDEV_API || "https://praticiens.killian-lecrut.com").replace(/\/+$/, "");
const TOKEN = process.env.KIKDEV_SITE_TOKEN || "";

export class ErreurApp extends Error {
  statut: number;
  constructor(message: string, statut = 502) {
    super(message);
    this.statut = statut;
  }
}

type Options = { methode?: string; corps?: unknown; delaiMs?: number; cache?: RequestCache };

export async function appFetch<T = unknown>(chemin: string, options: Options = {}): Promise<T> {
  if (!TOKEN) throw new ErreurApp("KIKDEV_SITE_TOKEN manquant", 500);

  const controleur = new AbortController();
  const minuteur = setTimeout(() => controleur.abort(), options.delaiMs ?? 12_000);

  try {
    const reponse = await fetch(`${API}${chemin}`, {
      method: options.methode ?? "GET",
      headers: {
        "x-site-token": TOKEN,
        accept: "application/json",
        ...(options.corps ? { "content-type": "application/json" } : {}),
      },
      body: options.corps ? JSON.stringify(options.corps) : undefined,
      cache: options.cache ?? "no-store",
      signal: controleur.signal,
    });

    const texte = await reponse.text();
    const donnees = (texte ? JSON.parse(texte) : {}) as T & { message?: string };

    if (!reponse.ok) {
      // Le back rend déjà des messages en français destinés à la visiteuse : on les relaie tels
      // quels, avec le même statut. Sauf 5xx, où l'on reste vague.
      const message =
        reponse.status >= 500
          ? "Le service est momentanément indisponible. Réessayez dans un instant."
          : (donnees.message ?? "Requête refusée.");
      throw new ErreurApp(message, reponse.status);
    }

    return donnees as T;
  } catch (erreur) {
    if (erreur instanceof ErreurApp) throw erreur;
    if (erreur instanceof Error && erreur.name === "AbortError") {
      throw new ErreurApp("Le service met trop de temps à répondre. Réessayez.", 504);
    }
    throw new ErreurApp("Le service est momentanément indisponible. Réessayez dans un instant.", 502);
  } finally {
    clearTimeout(minuteur);
  }
}

export { TOKEN as TOKEN_SITE, API as API_KIKDEV };
