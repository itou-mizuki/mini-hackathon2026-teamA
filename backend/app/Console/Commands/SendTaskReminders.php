<?php

namespace App\Console\Commands;

use App\Models\Notification;
use App\Models\Task;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class SendTaskReminders extends Command
{
    protected $signature = 'reminders:send';

    protected $description = '通知時刻を過ぎたタスクのアプリ内通知を作成する';

    public function handle(): int
    {
        $count = 0;

        Task::query()
            ->whereNotNull('remind_at')
            ->where('remind_at', '<=', now())
            ->whereNull('reminded_at')
            ->whereNull('completed_at')
            // 退会などで作成者から見えなくなったタスクは通知しない
            ->where(fn ($q) => $q->whereNull('community_id')->orWhereExists(fn ($sub) => $sub
                ->from('community_user')
                ->whereColumn('community_user.community_id', 'tasks.community_id')
                ->whereColumn('community_user.user_id', 'tasks.user_id')))
            ->chunkById(200, function ($tasks) use (&$count) {
                foreach ($tasks as $task) {
                    $count += (int) DB::transaction(fn () => $this->remind($task));
                }
            });

        $this->info("{$count}件の通知を作成しました。");

        return self::SUCCESS;
    }

    private function remind(Task $task): bool
    {
        // 同時に実行されても、先に更新した側だけが通知を作る
        $claimed = DB::table('tasks')->where('id', $task->id)
            ->whereNull('reminded_at')->whereNull('completed_at')
            ->update(['reminded_at' => now()]);
        if ($claimed === 0) {
            return false;
        }

        Notification::create([
            'user_id' => $task->user_id,
            'task_id' => $task->id,
            'type' => Notification::TYPE_TASK_REMINDER,
            'message' => '「'.Str::limit($task->title, 180).'」の時間です',
        ]);

        return true;
    }
}
