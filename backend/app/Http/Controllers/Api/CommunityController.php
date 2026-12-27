<?php

namespace App\Http\Controllers\Api;

use App\Enums\CommunityRole;
use App\Http\Controllers\Controller;
use App\Http\Resources\CommunityResource;
use App\Models\Community;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class CommunityController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $communities = $request->user()->communities()->withCount('users')->orderBy('communities.id')->get();

        return response()->json(['data' => CommunityResource::collection($communities)]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $this->validated($request, 'required');
        $community = DB::transaction(function () use ($request, $data) {
            $community = Community::create($data);
            $community->users()->attach($request->user(), ['role' => CommunityRole::Owner->value]);

            return $community;
        });

        return $this->respond($request, $community, 201);
    }

    public function show(Request $request, Community $community): JsonResponse
    {
        return $this->respond($request, $community, withMembers: true);
    }

    public function update(Request $request, Community $community): JsonResponse
    {
        $this->authorizeOwner($request, $community);
        $community->update($this->validated($request, 'sometimes'));

        return $this->respond($request, $community);
    }

    public function destroy(Request $request, Community $community): Response
    {
        $this->authorizeOwner($request, $community);
        $community->delete();

        return response()->noContent();
    }

    public function join(Request $request): JsonResponse
    {
        $code = $request->validate(['invite_code' => ['required', 'string', 'max:20']])['invite_code'];
        $community = Community::where('invite_code', Str::upper($code))->first()
            ?? throw ValidationException::withMessages(['invite_code' => '招待コードが正しくありません。']);

        // 同時に2回送られても、重複せず片方が409になる
        $joined = DB::table('community_user')->insertOrIgnore([
            'community_id' => $community->id,
            'user_id' => $request->user()->id,
            'role' => CommunityRole::Member->value,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        abort_if($joined === 0, 409, 'すでに参加しています。');

        return $this->respond($request, $community);
    }

    public function removeMember(Request $request, Community $community, int $user): Response
    {
        $isSelf = $user === $request->user()->id;
        if (! $isSelf) {
            $this->authorizeOwner($request, $community);
        }
        $member = $community->users()->whereKey($user)->firstOrFail();
        abort_if($member->pivot->role === CommunityRole::Owner->value, 409, 'オーナーは退会できません。');
        $community->users()->detach($user);

        return response()->noContent();
    }

    private function authorizeOwner(Request $request, Community $community): void
    {
        abort_unless($community->roleOf($request->user()) === CommunityRole::Owner, 403);
    }

    private function validated(Request $request, string $presence): array
    {
        return $request->validate([
            'name' => [$presence, 'required', 'string', 'max:50'],
            'description' => ['nullable', 'string', 'max:500'],
            'color' => ['sometimes', 'nullable', 'string', 'regex:/^#[0-9a-fA-F]{6}$/'],
        ]);
    }

    private function respond(Request $request, Community $community, int $status = 200, bool $withMembers = false): JsonResponse
    {
        $query = $request->user()->communities()->withCount('users');
        if ($withMembers) {
            $query->with(['users' => fn ($q) => $q->orderBy('community_user.id')]);
        }

        return response()->json(['data' => new CommunityResource($query->findOrFail($community->id))], $status);
    }
}
