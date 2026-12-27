<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('tasks', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->comment('作成者')->constrained()->cascadeOnDelete();
            $table->foreignId('community_id')->nullable()->index()->constrained()->nullOnDelete();
            $table->foreignId('note_id')->nullable()->index()->constrained()->nullOnDelete();
            $table->string('title', 100);
            $table->string('description', 2000)->nullable();
            $table->timestamp('due_at')->nullable()->index();
            $table->unsignedSmallInteger('estimated_minutes')->nullable();
            $table->unsignedSmallInteger('urgency')->default(3);
            $table->unsignedSmallInteger('importance')->default(3);
            $table->unsignedSmallInteger('priority')->storedAs('urgency * importance');
            $table->timestamp('completed_at')->nullable();
            $table->timestamp('remind_at')->nullable()->index();
            $table->timestamp('reminded_at')->nullable();
            $table->timestamps();
            $table->index(['user_id', 'completed_at', 'priority']);
        });

        DB::statement('ALTER TABLE tasks ADD CONSTRAINT tasks_urgency_check CHECK (urgency BETWEEN 1 AND 5)');
        DB::statement('ALTER TABLE tasks ADD CONSTRAINT tasks_importance_check CHECK (importance BETWEEN 1 AND 5)');
    }

    public function down(): void
    {
        Schema::dropIfExists('tasks');
    }
};
