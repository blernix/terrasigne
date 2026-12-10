import { createSlug } from "@/lib/utils";

/**
 * Source de contenu : l'application KIKDEV, plus Directus.
 *
 * Ce fichier remplace `directus.ts`. Il expose **les mêmes fonctions et les mêmes formes** pour que
 * les pages et composants n'aient pas bougé d'une ligne : la migration porte sur la source des
 * données, pas sur le site. Un futur lecteur doit pouvoir comparer avec l'ancien fichier et voir,
 * fonction par fonction, d'où vient chaque champ.
 *
 * Correspondances assumées (l'app est plus simple que Directus) :
 * - `services` → `prestations` : `titre` ← `nom`, `duree` ← `duree_min`, `pause` ← `tampon_min`,
 *   `prix` en euros ← `prix_cents / 100` ;
 * - `formule` (variantes durée/prix) → **une seule** formule implicite par prestation ;
 * - `categorie_id` → l'app n'a pas encore de catégories : tout est « Séances » ;
 * - `pdf` d'une prestation → l'app n'en gère pas : `null` partout ;
 * - `carrousel` (Directus) → `photos` de `/v1/site`, dans l'ordre choisi par la praticienne.
 *
 * Aucune écriture ici : la lecture seule est une règle du contrat `/v1`.
 */

const API = (process.env.KIKDEV_API || "https://praticiens.killian-lecrut.com").replace(/\/+$/, "");
const TOKEN = process.env.KIKDEV_SITE_TOKEN || "";

/** Une seule valeur pour toutes les pages : 60 s. Le back invalide par tag côté site. */
const REVALIDATE = 60;

type PrestationApi = {
  id: number;
  nom: string;
  duree_min: number | null;
  prix_cents: number | null;
  description: string | null;
  ordre: number;
};

type ArticleApi = {
  id: number;
  titre: string;
  slug: string;
  extrait: string | null;
  corps: string | null;
  couverture: string | null;
  publie_le: string | null;
  maj_le: string | null;
};

type SiteApi = {
  client_id: number;
  nom: string;
  praticien: string;
  telephone: string | null;
  timezone: string;
  statut: "en_ligne" | "ferme";
  newsletter: boolean;
  photos: { url: string | null; legende: string | null }[];
  vitrine: Record<string, string>;
};

type ContenuApi = {
  site: { client_id: number; nom: string; praticien: string; telephone: string | null; timezone: string; statut: string };
  articles: ArticleApi[];
  prestations: PrestationApi[];
};

async function appGet<T>(chemin: string, tags: string[]): Promise<T> {
  if (!TOKEN) throw new Error("KIKDEV_SITE_TOKEN manquant");

  const res = await fetch(`${API}${chemin}`, {
    headers: { "x-site-token": TOKEN, accept: "application/json" },
    next: { revalidate: REVALIDATE, tags },
  });

  // Un 401 ici n'est pas une panne : c'est un token faux ou retiré. On le dit clairement, sinon
  // l'écran se contente d'un site vide sans que personne ne comprenne pourquoi.
  if (res.status === 401) throw new Error("KIKDEV : token de site refusé");
  if (!res.ok) throw new Error(`KIKDEV ${res.status} sur ${chemin}`);
  return (await res.json()) as T;
}

export async function getSite(): Promise<SiteApi> {
  return appGet<SiteApi>("/api/v1/site", ["site"]);
}

async function getContenu(): Promise<ContenuApi> {
  return appGet<ContenuApi>("/api/v1/contenu", ["contenu"]);
}

/* ------------------------------------------------------------------ */
/* Prestations                                                         */
/* ------------------------------------------------------------------ */

/** Forme « service » attendue par les pages (héritée de Directus). */
export interface ServiceVue {
  id: string;
  titre: string;
  description: string;
  prix: number | null;
  duree: number | null;
  pause: number | null;
  rendez_vous: boolean;
  status: string;
  slug: string;
}

function versService(p: PrestationApi): ServiceVue {
  return {
    id: String(p.id),
    titre: p.nom,
    description: p.description ?? "",
    prix: p.prix_cents === null ? null : Math.round(p.prix_cents) / 100,
    duree: p.duree_min,
    pause: null,
    rendez_vous: true,
    status: "published",
    slug: createSlug(p.nom),
  };
}

export async function fetchService(serviceId: string): Promise<ServiceVue> {
  const contenu = await getContenu();
  const trouve = contenu.prestations.find((p) => String(p.id) === String(serviceId));
  if (!trouve) throw new Error(`prestation ${serviceId} introuvable`);
  return versService(trouve);
}

