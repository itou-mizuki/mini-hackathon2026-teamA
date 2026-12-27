<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('tasks', function (Blueprint $table) {
            $table->string('intent', 12)->nullable();
            $table->boolean('on_train')->default(false);
            $table->uuid('client_request_id')->nullable();
            $table->unique(['user_id', 'client_request_id']);
        });
        Schema::table('events', function (Blueprint $table) {
            $table->string('kind', 12)->nullable();
            $table->boolean('managed_slot')->nullable();
            $table->unique(['user_id', 'task_id', 'managed_slot']);
        });
        Schema::create('google_calendars', function (Blueprint $table) {
            $table->foreignId('user_id')->primary()->constrained()->cascadeOnDelete();
            $table->text('access_token');
            $table->text('refresh_token')->nullable();
            $table->timestampTz('token_expires_at');
            $table->json('selected')->nullable();
            $table->timestampTz('synced_at')->nullable();
            $table->timestampTz('attempted_at')->nullable();
            $table->timestampTz('coverage_from')->nullable();
            $table->timestampTz('coverage_to')->nullable();
            $table->string('sync_state', 20)->default('connected');
        });
        Schema::create('google_calendar_events', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('google_calendars', 'user_id')->cascadeOnDelete();
            $table->char('source_key', 64);
            $table->text('calendar_id');
            $table->text('external_id');
            $table->text('title');
            $table->timestampTz('starts_at');
            $table->timestampTz('ends_at');
            $table->boolean('all_day');
            $table->boolean('busy');
            $table->boolean('recurring');
            $table->unique(['user_id', 'source_key']);
            $table->index(['user_id', 'starts_at', 'ends_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('google_calendar_events');
        Schema::dropIfExists('google_calendars');
        Schema::table('events', function (Blueprint $table) {
            $table->dropUnique(['user_id', 'task_id', 'managed_slot']);
            $table->dropColumn(['kind', 'managed_slot']);
        });
        Schema::table('tasks', function (Blueprint $table) {
            $table->dropUnique(['user_id', 'client_request_id']);
            $table->dropColumn(['intent', 'on_train', 'client_request_id']);
        });
    }
};
