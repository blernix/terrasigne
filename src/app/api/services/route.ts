import { NextResponse } from "next/server";
import { noterIncident } from "@/lib/incidents";
import { getServiceCategories } from "@/lib/contenu";

/**
 * Catalogue des prestations pour l'assistant de réservation.
 *
 * Cette route parlait directement à Directus — elle avait sa propre copie du fetch, sans passer par
 * `directus.ts`, et c'est ce qui a laissé Cindy voir **ses** prestations de production sur le site
 * de test alors que tout le reste lisait l'application. Elle lit désormais la même source que les
 * pages : l'app KIKDEV.
 *
 * La forme rendue ne change pas : mêmes `formules`, mêmes `categorie`, même `mode_rdv`.
 */
export async function GET() {
  try {
    const categories = await getServiceCategories();

    const services = categories.flatMap((categorie) => categorie.services as Record<string, unknown>[]);
    return NextResponse.json(services);
  } catch (error) {
    console.error("Erreur lors de la récupération des services :", error);
    noterIncident("catalogue", error, { route: "/api/services", action: "lecture des prestations" });
    return NextResponse.json({ message: "Erreur serveur" }, { status: 500 });
  }
}
