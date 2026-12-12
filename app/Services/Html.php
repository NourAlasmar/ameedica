<?php

namespace App\Services;

use HTMLPurifier;
use HTMLPurifier_Config;
use Illuminate\Support\Facades\File;

/** تنقية HTML القادم من محرّر النصوص المرئي: قائمة وسوم مسموحة فقط، بلا سكربتات أو أحداث. */
class Html
{
    public static function clean(?string $html): string
    {
        $cache = storage_path('framework/cache/purifier');
        File::ensureDirectoryExists($cache);

        $config = HTMLPurifier_Config::createDefault();
        $config->set('Cache.SerializerPath', $cache);
        $config->set('HTML.Allowed', 'p[dir],br,strong,b,em,i,u,s,h1[dir],h2[dir],h3[dir],ul[dir],ol[dir],li,blockquote[dir],pre,code,hr,'
            .'a[href|target|rel],img[src|alt|width|height],table,thead,tbody,tr,th[colspan|rowspan],td[colspan|rowspan],div[dir],span');
        $config->set('URI.AllowedSchemes', ['http' => true, 'https' => true, 'mailto' => true]);
        $config->set('Attr.AllowedFrameTargets', ['_blank']);
        $config->set('HTML.TargetNoopener', true);
        $config->set('AutoFormat.RemoveEmpty', false);

        return trim((new HTMLPurifier($config))->purify((string) $html));
    }
}
