import { NextResponse } from "next/server";
import { noterIncident } from "@/lib/incidents";

/**
 * Filet de sécurité de la liste d'articles.
 *
 * Le CMS peut hoqueter une seconde : le 12/12/2026 à 20:03 (Antilles), une requête sur 82
 * est revenue 503 derrière nginx, Directus n'ayant jamais vu l'appel. Sans filet, cette
 * seconde devenait une page d'erreur pour le visiteur et une alerte par incident.
 *
 * On garde donc la dernière réponse complète en mémoire : elle sert pendant 60 s de cache
 * (une visite rapprochée n'appelle plus le CMS) et de repli si le CMS échoue.
 * Le repli ne vaut que pour la liste sans filtre : répondre « tous les articles » à une
 * demande « catégorie X » serait un mensonge.
 */
const DUREE_CACHE_MS = 60_000;
let dernierBon: { corps: { articles: unknown[]; total: number }; garde: number } | null = null;

export async function GET(req: Request) {
  let sansParametre = false;
  try {
    const url = new URL(req.url);
    const category = url.searchParams.get("category") || "";
    const search = url.searchParams.get("search") || "";
    const featured = url.searchParams.get("featured") === "true";
    sansParametre = !category && !search && !featured;

    if (sansParametre && dernierBon && Date.now() - dernierBon.garde < DUREE_CACHE_MS) {
      return NextResponse.json(dernierBon.corps, { headers: { "x-blog-cache": "frais" } });
    }

    let filterQuery = "&filter[status][_eq]=published";

    if (featured) {
      filterQuery += `&filter[accueil][_eq]=true`;
    }

    if (category) {
      filterQuery += `&filter[categorie_id][_eq]=${category}`;
    }

    if (search) {
      filterQuery += `&filter[titre][_contains]=${search}`;
    }

    // On retire limit et page pour tout charger
    const response = await fetch(
      `${process.env.NEXT_PUBLIC_DIRECTUS_API}/items/articles?fields=id,titre,contenu,date_created,categorie_id.titre,photo_couverture.filename_disk${filterQuery}`,
      {
        headers: {
          Authorization: `Bearer ${process.env.DIRECTUS_TOKEN}`,
        },
      }
    );

    if (!response.ok) {
      throw new Error(`❌ Erreur API: ${response.status}`);
    }

    const { data: articles, meta } = await response.json();

    const formattedArticles = articles.map((article: any) => ({
      id: article.id,
      titre: article.titre,
      contenu: article.contenu,
      date_created: article.date_created,
      categorie: article.categorie_id?.titre || "Sans catégorie",
      couverture: article.photo_couverture?.filename_disk
        ? `${process.env.NEXT_PUBLIC_DIRECTUS_STORAGE}/uploads/${article.photo_couverture.filename_disk}`
        : undefined,
    }));

    const corps = {
      articles: formattedArticles,
      total: meta?.total_count ?? formattedArticles.length,
    };

    // Seule la liste complète mérite le cache : une liste filtrée n'est pas réutilisable.
    if (sansParametre) dernierBon = { corps, garde: Date.now() };

    return NextResponse.json(corps);
  } catch (error) {
    // Hoquet du CMS : mieux vaut une liste légèrement datée qu'une page d'erreur.
    if (sansParametre && dernierBon) {
      return NextResponse.json(dernierBon.corps, { headers: { "x-blog-cache": "repli" } });
    }
    console.error("❌ Erreur lors de la récupération des articles :", error);
    noterIncident("catalogue", error, { route: "/api/blog", action: "lecture des articles" });
    return NextResponse.json({ message: "Erreur serveur" }, { status: 500 });
  }
}