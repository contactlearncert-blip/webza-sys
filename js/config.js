/* ===========================================================
   webZa-sys — Configuration de déploiement de la PWA
   Aucun secret ici : uniquement l'URL PUBLIQUE du backend (point
   d'accès du tunnel), qui n'a pas besoin d'être confidentielle —
   elle est de toute façon protégée par l'authentification côté serveur.

   À personnaliser à chaque déploiement (remplacer la valeur ci-dessous
   par l'URL réelle du tunnel, ex. https://webza-api.example.com).
   L'utilisateur final peut aussi la changer depuis l'écran de réglages
   de l'app : cette valeur ne sert que de pré-remplissage.
=========================================================== */
window.WEBZA_CONFIG = {
  API_BASE_URL: '',
};
