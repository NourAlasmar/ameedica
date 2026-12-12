<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** perm:users — يسمح للأدمن ولمن يملك الصلاحية في دوره (perm:a,b = أيٌّ منها) */
class EnsurePermission
{
    public function handle(Request $request, Closure $next, string ...$permissions): Response
    {
        $user = $request->user();
        abort_unless($user && $user->is_active && collect($permissions)->contains(fn ($p) => $user->hasPermission($p)), 403, __('لا تملك صلاحية الوصول'));

        return $next($request);
    }
}
