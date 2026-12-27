<?php

return [
    'client_id' => env('GOOGLE_CALENDAR_CLIENT_ID'),
    'client_secret' => env('GOOGLE_CALENDAR_CLIENT_SECRET'),
    'redirect_uri' => env('GOOGLE_CALENDAR_REDIRECT_URI', 'http://localhost:8000/api/google-calendar/callback'),
    'frontend' => env('GOOGLE_CALENDAR_FRONTEND_URL', 'http://localhost:5173/'),
];
