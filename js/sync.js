/* ===========================================================
   webZa-sys — Gestionnaire de synchronisation avec le serveur PC
   Portage fidèle de SyncManager.kt (mêmes endpoints /api/health, /api/sync)
=========================================================== */

const SyncManager = {
  // Pas d'IP LAN codée en dur : en architecture tunnel/Vercel, l'app est
  // installée sur des téléphones hors du réseau de l'entrepôt, pour qui
  // "192.168.x.x" ne veut rien dire. L'URL du backend (le point d'accès
  // public du tunnel, ex. https://webza-api.example.com) doit être
  // configurée une fois via l'écran de réglages (voir setServerUrl) ;
  // window.WEBZA_CONFIG.API_BASE_URL permet de pré-remplir cette valeur
  // au déploiement sans la coder en dur dans le dépôt (voir js/config.js).
  DEFAULT_URL: (window.WEBZA_CONFIG && window.WEBZA_CONFIG.API_BASE_URL) || '',

  getServerUrl() {
    return localStorage.getItem('wms_server_url') || this.DEFAULT_URL;
  },

  setServerUrl(url) {
    let cleanUrl = url.trim();
    if (!cleanUrl.startsWith('http://') && !cleanUrl.startsWith('https://')) {
      // https par défaut : l'adresse saisie en production est celle du
      // tunnel (toujours HTTPS). http:// reste possible si explicitement
      // tapé, pour les tests sur le réseau local de l'entrepôt.
      cleanUrl = 'https://' + cleanUrl;
    }
    cleanUrl = cleanUrl.replace(/\/+$/, '');
    localStorage.setItem('wms_server_url', cleanUrl);
  },

  async _fetchWithTimeout(url, options, timeoutMs) {
    const controller = new AbortController();
    const id = setTimeout(() => controller.abort(), timeoutMs);
    try {
      // credentials: 'include' : indispensable pour que le cookie de
      // session signé (voir backend/webza_backend/auth.py) parte avec
      // chaque requête, y compris cross-site (PWA sur Vercel, API derrière
      // le tunnel) — sans ça, toutes les routes protégées répondraient 401.
      const res = await fetch(url, { ...options, credentials: 'include', signal: controller.signal });
      return res;
    } finally {
      clearTimeout(id);
    }
  },

  async testConnection(customUrl) {
    const targetUrl = (customUrl || this.getServerUrl()).replace(/\/+$/, '');
    try {
      const res = await this._fetchWithTimeout(`${targetUrl}/api/health`, { method: 'GET' }, 3000);
      if (res.ok) {
        const json = await res.json();
        const serverName = json.server || 'Serveur WMS';
        const ip = json.ip || '';
        return { success: true, message: `Connecté avec succès à ${serverName} (${ip})` };
      }
      return { success: false, message: `Serveur a répondu avec code ${res.status}` };
    } catch (e) {
      return { success: false, message: `Impossible de joindre le serveur PC (${e.message || 'Délai dépassé'})` };
    }
  },

  async sendOperations(operations, customUrl) {
    if (!operations || operations.length === 0) {
      return { success: true, syncedCount: 0, message: 'Aucune opération à synchroniser' };
    }
    const targetUrl = (customUrl || this.getServerUrl()).replace(/\/+$/, '');
    try {
      const payload = {
        operations: operations.map((op) => ({
          id: op.id,
          serverUuid: op.serverUuid,
          type: op.type,
          reference: op.reference,
          quantity: op.quantity,
          location: op.location,
          truckType: op.truckType ?? null,
          grade: op.grade ?? null,
          operatorId: op.operatorId,
          operatorName: op.operatorName,
          timestamp: op.timestamp,
          notes: op.notes ?? null,
        })),
      };
      const res = await this._fetchWithTimeout(
        `${targetUrl}/api/sync`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
          body: JSON.stringify(payload),
        },
        5000
      );
      if (res.ok) {
        const json = await res.json();
        const count = json.synced_count ?? operations.length;
        return { success: true, syncedCount: count, message: `${count} opération(s) synchronisée(s) vers le PC` };
      }
      if (res.status === 401) {
        // Session expirée ou jamais ouverte : les opérations restent en
        // attente localement (PENDING), rien n'est perdu — voir Test 8/9.
        return { success: false, requiresLogin: true, message: 'Session expirée, reconnexion nécessaire' };
      }
      return { success: false, message: `Erreur serveur ${res.status}` };
    } catch (e) {
      return { success: false, message: `Échec de synchronisation : ${e.message || 'Connexion impossible'}` };
    }
  },

  // --- Authentification (session par cookie signé — voir backend/webza_backend/auth.py) ---

  async login(pin, customUrl) {
    const targetUrl = (customUrl || this.getServerUrl()).replace(/\/+$/, '');
    try {
      const res = await this._fetchWithTimeout(
        `${targetUrl}/api/operators/login`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
          body: JSON.stringify({ code: pin }),
        },
        5000
      );
      if (res.ok) {
        const operator = await res.json();
        return { success: true, operator };
      }
      if (res.status === 401) {
        return { success: false, message: 'Code PIN incorrect' };
      }
      return { success: false, message: `Erreur serveur ${res.status}` };
    } catch (e) {
      return { success: false, message: `Impossible de joindre le serveur (${e.message || 'délai dépassé'})` };
    }
  },

  async logout(customUrl) {
    const targetUrl = (customUrl || this.getServerUrl()).replace(/\/+$/, '');
    try {
      await this._fetchWithTimeout(`${targetUrl}/api/operators/logout`, { method: 'POST' }, 3000);
    } catch (e) {
      // Best-effort : même si l'appel échoue (hors-ligne), rien de grave —
      // le cookie expirera de lui-même après WEBZA_SESSION_MAX_AGE.
    }
  },

  async isLoggedIn(customUrl) {
    const targetUrl = (customUrl || this.getServerUrl()).replace(/\/+$/, '');
    try {
      const res = await this._fetchWithTimeout(`${targetUrl}/api/operators/me`, { method: 'GET' }, 3000);
      return res.ok;
    } catch (e) {
      return false;
    }
  },
};
