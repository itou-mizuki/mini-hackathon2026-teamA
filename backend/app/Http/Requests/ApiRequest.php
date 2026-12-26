<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Carbon;

abstract class ApiRequest extends FormRequest
{
    /** オフセット付きのISO 8601（JavaScriptの toISOString() も含む） */
    protected const DATETIME = 'date_format:Y-m-d\TH:i:sP,Y-m-d\TH:i:sp,Y-m-d\TH:i:s.vP,Y-m-d\TH:i:s.vp';

    /** 登録時は必須、PATCHでは送られたときだけ検証する */
    protected function requiredOnCreate(): string
    {
        return $this->isMethod('PATCH') ? 'sometimes' : 'required';
    }

    /** DBにはアプリのタイムゾーンで保存するため、オフセットを変換する */
    protected static function toAppTimezone(array $data, array $keys): array
    {
        foreach ($keys as $key) {
            if (isset($data[$key])) {
                $data[$key] = Carbon::parse($data[$key])->setTimezone(config('app.timezone'));
            }
        }

        return $data;
    }
}
