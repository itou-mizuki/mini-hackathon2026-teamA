<?php

use App\Services\Ai\AiUnavailableException;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        // APIのみのため、未ログインでも画面へは転送しない
        $middleware->redirectGuestsTo(fn () => null);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(fn (Request $request) => true);
        $exceptions->dontReport(AiUnavailableException::class);

        $exceptions->render(fn (ValidationException $e) => response()->json([
            'message' => '入力内容に誤りがあります。',
            'errors' => $e->errors(),
        ], 422));
        $exceptions->render(fn (AuthenticationException $e) => response()->json(['message' => 'ログインが必要です。'], 401));
        $exceptions->render(fn (AiUnavailableException $e) => response()->json([
            'message' => 'AI機能を利用できません。手入力でタスクを登録してください。',
        ], 503));
        $exceptions->render(function (HttpExceptionInterface $e) {
            $status = $e->getStatusCode();
            $message = match ($status) {
                403 => 'この操作を行う権限がありません。',
                404 => '見つかりません。',
                405 => 'このメソッドは使用できません。',
                409 => $e->getMessage(),
                429 => 'リクエストが多すぎます。しばらく待ってから再度お試しください。',
                default => $status >= 500 ? 'サーバーエラーが発生しました。' : 'リクエストを処理できませんでした。',
            };

            return response()->json(['message' => $message], $status, $e->getHeaders());
        });
    })->create();
