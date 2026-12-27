<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class GoogleCalendar extends Model
{
    protected $primaryKey = 'user_id';

    public $incrementing = false;

    public $timestamps = false;

    protected $dateFormat = 'Y-m-d H:i:sP';

    protected $guarded = [];

    protected $hidden = ['access_token', 'refresh_token'];

    protected $casts = [
        'access_token' => 'encrypted',
        'refresh_token' => 'encrypted',
        'selected' => 'array',
        'token_expires_at' => 'immutable_datetime',
        'synced_at' => 'immutable_datetime',
        'attempted_at' => 'immutable_datetime',
        'coverage_from' => 'immutable_datetime',
        'coverage_to' => 'immutable_datetime',
    ];
}
