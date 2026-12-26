<?php

use Illuminate\Support\Facades\Schedule;

Schedule::command('reminders:send')->everyMinute()->withoutOverlapping(5);
Schedule::command('sanctum:prune-expired --hours=24')->daily();
