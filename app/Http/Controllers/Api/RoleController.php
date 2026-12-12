<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Role;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** الأدوار والصلاحيات (للأدمن فقط): أدوار مخصصة لفريق العمل وما يملكه كل دور من شاشات */
class RoleController extends Controller
{
    public function index()
    {
        return [
            'roles' => Role::withCount('users')->with('users:id,name,email,role_id,avatar_path')->orderBy('name')->get(),
            'permissions' => Role::PERMISSIONS,
        ];
    }

    private function data(Request $request, ?Role $role = null): array
    {
        return $request->validate([
            'name' => ['required', 'string', 'max:60', Rule::unique('roles', 'name')->ignore($role?->id)],
            'description' => ['nullable', 'string', 'max:255'],
            'permissions' => ['present', 'array'],
            'permissions.*' => [Rule::in(Role::PERMISSIONS)],
        ]);
    }

    public function store(Request $request)
    {
        return ['role' => Role::create($this->data($request))];
    }

    public function update(Request $request, Role $role)
    {
        $role->update($this->data($request, $role));

        return ['role' => $role];
    }

    public function destroy(Role $role)
    {
        abort_if($role->users()->exists(), 422, __('لا يمكن حذف دور له مستخدمون. انقلهم إلى دور آخر أولاً.'));
        $role->delete();

        return ['ok' => true];
    }
}
