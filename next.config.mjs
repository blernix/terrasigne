/** @type {import('next').NextConfig} */
const nextConfig = {
  // Dossier de sortie surchargeable : permet de builder à côté du dossier servi
  // (NEXT_DIST_DIR=.next-build) puis de basculer d'un `mv`, sans fenêtre où le
  // site sert un mélange d'ancien HTML et de nouveaux chunks.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // Les erreurs TypeScript et ESLint ne sont plus ignorées au build :
  // elles doivent bloquer, sinon on publie du code cassé (le projet est
  // propre : tsc --noEmit passe, eslint 0 erreur).
  //
  // ESLint ne tourne plus **pendant** le build : avec la configuration plate (`FlatCompat`) et
  // ESLint 9, Next 15.5 ne sait pas sérialiser le parseur dans le worker de build
  // (« Cannot serialize key "parse" in parser »), et le build échoue alors que le code est propre.
  // Le lint reste disponible et fait foi séparément : `npm run lint`.
  eslint: { ignoreDuringBuilds: true },
  // `cpus: 1` reste pour le build sur le VPS (machine partagée, peu de RAM).
  // En local, pour builder plus vite : NEXT_BUILD_CPUS=0 npm run build
  ...(process.env.NEXT_BUILD_CPUS === "0"
    ? {}
    : { experimental: { cpus: 1 } }),
};

export default nextConfig;
