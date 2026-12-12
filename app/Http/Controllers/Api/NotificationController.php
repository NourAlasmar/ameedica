<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\UserNotification;
use Illuminate\Http\Request;

class NotificationController extends Controller
{
    public function index(Request $request)
    {
        $mine = UserNotification::where('user_id', $request->user()->id);

        return [
            'unread' => (clone $mine)->whereNull('read_at')->count(),
            'notifications' => $mine->latest('id')->limit(30)->get(['id', 'type', 'data', 'link', 'read_at', 'created_at']),
        ];
    }

    public function read(Request $request, UserNotification $notification)
    {
        abort_unless($notification->user_id === $request->user()->id, 404);
        $notification->update(['read_at' => $notification->read_at ?? now()]);

        return ['ok' => true];
    }

    public function readAll(Request $request)
    {
        UserNotification::where('user_id', $request->user()->id)->whereNull('read_at')->update(['read_at' => now()]);

        return ['ok' => true];
    }
}
