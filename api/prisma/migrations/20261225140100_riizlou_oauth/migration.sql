INSERT INTO "clients" ("id", "name", "about", "redirects", "scopes")
VALUES (
  'riizlou', 'Riizlou', 'Connexion au compte Riizlou.',
  ARRAY['https://riizlou.com/api/auth/oauth/zendaya/callback', 'https://riizlou.com/api/auth/oauth/zendaya/link/callback'],
  ARRAY['openid', 'profile', 'email']
) ON CONFLICT ("id") DO NOTHING;
