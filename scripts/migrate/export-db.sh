#!/usr/bin/env bash
# Export the WordPress cache tables from the local Supabase Postgres (read-only) into .tmp/ (gitignored),
# plus the real WP permalinks from the public WP REST API. Input for migrate-wordpress.mjs.
#
# Env: DB_CONTAINER (default supabase_db_curosee). Never commit the export.
set -euo pipefail
cd "$(dirname "$0")/../.."
OUT=.tmp
CONTAINER="${DB_CONTAINER:-supabase_db_curosee}"
mkdir -p "$OUT"

psql_json() {
  docker exec "$CONTAINER" psql -U postgres -At -v ON_ERROR_STOP=1 -c "$1"
}

psql_json "select coalesce(json_agg(t order by wp_id, language), '[]') from (
  select wp_id, slug, language, title, excerpt, content, featured_image, author_name, categories, tags,
         published_at, updated_at, is_source, source_language, content_hash
  from public.articles_cache) t" > "$OUT/articles.json"

psql_json "select coalesce(json_agg(t order by wp_id, language), '[]') from (
  select wp_id, slug, language, title, excerpt, content, seo_description, published_at, updated_at
  from public.pages_cache) t" > "$OUT/pages.json"

curl -fsS -A "curosee-content-migration/1.0" \
  "https://cms.curosee.com/wp-json/wp/v2/posts?per_page=100&_fields=id,slug,link,categories" \
  -o "$OUT/wp-posts.json" || echo "warning: WP REST unavailable; redirects will lack WP permalinks" >&2

node -e 'for (const f of ["articles","pages"]) console.log(f, require(process.argv[1]+"/"+f+".json").length, "rows")' "$PWD/$OUT"
