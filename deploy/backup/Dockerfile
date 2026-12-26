# Sauvegarde de nuit : la même version de PostgreSQL que la base, plus de quoi chiffrer et envoyer.
FROM postgres:18-alpine
RUN apk add --no-cache age rclone
COPY --chmod=755 backup.sh /usr/local/bin/sauvegarde
USER postgres
ENTRYPOINT ["/usr/local/bin/sauvegarde"]
HEALTHCHECK --interval=30s --timeout=5s \
  CMD test -n "$(find /tmp/derniere -mmin -1560 2>/dev/null)"