/** Compatibilité : les pages appellent encore cette fonction pour les fichiers. */
export function getDirectusFileUrl(chemin: string): string {
  if (/^https?:\/\//i.test(chemin)) return chemin;
  return `${API}/api/media/${chemin.replace(/^\/+/, "")}`;
}

export interface BookingOption {
  serviceId: string;
  titre: string;
  duree: number;
  pause: number;
  prix: number | null;
  pdf: { name: string; url: string } | null;
}

/**
 * Prestation réservable : l'app ne connaît ni formules ni PDF. La durée vient de la prestation,
 * le prix du prix au centime. Rend `null` si la prestation n'existe pas ou n'est pas publiée.
 */
export async function fetchBookingOption(
  serviceId: string,
  _formuleId?: string | null,
): Promise<BookingOption | null> {
  const contenu = await getContenu();
  const p = contenu.prestations.find((x) => String(x.id) === String(serviceId));
  if (!p) return null;

  const duree = Number(p.duree_min);
  if (!Number.isFinite(duree) || duree <= 0) return null;

  return {
    serviceId: String(p.id),
    titre: p.nom,
    duree,
    pause: 0,
    prix: p.prix_cents === null ? null : Math.round(p.prix_cents) / 100,
    pdf: null,
  };
}

/** Carrousel : l'app rend des URL absolues, le composant sait les prendre telles quelles. */
export async function getCarrousel() {
  const site = await getSite();
  return (site.photos ?? []).map((photo, index) => ({
    id: index + 1,
    images: {
      url: photo.url,
      title: photo.legende ?? undefined,
    },
  }));
}

export async function getFeaturedServices() {
  const contenu = await getContenu();
  return contenu.prestations
    .slice()
    .sort((a, b) => a.ordre - b.ordre)
    .map((p) => ({
      id: p.id,
      titre: p.nom,
      description: p.description ?? "",
      prix: p.prix_cents === null ? null : p.prix_cents / 100,
      duree: p.duree_min,
      mode_rdv: [] as string[],
      categorie: { titre: (p as { categorie?: string | null }).categorie ?? "Sans catégorie" },
      sort: p.ordre,
    }));
}

async function getFormattedServices() {
  const contenu = await getContenu();
  // L'app expose désormais ses vraies catégories : on les utilise. Les mettre « Séances » en dur
  // rangeait les dix-sept soins de Cindy dans un seul bloc, sans ordre apparent.
  const categories = ((contenu as unknown as {
    categories?: { prestations?: { id: number; nom: string; description: string | null; couverture: string | null }[] };
  }).categories?.prestations ?? []);
  const parId = new Map(categories.map((c) => [String(c.id), c]));

  return contenu.prestations.map((p) => {
    const service = versService(p);
    const cat = parId.get(String((p as { categorie_id?: number | null }).categorie_id ?? ""));
    return {
      ...service,
      // `sort` est ce que le gabarit de Cindy lisait pour ordonner : sans lui, l'ordre du back ne
      // remontait pas jusqu'à la page.
      sort: (p as { ordre?: number }).ordre ?? 0,
      formules:
        service.duree && service.duree > 0
          ? [
              {
                id: null as string | null,
                titre: `${service.duree} min`,
                duree: Number(service.duree),
                pause: 0,
                prix: service.prix,
              },
            ]
          : [],
      categorie: {
        titre: cat?.nom ?? (p as { categorie?: string | null }).categorie ?? "Sans catégorie",
        description: cat?.description ?? "",
        couverture: cat?.couverture ?? "/images/default-cover.jpg",
      },
    };
  });
}

export async function getServiceCategories() {
  const services = await getFormattedServices();
  if (services.length === 0) return [];

  const grouped: Record<
    string,
    { category: string; description: string; couverture: string; slug: string; services: unknown[] }
  > = {};
  for (const s of services) {
    const cle = s.categorie.titre;
    if (!grouped[cle]) {
      grouped[cle] = {
        category: cle,
        description: s.categorie.description || "Pas de description disponible.",
        couverture: s.categorie.couverture,
        slug: createSlug(cle),
        services: [],
      };
    }
    grouped[cle].services.push(s);
  }
  return Object.values(grouped);
}

export async function getServiceSlugs(): Promise<string[]> {
  const services = await getFormattedServices();
  return Array.from(new Set(services.map((s) => String(s.slug))));
}

export async function getServiceBySlug(slug: string) {
  const services = await getFormattedServices();
  return services.find((s) => s.slug === slug) || null;
}

/* ------------------------------------------------------------------ */
/* Blog                                                                */
/* ------------------------------------------------------------------ */

function versArticle(a: ArticleApi) {
  return {
    id: a.id,
    titre: a.titre,
    contenu: a.corps ?? "",
    date_created: a.publie_le,
    date_updated: a.maj_le,
    categorie: "Sans catégorie",
    couverture: a.couverture ?? undefined,
    extrait: a.extrait ?? "",
    slug: a.slug,
  };
}

export async function getArticles(options: { featured?: boolean; category?: string; search?: string } = {}) {
  const contenu = await getContenu();
  let articles = contenu.articles.map(versArticle);

  if (options.search) {
    const q = options.search.toLowerCase();
    articles = articles.filter((a) => a.titre.toLowerCase().includes(q));
  }
  // Pas de catégories ni de mise en avant dans l'app : `featured` rend les plus récents.
  if (options.featured) articles = articles.slice(0, 3);

  return articles;
}

export async function getArticleCategories() {
  return [] as { id: number; titre: string }[];
}

export async function getArticle(id: string) {
  const contenu = await getContenu();
  const trouve =
    contenu.articles.find((a) => String(a.id) === String(id)) ??
    contenu.articles.find((a) => a.slug === String(id));
  return trouve ? versArticle(trouve) : null;
}

export async function getArticleIds(): Promise<string[]> {
  const contenu = await getContenu();
  return contenu.articles.map((a) => String(a.id));
}
