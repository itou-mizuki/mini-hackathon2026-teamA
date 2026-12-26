#!/bin/sh
# 開発用の起動処理。何度実行しても同じ結果になる
set -eu

[ -f .env ] || cp .env.example .env
composer install --no-interaction --prefer-dist
grep -q '^APP_KEY=base64:' .env || php artisan key:generate --force
php artisan migrate --force

exec php artisan serve --host=0.0.0.0 --port=8000
