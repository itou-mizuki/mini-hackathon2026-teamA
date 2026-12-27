<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Notification extends Model
{
    public const TYPE_TASK_REMINDER = 'task_reminder';

    protected $fillable = ['user_id', 'task_id', 'type', 'message'];

    protected function casts(): array
    {
        return ['read_at' => 'datetime'];
    }
}
