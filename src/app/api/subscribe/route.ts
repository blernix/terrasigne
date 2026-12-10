import { NextResponse } from "next/server";
import { appFetch, ErreurApp } from "@/lib/app-api";

/**
 * Inscription à la newsletter — écrite dans l'application KIKDEV (`/v1/newsletter`).
 *
 * L'ancienne version envoyait elle-même un mail de confirmation Brevo avec un secret signé. Ici,
 * l'adresse est simplement confiée au back, qui la range **et** la pousse dans la liste Brevo du
 * cabinet. Un site dont la newsletter est désactivée reçoit un 400 du back : on le relaie tel quel.
 */

export async function POST(req: Request) {
  try {
    const corps = (await req.json()) as Record<string, unknown>;
    const email = typeof corps.email === "string" ? corps.email.trim() : "";

    if (!email) {
      return NextResponse.json({ message: "Email requis." }, { status: 400 });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ message: "Adresse email invalide." }, { status: 400 });
    }

    await appFetch("/api/v1/newsletter", { methode: "POST", corps: { email } });

    return NextResponse.json({ message: "Inscription confirmée. Merci !" });
  } catch (error) {
    if (error instanceof ErreurApp) {
      // 404 = l'option newsletter est coupée pour ce cabinet : message neutre pour la visiteuse.
      const message = error.statut === 404 ? "L'inscription à la newsletter n'est pas disponible." : error.message;
      return NextResponse.json({ message }, { status: error.statut === 404 ? 400 : error.statut });
    }
    console.error("Erreur API subscribe :", error);
    return NextResponse.json({ message: "Erreur serveur" }, { status: 500 });
  }
}
