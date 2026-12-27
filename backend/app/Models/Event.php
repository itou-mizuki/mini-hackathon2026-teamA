<?php

namespace App\Models;

use Database\Factories\EventFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Event extends Model
{
    /** @use HasFactory<EventFactory> */
    use HasFactory;

    protected $fillable = ['title', 'date', 'start_time', 'end_time', 'task_id', 'kind', 'managed_slot'];

    protected $casts = ['managed_slot' => 'boolean'];
}
