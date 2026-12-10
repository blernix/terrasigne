"use client";

import { Swiper, SwiperSlide } from "swiper/react";
import { Autoplay } from "swiper/modules";
import "swiper/css";
import "swiper/css/autoplay";

interface CarrouselImage {
  id: number;
  images?: {
    /** URL absolue fournie par l'application KIKDEV (nouvelle source). */
    url?: string | null;
    filename_disk?: string;
    title?: string;
  };
}

export default function CarrouselSection({ images }: { images: CarrouselImage[] }) {
  const imageArray = Array.isArray(images) ? images : [];
  
  // Sans photo, on affiche l'image par défaut plutôt qu'un texte au milieu de la page d'accueil :
  // le praticien voit son site tel qu'il sera, et rien ne trahit qu'une liste est vide.
  if (imageArray.length === 0) {
    return (
      <section className="relative w-full h-full overflow-hidden">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/hero_service.jpg"
          alt=""
          className="w-full h-full object-cover"
        />
      </section>
    );
  }

  return (
    <section className="relative w-full h-full overflow-hidden">
      <Swiper
        modules={[Autoplay]}
        slidesPerView={1}
        loop={true}
        speed={1200}
        autoplay={{
          delay: 3000,
          disableOnInteraction: false,
          pauseOnMouseEnter: false,
        }}
        className="w-full h-full"
      >
        {imageArray.map((image, idx) => {
          // L'app rend une URL absolue ; l'ancienne forme Directus reste lue pour ne pas casser
          // une image qui traînerait encore avec un simple nom de fichier.
          const url =
            image.images?.url ||
            (image.images?.filename_disk
              ? `${process.env.NEXT_PUBLIC_DIRECTUS_STORAGE}/uploads/${image.images.filename_disk}`
              : "/images/default-cover.jpg");
          return (
            <SwiperSlide key={image.id} className="w-full h-full relative">
               <div className="w-full h-full overflow-hidden">
              <img
                src={url}
                alt={image.images?.title || `Image ${idx + 1}`}
                className="w-full h-full object-cover animate-zoomSlow"
                loading={idx === 0 ? "eager" : "lazy"}
                fetchPriority={idx === 0 ? "high" : "auto"}
              />
              </div>
            </SwiperSlide>
          );
        })}
      </Swiper>
    </section>
  );
}