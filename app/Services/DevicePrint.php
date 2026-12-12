<?php

namespace App\Services;

use Illuminate\Http\Request;

/**
 * بصمة الجهاز: صفات ثابتة للعتاد والنظام (الشاشة، المعالج، كرت الشاشة، المنطقة الزمنية…) تجمعها الواجهة
 * في كوكي ameedica_fp. لا تعتمد على عنوان IP أبداً، فتغيير شبكة الإنترنت لا يجعل الجهاز «جهازاً آخر».
 * تُستعمل للتعرّف على جهاز الطالب المسجَّل إن ضاع كوكي الجهاز (مسح بيانات المتصفح، متصفح آخر على الجهاز نفسه…).
 */
class DevicePrint
{
    public const COOKIE = 'ameedica_fp';

    /** وزن كل صفة في المقارنة: الأثبت والأكثر تمييزاً للجهاز وزنه أعلى */
    private const WEIGHTS = [
        'g' => 4,   // كرت الشاشة (WebGL renderer)
        'k' => 4,   // طراز الهاتف (Android client hints)
        's' => 3,   // أبعاد الشاشة
        'c' => 1.5, // أنوية المعالج
        'p' => 1.5, // نقاط اللمس
        'm' => 1,   // الذاكرة
        'r' => 1,   // كثافة البكسل
        't' => 1,   // المنطقة الزمنية
        'o' => 1,   // المنصة
        'v' => 1,   // رسم Canvas (يختلف قليلاً بين المتصفحات)
        'd' => 0.5, // عمق الألوان
        'l' => 0.5, // اللغة
    ];

    private const THRESHOLD = 0.72;

    private const MIN_EVIDENCE = 6;

    /** يقرأ البصمة من الكوكي وينظّفها، ويضيف النظام ونوع الجهاز من User-Agent */
    public static function from(Request $request, string $type): array
    {
        $data = self::raw($request);
        $print = ['os' => self::os($request), 'type' => $type];
        foreach (self::WEIGHTS as $key => $_) {
            $v = $data[$key] ?? null;
            if (is_int($v) || is_float($v)) {
                $print[$key] = round((float) $v, 2);
            } elseif (is_string($v) && $v !== '') {
                $print[$key] = mb_substr($v, 0, 120);
            }
        }
        if (isset($print['g'])) {
            $print['g'] = self::gpu($print['g']);
            if ($print['g'] === null) {
                unset($print['g']);
            }
        }

        return $print;
    }

    /** محتوى الكوكي كما أرسلته الواجهة (مصفوفة فارغة إن لم يوجد) */
    public static function raw(Request $request): array
    {
        $raw = (string) $request->cookie(self::COOKIE);
        $data = $raw !== '' && strlen($raw) < 4096 ? json_decode(base64_decode(strtr($raw, '-_', '+/')) ?: '', true) : null;

        return is_array($data) ? $data : [];
    }

    /** هل البصمة فيها ما يكفي للمقارنة (أكثر من النظام ونوع الجهاز)؟ */
    public static function useful(array $print): bool
    {
        return count(array_intersect_key($print, self::WEIGHTS)) >= 4;
    }

    private static function os(Request $request): string
    {
        $ua = (string) $request->userAgent();

        return match (true) {
            (bool) preg_match('/iPhone|iPad|iPod/', $ua) => 'ios',
            stripos($ua, 'Android') !== false => 'android',
            stripos($ua, 'CrOS') !== false => 'chromeos',
            stripos($ua, 'Windows') !== false => 'windows',
            stripos($ua, 'Macintosh') !== false => 'mac', // iPadOS يظهر هنا أيضاً؛ نوع الجهاز (tablet) يميّزه
            stripos($ua, 'Linux') !== false => 'linux',
            default => 'other',
        };
    }

    /** يوحّد اسم كرت الشاشة بين المتصفحات: «ANGLE (Apple, ANGLE Metal Renderer: Apple M2, …)» ← «apple m2» */
    public static function gpu(string $g): ?string
    {
        $g = strtolower($g);
        $g = preg_replace('/\bangle\b|unspecified version|\bmetal\b|renderer|\binc\b|corporation|\bllc\b|direct3d\S*|d3d\d+|vs_\d_\d|ps_\d_\d|opengl( engine| es)?|\(0x[0-9a-f]+\)|\bgpu\b|\(tm\)|\(r\)|graphics|series|\bdirectx\b|vulkan[\d. ]*/', ' ', $g);
        $words = array_values(array_unique(array_filter(preg_split('/[^a-z0-9]+/', $g), fn ($w) => strlen($w) > 1 || ctype_digit($w))));
        // أسماء عامة لا تميّز جهازاً (Safari يخفي الاسم الحقيقي)
        if (! $words || $words === ['apple'] || in_array('swiftshader', $words, true) || in_array('llvmpipe', $words, true)) {
            return null;
        }

        return implode(' ', $words);
    }

    /** نسبة التطابق بين بصمتين (0..1)، أو 0 عند تعارض حاسم */
    public static function score(array $a, array $b): float
    {
        if (($a['os'] ?? null) !== ($b['os'] ?? null) || ($a['type'] ?? null) !== ($b['type'] ?? null)) {
            return 0;
        }
        if (isset($a['k'], $b['k']) && $a['k'] !== $b['k']) {
            return 0; // طراز هاتف مختلف
        }
        if (isset($a['g'], $b['g']) && self::overlap($a['g'], $b['g']) < 0.3) {
            return 0; // كرت شاشة مختلف كلياً
        }
        $total = $hit = 0;
        foreach (self::WEIGHTS as $key => $w) {
            if (! isset($a[$key], $b[$key])) {
                continue;
            }
            $total += $w;
            $same = $key === 'g' ? self::overlap($a[$key], $b[$key]) >= 0.6 : $a[$key] == $b[$key];
            $hit += $same ? $w : 0;
        }

        return $total >= self::MIN_EVIDENCE ? $hit / $total : 0;
    }

    public static function matches(array $a, array $b): bool
    {
        return self::score($a, $b) >= self::THRESHOLD;
    }

    /** تعارض لا يحدث على الجهاز نفسه أبداً (نظام أو نوع جهاز مختلف): كوكي منسوخ إلى جهاز آخر */
    public static function conflicts(array $a, array $b): bool
    {
        return ($a['os'] ?? null) !== ($b['os'] ?? null) || ($a['type'] ?? null) !== ($b['type'] ?? null)
            || (isset($a['k'], $b['k']) && $a['k'] !== $b['k']);
    }

    private static function overlap(string $a, string $b): float
    {
        $x = explode(' ', $a);
        $y = explode(' ', $b);

        return count(array_intersect($x, $y)) / max(1, count(array_unique([...$x, ...$y])));
    }
}
