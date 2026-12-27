<?php

namespace App\Http\Controllers\Api;

use App\Models\GoogleCalendar;
use App\Services\GoogleCalendarSync;
use App\Services\Scheduling;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Throwable;

class GoogleCalendarController
{
    public static function state(?GoogleCalendar $connection): array
    {
        $status = $connection?->sync_state ?? 'disconnected';
        if ($status === 'syncing' && $connection->attempted_at?->lt(now()->subMinutes(10))) {
            $status = 'failed';
        }

        return [
            'configured' => GoogleCalendarSync::configured(),
            'status' => $status,
            'selected' => array_column($connection?->selected ?? [], 'id'),
            'synced_at' => $connection?->synced_at?->toIso8601String(),
            'coverage_from' => $connection?->coverage_from?->toIso8601String(),
            'coverage_to' => $connection?->coverage_to?->toIso8601String(),
            'stale' => (bool) ($connection?->selected && ($status !== 'connected' || ! $connection->synced_at?->gt(now()->subMinutes(15)))),
        ];
    }

    public function show(Request $request): JsonResponse
    {
        return response()->json(['data' => self::state(GoogleCalendar::find($request->user()->id))]);
    }

    public function start(Request $request): JsonResponse
    {
        abort_unless(GoogleCalendarSync::configured(), 409, 'サーバーに Google OAuth 設定が必要です。');
        $nonce = bin2hex(random_bytes(32));
        $proof = bin2hex(random_bytes(32));
        $verifier = bin2hex(random_bytes(40));
        Cache::put('google-oauth:'.$nonce, ['user' => $request->user()->id, 'proof' => hash('sha256', $proof), 'verifier' => $verifier], 600);
        $url = 'https://accounts.google.com/o/oauth2/v2/auth?'.http_build_query([
            'client_id' => config('google_calendar.client_id'), 'redirect_uri' => config('google_calendar.redirect_uri'),
            'response_type' => 'code', 'scope' => implode(' ', GoogleCalendarSync::SCOPES),
            'state' => $nonce, 'access_type' => 'offline', 'prompt' => 'consent',
            'code_challenge' => rtrim(strtr(base64_encode(hash('sha256', $verifier, true)), '+/', '-_'), '='),
            'code_challenge_method' => 'S256',
        ], '', '&', PHP_QUERY_RFC3986);

        return response()->json(['data' => ['url' => $url, 'nonce' => $nonce, 'proof' => $proof]]);
    }

    public function callback(Request $request, GoogleCalendarSync $google): RedirectResponse
    {
        $nonce = $request->query('state');
        $code = $request->query('code');
        if (! is_string($nonce) || ! preg_match('/^[a-f0-9]{64}$/D', $nonce)) {
            throw new AuthenticationException;
        }
        $result = 'error';
        $state = Cache::lock('google-oauth-lock:'.$nonce, 10)->get(fn () => Cache::pull('google-oauth:'.$nonce));
        if ($state && is_string($code) && $code !== '' && strlen($code) <= 2048 && ! $request->query('error')) {
            try {
                $token = $google->exchange($code, $state['verifier']);
                Cache::put('google-pending:'.$nonce, [
                    'user' => $state['user'], 'proof' => $state['proof'],
                    'token' => Crypt::encryptString(json_encode($token, JSON_THROW_ON_ERROR)),
                ], 600);
                $result = 'ready';
            } catch (Throwable) {
                // Provider response can contain credentials. Return a generic error only.
            }
        }

        return redirect()->away(rtrim(config('google_calendar.frontend'), '/').'/?'.http_build_query([
            'google_calendar' => $result, 'nonce' => $result === 'ready' ? $nonce : null,
        ]))->header('Referrer-Policy', 'no-referrer')->header('Cache-Control', 'no-store');
    }

