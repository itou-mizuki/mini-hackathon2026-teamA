<?php

namespace Database\Seeders;

use App\Enums\CommunityRole;
use App\Models\Community;
use App\Models\Task;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use RuntimeException;

/** 開発用のサンプルデータ。何度実行しても重複しない */
class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        // パスワードが公開されているため、手元の環境以外には登録しない
        if (! app()->environment(['local', 'testing'])) {
            throw new RuntimeException('開発用データのため、ローカル環境以外では実行できません。');
        }

        if (User::where('email', 'demo@example.com')->exists()) {
            $this->command?->info('サンプルデータは登録済みです。');

            return;
        }

        DB::transaction(function () {
            $demo = User::create(['name' => 'デモ太郎', 'email' => 'demo@example.com', 'password' => 'password']);
            $member = User::create(['name' => 'サンプル花子', 'email' => 'member@example.com', 'password' => 'password']);

            $community = Community::create(['name' => '開発チーム', 'description' => 'ハッカソンの開発チーム']);
            $community->users()->attach($demo, ['role' => CommunityRole::Owner->value]);
            $community->users()->attach($member, ['role' => CommunityRole::Member->value]);

            $note = $demo->notes()->create([
                'title' => '発表の準備',
                'body' => "構成を決める\nスライドを作る\n発表の練習をする",
            ]);
            $demo->notes()->create(['title' => null, 'body' => '部屋の片付けもしたい']);

            $today = today();
            $slides = $demo->tasks()->create([
                'title' => 'スライドを作る', 'description' => '10枚以内', 'note_id' => $note->id,
                'due_at' => $today->copy()->addDay()->setTime(18, 0), 'estimated_minutes' => 120,
                'urgency' => 5, 'importance' => 5, 'remind_at' => $today->copy()->addDay()->setTime(9, 0),
            ]);
            $demo->tasks()->create([
                'title' => '発表の練習をする', 'note_id' => $note->id,
                'due_at' => $today->copy()->addDays(2)->setTime(12, 0), 'estimated_minutes' => 30,
                'urgency' => 3, 'importance' => 4,
            ]);
            $demo->tasks()->create(['title' => '部屋の片付け', 'urgency' => 1, 'importance' => 2]);

            $done = new Task(['title' => '構成を決める', 'note_id' => $note->id, 'urgency' => 4, 'importance' => 4]);
            $done->user()->associate($demo);
            $done->setCompleted(true);
            $done->save();

            $member->tasks()->create([
                'title' => 'READMEを更新する', 'community_id' => $community->id,
                'due_at' => $today->copy()->addDays(3)->setTime(20, 0), 'urgency' => 2, 'importance' => 3,
            ]);

            $demo->events()->create([
                'title' => 'チームミーティング', 'date' => $today->toDateString(),
                'start_time' => '10:00', 'end_time' => '11:00',
            ]);
            $demo->events()->create([
                'title' => 'スライド作成', 'date' => $today->copy()->addDay()->toDateString(),
                'start_time' => '13:00', 'end_time' => '15:00', 'task_id' => $slides->id,
            ]);
        });
    }
}
