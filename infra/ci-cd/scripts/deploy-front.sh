#!/bin/sh
# Publica as telas (frontend/dist, gerado pelo job frontend) no bucket do site e invalida o CloudFront.
#
# Uso:       deploy-front.sh   (na raiz do repositório)
# Variáveis: SITE_BUCKET, CF_DISTRIBUTION; credenciais da AWS (no CI, via OIDC).
# Precisa:   aws-cli.
set -eu

: "${SITE_BUCKET:?variável SITE_BUCKET não definida}"
: "${CF_DISTRIBUTION:?variável CF_DISTRIBUTION não definida}"
DIST=frontend/dist

test -f "$DIST/index.html" || { echo "ERRO: $DIST/index.html não existe (o job frontend rodou?)"; exit 1; }

# Primeiro os assets (nomes com hash, cache de 1 ano), depois o resto (index.html sem cache): o
# index.html novo nunca aponta para um arquivo que ainda não chegou. Os assets antigos ficam no
# bucket, para quem ainda está com a página antiga aberta.
echo "==> 1/3 Assets"
aws s3 sync "$DIST/assets" "s3://$SITE_BUCKET/assets" --only-show-errors \
  --cache-control "public, max-age=31536000, immutable"

echo "==> 2/3 index.html e demais arquivos"
aws s3 sync "$DIST" "s3://$SITE_BUCKET" --only-show-errors --exclude "assets/*" --delete \
  --cache-control "no-cache"

echo "==> 3/3 Invalidação do CloudFront"
aws cloudfront create-invalidation --distribution-id "$CF_DISTRIBUTION" --paths "/*" \
  --query 'Invalidation.[Id,Status]' --output text

echo "Telas publicadas."