    public function confirm(Request $request, GoogleCalendarSync $google): JsonResponse
    {
        $input = $request->validate([
            'nonce' => ['required', 'regex:/^[a-f0-9]{64}$/D'], 'proof' => ['required', 'regex:/^[a-f0-9]{64}$/D'],
        ]);
        $user = $request->user();

        return $this->locked($user->id, function () use ($user, $input, $google) {
            $key = 'google-pending:'.$input['nonce'];
            $pending = Cache::get($key);
            abort_unless($pending && $pending['user'] === $user->id && hash_equals($pending['proof'], hash('sha256', $input['proof'])), 409, '連携を開始した画面からやり直してください。');
            $token = json_decode(Crypt::decryptString($pending['token']), true, flags: JSON_THROW_ON_ERROR);
            $connection = DB::transaction(function () use ($user, $token) {
                Scheduling::lock($user);
                GoogleCalendar::whereKey($user->id)->delete();

                return GoogleCalendar::create(['user_id' => $user->id, 'access_token' => $token['access_token'],
                    'refresh_token' => $token['refresh_token'] ?? null,
                    'token_expires_at' => now()->addSeconds((int) $token['expires_in']), 'selected' => []]);
            });
            Cache::forget($key);
            try {
                $primary = collect($google->calendars($connection))->firstWhere('primary', true);
                $connection->update(['selected' => $primary ? [$primary] : []]);
                $google->sync($user, $connection, true);
            } catch (Throwable) {
                $connection->update(['sync_state' => 'failed']);
            }

            return response()->json(['data' => self::state($connection)]);
        });
    }

    public function calendars(Request $request, GoogleCalendarSync $google): JsonResponse
    {
        return $this->locked($request->user()->id, function () use ($request, $google) {
            $connection = GoogleCalendar::findOrFail($request->user()->id);

            return response()->json(['data' => $this->available($connection, $google)]);
        });
    }

    public function select(Request $request, GoogleCalendarSync $google): JsonResponse
    {
        $ids = $request->validate(['calendar_ids' => ['present', 'array', 'max:8'],
            'calendar_ids.*' => ['string', 'max:1024', 'distinct']])['calendar_ids'];
        $user = $request->user();

        return $this->locked($user->id, function () use ($user, $ids, $google) {
            $connection = GoogleCalendar::findOrFail($user->id);
            $selected = array_values(array_filter($this->available($connection, $google), fn ($cal) => in_array($cal['id'], $ids, true)));
            abort_unless(count($selected) === count($ids), 409, '選択したカレンダーへのアクセスを確認できません。');
            DB::transaction(function () use ($connection, $user, $selected, $ids) {
                Scheduling::lock($user);
                DB::table('google_calendar_events')->where('user_id', $user->id)->whereNotIn('calendar_id', $ids)->delete();
                $connection->update(['selected' => $selected, 'synced_at' => null, 'attempted_at' => null]);
            });
            $google->sync($user, $connection, true);

            return response()->json(['data' => self::state($connection)]);
        });
    }

    public function sync(Request $request, GoogleCalendarSync $google): JsonResponse
    {
        $user = $request->user();

        return $this->locked($user->id, function () use ($user, $request, $google) {
            $connection = GoogleCalendar::findOrFail($user->id);
            if ($connection->sync_state !== 'expired') {
                $google->sync($user, $connection, $request->boolean('force'));
            }

            return response()->json(['data' => self::state($connection)]);
        });
    }

    public function disconnect(Request $request, GoogleCalendarSync $google): Response
    {
        $user = $request->user();

        return $this->locked($user->id, function () use ($user, $google) {
            $connection = GoogleCalendar::find($user->id);
            if ($connection) {
                DB::transaction(function () use ($user, $connection) {
                    Scheduling::lock($user);
                    $connection->delete();
                });
                try {
                    $google->revoke($connection);
                } catch (Throwable) {
                    // Local credentials and imported records have already been deleted.
                }
            }

            return response()->noContent();
        });
    }

    private function available(GoogleCalendar $connection, GoogleCalendarSync $google): array
    {
        try {
            return $google->calendars($connection);
        } catch (Throwable $error) {
            $connection->update(['sync_state' => $error->getMessage() === 'expired' ? 'expired' : 'failed']);
            abort(409, 'Google カレンダーの一覧を取得できません。接続状態を確認してください。');
        }
    }

    private function locked(int $id, callable $action): mixed
    {
        $result = Cache::lock('google-calendar:'.$id, 600)->get($action);
        abort_if($result === false, 409, 'Google カレンダーを更新中です。');

        return $result;
    }
}
