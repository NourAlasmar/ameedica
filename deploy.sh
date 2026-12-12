#!/usr/bin/env bash
# تحديث الموقع على السيرفر (ameedica.com) بالكود الحالي.
# يرفع الكود والواجهة المبنية فقط — لا يلمس قاعدة البيانات الحية ولا الملفات المرفوعة (storage) ولا .env.
# الاستخدام: ./deploy.sh
set -euo pipefail

SERVER="root@72.60.95.121"
APP="/var/www/ameedica"
cd "$(dirname "$0")"

echo "→ بناء الواجهة"
npx vite build >/dev/null

echo "→ رفع الكود"
rsync -rltz --delete --no-owner --no-group --no-perms \
  --exclude '.git' --exclude '.claude' --exclude '.env' --exclude 'node_modules' --exclude 'vendor' \
  --exclude 'database/*.sqlite' --exclude 'database/*.sqlite-*' \
  --exclude 'storage/' --exclude 'bootstrap/cache/*' --exclude 'public/hot' \
  ./ "$SERVER:$APP/"

echo "→ تثبيت المكتبات والترحيلات والتخزين المؤقت"
# لا نستخدم optimize:clear: حذف الملفات المؤقتة قبل إعادة بنائها يترك لحظة تفشل فيها الطلبات،
# ويمسح أيضاً قفل دور الفيديو وعدّادات الحماية من التخمين. أوامر cache تستبدل ملفاتها مباشرة.
ssh "$SERVER" "cd $APP && export COMPOSER_ALLOW_SUPERUSER=1 \
  && composer install --no-dev --optimize-autoloader --no-interaction --no-progress -q \
  && chown -R www-data:www-data $APP \
  && sudo -u www-data php artisan migrate --force \
  && sudo -u www-data php artisan config:cache >/dev/null \
  && sudo -u www-data php artisan route:cache >/dev/null \
  && sudo -u www-data php artisan view:cache >/dev/null \
  && systemctl reload php8.4-fpm"

echo "✓ تم التحديث: https://ameedica.com"
