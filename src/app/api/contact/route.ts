import { NextResponse } from "next/server";
import { appFetch, ErreurApp } from "@/lib/app-api";

/**
 * Formulaire de contact — écrit dans l'application KIKDEV (`/v1/messages`).
 *
 * Le back applique ses propres garde-fous (taille du corps, validation, anti-spam par champ piège
 * et délai) et notifie la praticienne : la route du site ne fait que transporter le formulaire. Elle
 * n'envoie plus d'e-mail elle-même, donc plus de double notification.
 */

export async function POST(req: Request) {
  try {
    const corps = (await req.json()) as Record<string, unknown>;

    const nom = typeof corps.name === "string" ? corps.name.trim() : "";
    const email = typeof corps.email === "string" ? corps.email.trim() : "";
    const message = typeof corps.message === "string" ? corps.message.trim() : "";

    if (!nom || !email.includes("@") || !message) {
      return NextResponse.json({ message: "Merci de remplir votre nom, votre e-mail et votre message." }, { status: 400 });
    }

    if (corps.consent !== true) {
      return NextResponse.json({ message: "Merci d'accepter l'utilisation de vos données." }, { status: 400 });
    }

    await appFetch("/api/v1/messages", {
      methode: "POST",
      corps: {
        nom,
        email,
        telephone: typeof corps.phone === "string" ? corps.phone : null,
        sujet: typeof corps.service === "string" && corps.service.trim() !== "" ? corps.service.trim() : null,
        corps: message,
        // Le formulaire du site n'a pas de champ piège visible : le délai de remplissage suffit,
        // et le back refuse un envoi déclaré en moins de trois secondes.
        secondes: typeof corps.secondes === "number" ? corps.secondes : 5,
      },
    });

    return NextResponse.json({ message: "Message envoyé. Merci !" });
  } catch (error) {
    if (error instanceof ErreurApp) {
      return NextResponse.json({ message: error.message }, { status: error.statut });
    }
    console.error("Erreur API contact :", error);
    return NextResponse.json({ message: "Erreur serveur" }, { status: 500 });
  }
}
